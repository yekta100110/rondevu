import { createHash } from "node:crypto";
import process from "node:process";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { sendSMS } from "@rondevu/lib/smsTransport";
import { totpRawCheck } from "@rondevu/lib/totp";
import { totp } from "otplib";

export interface PhoneVerificationResult {
  success: boolean;
  error?: string;
}

interface VerifiedPhoneEntry {
  normalizedPhone: string;
  code: string;
  verifiedAt: number;
  expiresAt: number;
}

const verifiedPhoneCache = new Map<string, VerifiedPhoneEntry>();
const VERIFICATION_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes (aligns with TOTP step limit)
const MAX_VERIFIED_PHONE_CACHE_SIZE = 10000;

function getCacheKey(normalizedPhone: string, code: string): string {
  return `${normalizedPhone}:${code.trim()}`;
}

function cleanExpiredEntries(): void {
  const now = Date.now();
  // Phase 1: Expiry-first sweep. Always sweep expired entries first.
  verifiedPhoneCache.forEach((entry, key) => {
    if (now > entry.expiresAt) {
      verifiedPhoneCache.delete(key);
    }
  });

  // Phase 2: Capacity fallback. Fall back to FIFO eviction ONLY if store remains over capacity after sweeping expired keys.
  while (verifiedPhoneCache.size >= MAX_VERIFIED_PHONE_CACHE_SIZE) {
    const oldestKey = verifiedPhoneCache.keys().next().value;
    if (!oldestKey) break;
    verifiedPhoneCache.delete(oldestKey);
  }
}

/**
 * Invalidate cached verification for a given phone number (e.g. when a new SMS code is requested)
 */
export function clearPhoneVerificationCache(phoneNumber?: string, code?: string): void {
  if (!phoneNumber) {
    verifiedPhoneCache.clear();
    return;
  }
  const normalizedPhone = normalizePhoneNumber(phoneNumber, "twilio");
  const rawDigits = phoneNumber.replace(/\D/g, "");
  const trimmedCode = code?.trim();

  if (normalizedPhone && trimmedCode) {
    verifiedPhoneCache.delete(getCacheKey(normalizedPhone, trimmedCode));
  }

  // Also sweep any entry with matching normalized phone or matching raw digits
  verifiedPhoneCache.forEach((entry, key) => {
    const entryDigits = entry.normalizedPhone.replace(/\D/g, "");
    const phoneMatches =
      (normalizedPhone && entry.normalizedPhone === normalizedPhone) ||
      (rawDigits.length >= 7 &&
        (entryDigits === rawDigits || entryDigits.endsWith(rawDigits) || rawDigits.endsWith(entryDigits)));

    if (phoneMatches) {
      if (!trimmedCode || entry.code === trimmedCode) {
        verifiedPhoneCache.delete(key);
      }
    }
  });
}

/**
 * Consumes/invalidates a verified entry once booking creation is successfully completed.
 * Strictly sanitizes and normalizes the target phone number using the exact same normalization pipeline as checkPhoneVerification.
 * Closes the post-booking replay window within the 15-minute validity window.
 */
export function consumePhoneVerification(phoneNumber: string, code?: string): void {
  clearPhoneVerificationCache(phoneNumber, code);
}

export function isTwilioVerifyConfigured(): boolean {
  const accountSid = process.env.TWILIO_SID || process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_TOKEN || process.env.TWILIO_AUTH_TOKEN;
  const verifySid = process.env.TWILIO_VERIFY_SID;
  return Boolean(accountSid && authToken && verifySid);
}

/**
 * Dispatches an SMS verification OTP to the target phone number.
 * Uses Twilio Verify API (TWILIO_VERIFY_SID) if configured; otherwise falls back to TOTP via sendSMS.
 */
