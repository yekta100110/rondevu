import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import process from "node:process";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import { isEvolutionConfigured, sendEvolutionTextMessage } from "@rondevu/lib/evolutionApi";
import { HttpError } from "@rondevu/lib/http-error";
import logger from "@rondevu/lib/logger";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { sendSMS } from "@rondevu/lib/smsTransport";
import { totpRawCheck } from "@rondevu/lib/totp";
import { totp } from "otplib";

const log = logger.getSubLogger({ prefix: ["phoneVerification"] });

export type PhoneVerificationChannel = "whatsapp" | "sms" | "auto";

export type PhoneVerificationErrorCode =
  | "invalid_phone"
  | "invalid_code"
  | "otp_expired"
  | "otp_locked"
  | "otp_cooldown"
  | "otp_rate_limited"
  | "otp_send_failed"
  | "service_unconfigured";

export interface PhoneVerificationOptions {
  channel?: PhoneVerificationChannel;
  ipAddress?: string;
}

export interface PhoneVerificationResult {
  success: boolean;
  channel?: "whatsapp" | "sms";
  error?: string;
  errorCode?: PhoneVerificationErrorCode;
  retryAfterSeconds?: number;
}

interface VerifiedPhoneEntry {
  normalizedPhone: string;
  code: string;
  verifiedAt: number;
  expiresAt: number;
}

interface PendingOtpEntry {
  codeHash: Buffer;
  createdAt: number;
  expiresAt: number;
  failedAttempts: number;
}

interface OtpSendRateEntry {
  timestamps: number[];
  lastSentAt: number;
}

interface LocalTotpAttemptEntry {
  failedAttempts: number;
  expiresAt: number;
}

const verifiedPhoneCache = new Map<string, VerifiedPhoneEntry>();
const pendingOtpStore = new Map<string, PendingOtpEntry>();
const otpSendRateStore = new Map<string, OtpSendRateEntry>();
const smsFallbackStore = new Map<string, number>();
const localTotpAttemptStore = new Map<string, LocalTotpAttemptEntry>();

const VERIFICATION_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes (aligns with TOTP step limit)
const MAX_VERIFIED_PHONE_CACHE_SIZE = 10_000;
const MAX_PENDING_OTP_STORE_SIZE = 10_000;
const MAX_RATE_STORE_SIZE = 20_000;

const DEFAULT_WHATSAPP_OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const MIN_OTP_TTL_MS = 60 * 1000;
const MAX_OTP_TTL_MS = 15 * 60 * 1000;

const DEFAULT_OTP_COOLDOWN_MS = 60 * 1000; // 60 seconds between sends per number
const OTP_SEND_WINDOW_MS = 15 * 60 * 1000; // 15-minute rolling window
const MAX_OTP_SENDS_PER_WINDOW = 5;
const MAX_OTP_VERIFY_ATTEMPTS = 5;

const E164_REGEX = /^\+[1-9]\d{6,14}$/;
const OTP_CODE_REGEX = /^\d{6}$/;

// Process-scoped fallback pepper used only if RONDEVU_ENCRYPTION_KEY is absent in dev/test
const EPHEMERAL_OTP_PEPPER = randomBytes(32).toString("hex");

function getOtpPepper(): string {
  return process.env.RONDEVU_ENCRYPTION_KEY || EPHEMERAL_OTP_PEPPER;
}

function getWhatsappOtpTtlMs(): number {
  const raw = process.env.PHONE_OTP_TTL_MS;
  if (!raw) return DEFAULT_WHATSAPP_OTP_TTL_MS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return DEFAULT_WHATSAPP_OTP_TTL_MS;
  return Math.min(MAX_OTP_TTL_MS, Math.max(MIN_OTP_TTL_MS, parsed));
}

function getOtpCooldownMs(): number {
  const raw = process.env.PHONE_OTP_COOLDOWN_MS;
  if (!raw) return DEFAULT_OTP_COOLDOWN_MS;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_OTP_COOLDOWN_MS;
  return parsed;
}

function computeOtpHash(normalizedPhone: string, code: string): Buffer {
  return createHmac("sha256", getOtpPepper()).update(`${normalizedPhone}:${code}`).digest();
}