export async function sendPhoneVerification(phoneNumber: string): Promise<PhoneVerificationResult> {
  const normalizedPhone = normalizePhoneNumber(phoneNumber, "twilio");

  if (!normalizedPhone || !/^\+[1-9]\d{6,14}$/.test(normalizedPhone)) {
    return {
      success: false,
      error: "Geçerli bir telefon numarası giriniz (örn: +90 5XX XXX XX XX).",
    };
  }

  // Invalidate any previously cached verification for this phone number so only the newly requested code will be valid
  clearPhoneVerificationCache(normalizedPhone);
  cleanExpiredEntries();

  if (isTwilioVerifyConfigured()) {
    const accountSid = (process.env.TWILIO_SID || process.env.TWILIO_ACCOUNT_SID) as string;
    const authToken = (process.env.TWILIO_TOKEN || process.env.TWILIO_AUTH_TOKEN) as string;
    const verifySid = process.env.TWILIO_VERIFY_SID as string;

    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const params = new URLSearchParams();
    params.append("To", normalizedPhone);
    params.append("Channel", "sms");

    try {
      const res = await fetch(`https://verify.twilio.com/v2/Services/${verifySid}/Verifications`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });

      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: data.message || "SMS doğrulama kodu gönderilemedi. Lütfen tekrar deneyin.",
        };
      }

      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Fallback: Generate local TOTP and dispatch via general SMS transport
  const secret = createHash("md5")
    .update(normalizedPhone + (process.env.RONDEVU_ENCRYPTION_KEY || ""))
    .digest("hex");

  totp.options = { step: 900 };
  const code = totp.generate(secret);

  try {
    const res = await sendSMS({
      to: normalizedPhone,
      body: `rOndevu randevu doğrulama kodunuz: ${code}`,
    });

    if (!res.success) {
      return {
        success: false,
        error: res.error || "SMS doğrulama kodu gönderilemedi. Lütfen tekrar deneyin.",
      };
    }
    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Validates the entered OTP code against the target phone number.
 * Uses Twilio Verify API if configured; otherwise checks local TOTP.
 */
export async function checkPhoneVerification(
  phoneNumber: string,
  code: string
): Promise<PhoneVerificationResult> {
  const trimmedCode = code.trim();
  const normalizedPhone = normalizePhoneNumber(phoneNumber, "twilio");

  if (!normalizedPhone || !/^\+[1-9]\d{6,14}$/.test(normalizedPhone)) {
    return {
      success: false,
      error: "Geçerli bir telefon numarası giriniz (örn: +90 5XX XXX XX XX).",
    };
  }

  cleanExpiredEntries();

  // 1. Check if this exact phone + code was already verified and approved recently
  const cacheKey = getCacheKey(normalizedPhone, trimmedCode);
  const cached = verifiedPhoneCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return { success: true };
  }

  if (isTwilioVerifyConfigured()) {
    const accountSid = (process.env.TWILIO_SID || process.env.TWILIO_ACCOUNT_SID) as string;
    const authToken = (process.env.TWILIO_TOKEN || process.env.TWILIO_AUTH_TOKEN) as string;
    const verifySid = process.env.TWILIO_VERIFY_SID as string;

    const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");
    const params = new URLSearchParams();
    params.append("To", normalizedPhone);
    params.append("Code", trimmedCode);

    try {
      const res = await fetch(`https://verify.twilio.com/v2/Services/${verifySid}/VerificationCheck`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${basicAuth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });

      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: data.message || "Doğrulama kodu kontrol edilemedi. Lütfen tekrar deneyin.",
        };
      }

      if (data.status === "approved" || data.valid === true) {
        // Cache successful verification so subsequent booking creation within 15 min succeeds without re-checking consumed Twilio OTP
        verifiedPhoneCache.set(cacheKey, {
          normalizedPhone,
          code: trimmedCode,
          verifiedAt: Date.now(),
          expiresAt: Date.now() + VERIFICATION_CACHE_TTL_MS,
        });
        return { success: true };
      }

      return {
        success: false,
        error: "Geçersiz doğrulama kodu.",
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Fallback: Verify local TOTP
  const secret = createHash("md5")
    .update(normalizedPhone + (process.env.RONDEVU_ENCRYPTION_KEY || ""))
    .digest("hex");

  const isValidToken = totpRawCheck(trimmedCode, secret, { step: 900 });

  if (!isValidToken) {
    return { success: false, error: "Geçersiz doğrulama kodu." };
  }

  // Cache fallback verification as well
  verifiedPhoneCache.set(cacheKey, {
    normalizedPhone,
    code: trimmedCode,
    verifiedAt: Date.now(),
    expiresAt: Date.now() + VERIFICATION_CACHE_TTL_MS,
  });

  return { success: true };
}