function computeLocalTotpSecret(normalizedPhone: string): string {
  return createHmac("sha256", getOtpPepper()).update(`local-totp:${normalizedPhone}`).digest("hex");
}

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

  pendingOtpStore.forEach((entry, key) => {
    if (now > entry.expiresAt) {
      pendingOtpStore.delete(key);
    }
  });

  while (pendingOtpStore.size >= MAX_PENDING_OTP_STORE_SIZE) {
    const oldestKey = pendingOtpStore.keys().next().value;
    if (!oldestKey) break;
    pendingOtpStore.delete(oldestKey);
  }

  otpSendRateStore.forEach((entry, key) => {
    const recent = entry.timestamps.filter((ts) => now - ts < OTP_SEND_WINDOW_MS);
    if (recent.length === 0) {
      otpSendRateStore.delete(key);
    } else if (recent.length !== entry.timestamps.length) {
      entry.timestamps = recent;
    }
  });

  while (otpSendRateStore.size >= MAX_RATE_STORE_SIZE) {
    const oldestKey = otpSendRateStore.keys().next().value;
    if (!oldestKey) break;
    otpSendRateStore.delete(oldestKey);
  }

  smsFallbackStore.forEach((expiresAt, key) => {
    if (now > expiresAt) {
      smsFallbackStore.delete(key);
    }
  });

  while (smsFallbackStore.size >= MAX_PENDING_OTP_STORE_SIZE) {
    const oldestKey = smsFallbackStore.keys().next().value;
    if (!oldestKey) break;
    smsFallbackStore.delete(oldestKey);
  }

  localTotpAttemptStore.forEach((entry, key) => {
    if (now > entry.expiresAt) {
      localTotpAttemptStore.delete(key);
    }
  });

  while (localTotpAttemptStore.size >= MAX_PENDING_OTP_STORE_SIZE) {
    const oldestKey = localTotpAttemptStore.keys().next().value;
    if (!oldestKey) break;
    localTotpAttemptStore.delete(oldestKey);
  }
}

function checkAndRecordOtpSendRateLimit(normalizedPhone: string): {
  allowed: boolean;
  error?: string;
  errorCode?: PhoneVerificationErrorCode;
  retryAfterSeconds?: number;
} {
  const now = Date.now();
  const cooldownMs = getOtpCooldownMs();
  const existing = otpSendRateStore.get(normalizedPhone);

  if (existing) {
    const recent = existing.timestamps.filter((ts) => now - ts < OTP_SEND_WINDOW_MS);
    existing.timestamps = recent;

    if (cooldownMs > 0 && now - existing.lastSentAt < cooldownMs) {
      const waitSeconds = Math.max(1, Math.ceil((cooldownMs - (now - existing.lastSentAt)) / 1000));
      return {
        allowed: false,
        errorCode: "otp_cooldown",
        retryAfterSeconds: waitSeconds,
        error: `Yeni doğrulama kodu istemek için ${waitSeconds} saniye bekleyin.`,
      };
    }

    if (recent.length >= MAX_OTP_SENDS_PER_WINDOW) {
      return {
        allowed: false,
        errorCode: "otp_rate_limited",
        error: "Çok fazla doğrulama kodu istediniz. Lütfen bir süre sonra tekrar deneyin.",
      };
    }

    recent.push(now);
    existing.lastSentAt = now;
    return { allowed: true };
  }

  otpSendRateStore.set(normalizedPhone, {
    timestamps: [now],
    lastSentAt: now,
  });
  return { allowed: true };
}

function rollbackOtpSendRateLimit(normalizedPhone: string): void {
  const existing = otpSendRateStore.get(normalizedPhone);
  if (!existing) return;
  existing.timestamps.pop();
  if (existing.timestamps.length === 0) {
    otpSendRateStore.delete(normalizedPhone);
  } else {
    existing.lastSentAt = existing.timestamps[existing.timestamps.length - 1];
  }
}

/**
 * Invalidate cached verification and pending OTP for a given phone number.
 */
export function clearPhoneVerificationCache(phoneNumber?: string, code?: string): void {
  if (!phoneNumber) {
    verifiedPhoneCache.clear();
    pendingOtpStore.clear();
    otpSendRateStore.clear();
    smsFallbackStore.clear();
    localTotpAttemptStore.clear();
    return;
  }
  const normalizedPhone = normalizePhoneNumber(phoneNumber, "twilio");
  const rawDigits = phoneNumber.replace(/\D/g, "");
  const trimmedCode = code?.trim();

  if (normalizedPhone) {
    if (trimmedCode) {
      verifiedPhoneCache.delete(getCacheKey(normalizedPhone, trimmedCode));
    }
    pendingOtpStore.delete(normalizedPhone);
    smsFallbackStore.delete(normalizedPhone);
    localTotpAttemptStore.delete(normalizedPhone);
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

function resolveVerificationChannel(requested?: PhoneVerificationChannel): PhoneVerificationChannel {
  if (requested) return requested;
  const envChannel = process.env.PHONE_VERIFICATION_CHANNEL?.trim().toLowerCase();
  if (envChannel === "whatsapp" || envChannel === "sms" || envChannel === "auto") {
    return envChannel;
  }
  return "auto";
}

function buildWhatsAppOtpMessage(code: string, ttlMs: number): string {
  const ttlMinutes = Math.max(1, Math.round(ttlMs / 60_000));
  return `rOndevu doğrulama kodunuz: ${code}\n\nBu kod ${ttlMinutes} dakika geçerlidir. Güvenliğiniz için kimseyle paylaşmayın.`;
}

/**
 * Dispatches a phone verification OTP to the target phone number.
 * Priority in "auto" mode:
 * 1. Direct Evolution API (WhatsApp) when configured (n8n-independent)
 * 2. Twilio Verify API (SMS) when configured
 * 3. Local TOTP via SMS transport
 */
export async function sendPhoneVerification(
  phoneNumber: string,
  options?: PhoneVerificationOptions
): Promise<PhoneVerificationResult> {
  const normalizedPhone = normalizePhoneNumber(phoneNumber, "twilio");

  if (!normalizedPhone || !E164_REGEX.test(normalizedPhone)) {
    return {
      success: false,
      errorCode: "invalid_phone",
      error: "Geçerli bir telefon numarası giriniz (örn: +90 5XX XXX XX XX).",
    };
  }

  cleanExpiredEntries();

  const channel = resolveVerificationChannel(options?.channel);
  const useEvolutionWhatsApp = channel === "whatsapp" || (channel === "auto" && isEvolutionConfigured());
  let fellBackFromWhatsApp = false;

  if (useEvolutionWhatsApp && !isEvolutionConfigured()) {
    return {
      success: false,
      channel: "whatsapp",
      errorCode: "service_unconfigured",
      error: "WhatsApp doğrulama servisi yapılandırılmamış.",
    };
  }

  // Enforce IP-level rate limit when caller provides an IP/hashed identifier
  if (options?.ipAddress) {
    try {
      await checkRateLimitAndThrowError({
        rateLimitingType: "core",
        identifier: `phoneOtpSend:${options.ipAddress}`,
      });
    } catch (err) {
      if (err instanceof HttpError && err.statusCode === 429) {
        return {
          success: false,
          errorCode: "otp_rate_limited",
          error: "Çok fazla doğrulama kodu istediniz. Lütfen bir süre sonra tekrar deneyin.",
        };
      }
      throw err;
    }
  }

  // Enforce per-phone cooldown and rolling window across ALL channels (WhatsApp, Twilio Verify, local TOTP)
  const rateCheck = checkAndRecordOtpSendRateLimit(normalizedPhone);
  if (!rateCheck.allowed) {
    return {
      success: false,
      channel: useEvolutionWhatsApp ? "whatsapp" : "sms",
      errorCode: rateCheck.errorCode,
      retryAfterSeconds: rateCheck.retryAfterSeconds,
      error: rateCheck.error,
    };
  }

  if (useEvolutionWhatsApp) {
    // Invalidate any previously verified cache or pending OTP for this phone number
    clearPhoneVerificationCache(normalizedPhone);

    const code = randomInt(100_000, 1_000_000).toString();
    const ttlMs = getWhatsappOtpTtlMs();
    const now = Date.now();

    pendingOtpStore.set(normalizedPhone, {
      codeHash: computeOtpHash(normalizedPhone, code),
      createdAt: now,
      expiresAt: now + ttlMs,
      failedAttempts: 0,
    });

    const sendResult = await sendEvolutionTextMessage({
      to: normalizedPhone,
      text: buildWhatsAppOtpMessage(code, ttlMs),
    });

    if (sendResult.success) {
      smsFallbackStore.delete(normalizedPhone);
      return { success: true, channel: "whatsapp" };
    }

    pendingOtpStore.delete(normalizedPhone);

    if (channel === "whatsapp") {
      rollbackOtpSendRateLimit(normalizedPhone);
      return {
        success: false,
        channel: "whatsapp",
        errorCode: "otp_send_failed",
        error: "WhatsApp doğrulama kodu gönderilemedi. Lütfen tekrar deneyin.",
      };
    }

    log.warn("Evolution WhatsApp OTP dispatch failed in auto mode; falling back to SMS", {
      statusCode: sendResult.statusCode,
      retryable: sendResult.retryable,
    });
    fellBackFromWhatsApp = true;
  }

  // Invalidate any previously cached verification for this phone number so only the newly requested code will be valid
  clearPhoneVerificationCache(normalizedPhone);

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
        signal: AbortSignal.timeout(15_000),
      });

      const data = await res.json();
      if (!res.ok) {
        log.error("Twilio Verify send failed", { status: res.status, message: data.message });
        rollbackOtpSendRateLimit(normalizedPhone);
        return {
          success: false,
          channel: "sms",
          errorCode: "otp_send_failed",
          error: data.message || "SMS doğrulama kodu gönderilemedi. Lütfen tekrar deneyin.",
        };
      }

      if (fellBackFromWhatsApp) {
        smsFallbackStore.set(normalizedPhone, Date.now() + VERIFICATION_CACHE_TTL_MS);
      }
      return { success: true, channel: "sms" };
    } catch (err) {
      log.error("Twilio Verify send threw", {
        error: err instanceof Error ? err.message : String(err),
      });
      rollbackOtpSendRateLimit(normalizedPhone);
      return {
        success: false,
        channel: "sms",
        errorCode: "otp_send_failed",
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Fallback: Generate local TOTP with HMAC-SHA256 secret and dispatch via general SMS transport
  const secret = computeLocalTotpSecret(normalizedPhone);

  totp.options = { step: 900 };
  const code = totp.generate(secret);

  try {
    const res = await sendSMS({
      to: normalizedPhone,
      body: `rOndevu randevu doğrulama kodunuz: ${code}`,
    });

    if (!res.success) {
      log.error("Local TOTP SMS dispatch failed", { provider: res.provider, error: res.error });
      rollbackOtpSendRateLimit(normalizedPhone);
      return {
        success: false,
        channel: "sms",
        errorCode: "otp_send_failed",
        error: res.error || "SMS doğrulama kodu gönderilemedi. Lütfen tekrar deneyin.",
      };
    }
    if (fellBackFromWhatsApp) {
      smsFallbackStore.set(normalizedPhone, Date.now() + VERIFICATION_CACHE_TTL_MS);
    }
    return { success: true, channel: "sms" };
  } catch (err) {
    log.error("Local TOTP SMS dispatch threw", {
      error: err instanceof Error ? err.message : String(err),
    });
    rollbackOtpSendRateLimit(normalizedPhone);
    return {
      success: false,
      channel: "sms",
      errorCode: "otp_send_failed",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Validates the entered OTP code against the target phone number.
 * Checks verified cache first, then pending direct WhatsApp OTP (constant-time HMAC + attempt limit),
 * then Twilio Verify API or local TOTP fallback.
 */
export async function checkPhoneVerification(
  phoneNumber: string,
  code: string
): Promise<PhoneVerificationResult> {
  const trimmedCode = code.trim();
  const normalizedPhone = normalizePhoneNumber(phoneNumber, "twilio");

  if (!normalizedPhone || !E164_REGEX.test(normalizedPhone)) {
    return {
      success: false,
      errorCode: "invalid_phone",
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

  // 2. Check pending direct WhatsApp OTP (CSPRNG + HMAC-SHA256 + brute-force limit)
  const pendingOtp = pendingOtpStore.get(normalizedPhone);
  if (pendingOtp) {
    if (Date.now() > pendingOtp.expiresAt) {
      pendingOtpStore.delete(normalizedPhone);
      return {
        success: false,
        channel: "whatsapp",
        errorCode: "otp_expired",
        error: "Doğrulama kodunun süresi doldu. Lütfen yeni kod isteyin.",
      };
    }

    const candidateHash = OTP_CODE_REGEX.test(trimmedCode)
      ? computeOtpHash(normalizedPhone, trimmedCode)
      : computeOtpHash(normalizedPhone, "__invalid__");

    const isMatch =
      OTP_CODE_REGEX.test(trimmedCode) &&
      candidateHash.length === pendingOtp.codeHash.length &&
      timingSafeEqual(candidateHash, pendingOtp.codeHash);

    if (!isMatch) {
      pendingOtp.failedAttempts += 1;
      if (pendingOtp.failedAttempts >= MAX_OTP_VERIFY_ATTEMPTS) {
        pendingOtpStore.delete(normalizedPhone);
        return {
          success: false,
          channel: "whatsapp",
          errorCode: "otp_locked",
          error: "Çok fazla hatalı deneme yapıldı. Lütfen yeni doğrulama kodu isteyin.",
        };
      }
      return {
        success: false,
        channel: "whatsapp",
        errorCode: "invalid_code",
        error: "Geçersiz doğrulama kodu.",
      };
    }

    // Consume pending OTP immediately so it cannot be verified or brute-forced again
    pendingOtpStore.delete(normalizedPhone);

    // Cache approval for the booking creation step (consumed via consumePhoneVerification)
    verifiedPhoneCache.set(cacheKey, {
      normalizedPhone,
      code: trimmedCode,
      verifiedAt: Date.now(),
      expiresAt: Date.now() + VERIFICATION_CACHE_TTL_MS,
    });

    return { success: true, channel: "whatsapp" };
  }

  // If WhatsApp is the active direct channel and no pending OTP or active SMS fallback exists, do not fall through to TOTP
  const fallbackExpiry = smsFallbackStore.get(normalizedPhone);
  const hasActiveSmsFallback = Boolean(fallbackExpiry && Date.now() <= fallbackExpiry);
  const channel = resolveVerificationChannel();
  if (channel === "whatsapp" || (channel === "auto" && isEvolutionConfigured() && !hasActiveSmsFallback)) {
    return {
      success: false,
      channel: "whatsapp",
      errorCode: "otp_expired",
      error: "Doğrulama kodu geçersiz veya süresi doldu. Lütfen yeni kod isteyin.",
    };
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
        signal: AbortSignal.timeout(15_000),
      });

      const data = await res.json();
      if (!res.ok) {
        log.error("Twilio Verify check failed", { status: res.status, message: data.message });
        return {
          success: false,
          channel: "sms",
          errorCode: "invalid_code",
          error: data.message || "Doğrulama kodu kontrol edilemedi. Lütfen tekrar deneyin.",
        };
      }

      if (data.status === "approved" || data.valid === true) {
        smsFallbackStore.delete(normalizedPhone);
        // Cache successful verification so subsequent booking creation within 15 min succeeds without re-checking consumed Twilio OTP
        verifiedPhoneCache.set(cacheKey, {
          normalizedPhone,
          code: trimmedCode,
          verifiedAt: Date.now(),
          expiresAt: Date.now() + VERIFICATION_CACHE_TTL_MS,
        });
        return { success: true, channel: "sms" };
      }

      return {
        success: false,
        channel: "sms",
        errorCode: "invalid_code",
        error: "Geçersiz doğrulama kodu.",
      };
    } catch (err) {
      return {
        success: false,
        channel: "sms",
        errorCode: "invalid_code",
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Fallback: Verify local TOTP (HMAC-SHA256 + brute-force attempt lock)
  const existingTotpAttempt = localTotpAttemptStore.get(normalizedPhone);
  if (
    existingTotpAttempt &&
    Date.now() < existingTotpAttempt.expiresAt &&
    existingTotpAttempt.failedAttempts >= MAX_OTP_VERIFY_ATTEMPTS
  ) {
    return {
      success: false,
      channel: "sms",
      errorCode: "otp_locked",
      error: "Çok fazla hatalı deneme yapıldı. Lütfen yeni doğrulama kodu isteyin.",
    };
  }

  const secret = computeLocalTotpSecret(normalizedPhone);
  const isValidToken = OTP_CODE_REGEX.test(trimmedCode) && totpRawCheck(trimmedCode, secret, { step: 900 });

  if (!isValidToken) {
    const now = Date.now();
    const nextFailedAttempts =
      existingTotpAttempt && now < existingTotpAttempt.expiresAt ? existingTotpAttempt.failedAttempts + 1 : 1;
    localTotpAttemptStore.set(normalizedPhone, {
      failedAttempts: nextFailedAttempts,
      expiresAt: now + VERIFICATION_CACHE_TTL_MS,
    });
    if (nextFailedAttempts >= MAX_OTP_VERIFY_ATTEMPTS) {
      return {
        success: false,
        channel: "sms",
        errorCode: "otp_locked",
        error: "Çok fazla hatalı deneme yapıldı. Lütfen yeni doğrulama kodu isteyin.",
      };
    }
    return { success: false, channel: "sms", errorCode: "invalid_code", error: "Geçersiz doğrulama kodu." };
  }

  localTotpAttemptStore.delete(normalizedPhone);
  smsFallbackStore.delete(normalizedPhone);
  // Cache fallback verification as well
  verifiedPhoneCache.set(cacheKey, {
    normalizedPhone,
    code: trimmedCode,
    verifiedAt: Date.now(),
    expiresAt: Date.now() + VERIFICATION_CACHE_TTL_MS,
  });

  return { success: true, channel: "sms" };
}
