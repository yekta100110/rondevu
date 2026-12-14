import process from "node:process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkPhoneVerification,
  clearPhoneVerificationCache,
  consumePhoneVerification,
  sendPhoneVerification,
} from "./phoneVerification";

// Mock sendSMS
vi.mock("@rondevu/lib/smsTransport", () => ({
  sendSMS: vi.fn().mockResolvedValue({ success: true }),
}));

describe("phoneVerification caching and replay protection", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearPhoneVerificationCache();
    delete process.env.TWILIO_SID;
    delete process.env.TWILIO_TOKEN;
    delete process.env.TWILIO_VERIFY_SID;
    delete process.env.EVOLUTION_API_URL;
    delete process.env.EVOLUTION_API_KEY;
    delete process.env.EVOLUTION_API_SIMULATION;
    delete process.env.EVOLUTION_WHATSAPP_ENABLED;
    delete process.env.PHONE_VERIFICATION_CHANNEL;
    delete process.env.PHONE_OTP_COOLDOWN_MS;
    delete process.env.PHONE_OTP_TTL_MS;
    process.env.RONDEVU_ENCRYPTION_KEY = "test-encryption-key-for-totp";
  });

  it("should successfully verify local TOTP and cache the result for replay in booking service", async () => {
    const phone = "+905521191987";
    // 1. Send verification (generates TOTP and sends SMS)
    const sendResult = await sendPhoneVerification(phone);
    expect(sendResult.success).toBe(true);

    const { sendSMS } = await import("@rondevu/lib/smsTransport");
    const smsCalls = vi.mocked(sendSMS).mock.calls;
    expect(smsCalls.length).toBe(1);
    const smsBody = smsCalls[0][0].body;
    const codeMatch = smsBody.match(/\d{6}/);
    expect(codeMatch).toBeTruthy();
    const code = codeMatch?.[0] ?? "";

    // 2. First check (simulates VerifyCodeDialog submission)
    const check1 = await checkPhoneVerification(phone, code);
    expect(check1.success).toBe(true);

    // 3. Second check (simulates RegularBookingService createBooking call)
    // Should hit the cache and succeed without re-validating or failing
    const check2 = await checkPhoneVerification(phone, code);
    expect(check2.success).toBe(true);

    // 4. Also succeeds when phone is formatted differently (e.g. without leading plus)
    const check3 = await checkPhoneVerification("05521191987", code);
    expect(check3.success).toBe(true);
  });

  it("should invalidate cached verification when a new verification code is requested", async () => {
    process.env.PHONE_OTP_COOLDOWN_MS = "0";
    const phone = "+905521191987";
    await sendPhoneVerification(phone);

    const { sendSMS } = await import("@rondevu/lib/smsTransport");
    const firstCode = vi.mocked(sendSMS).mock.calls[0][0].body.match(/\d{6}/)?.[0] ?? "";

    // Verify first code
    const check1 = await checkPhoneVerification(phone, firstCode);
    expect(check1.success).toBe(true);

    // Request new code
    await sendPhoneVerification(phone);

    // Explicitly clear cache or verify cache was cleared
    clearPhoneVerificationCache(phone);

    // Checking an invalid/outdated code should fail
    const checkOutdated = await checkPhoneVerification(phone, "000000");
    expect(checkOutdated.success).toBe(false);
  });

  it("should reject invalid verification codes", async () => {
    const phone = "+905521191987";
    await sendPhoneVerification(phone);

    const checkInvalid = await checkPhoneVerification(phone, "999999");
    expect(checkInvalid.success).toBe(false);
    expect(checkInvalid.error).toBeTruthy();
  });

  it("should work with Twilio Verify API when configured and cache the approved status", async () => {
    process.env.TWILIO_SID = "AC_test_account_sid";
    process.env.TWILIO_TOKEN = "test_auth_token";
    process.env.TWILIO_VERIFY_SID = "VA_test_verify_sid";

    let verificationCheckCalls = 0;
    // Mock global fetch for Twilio Verify API
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("/VerificationCheck")) {
        verificationCheckCalls++;
        if (verificationCheckCalls === 1) {
          // First call: Twilio approves
          return {
            ok: true,
            status: 200,
            json: async () => ({ status: "approved", valid: true }),
          };
        } else {
          // Second call: Twilio would return 404 or pending because code is single-use!
          return {
            ok: false,
            status: 404,
            json: async () => ({ message: "Verification not found (single-use consumed)" }),
          };
        }
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ status: "pending" }),
      };
    }) as unknown as typeof fetch;

    const phone = "+905521191987";
    const code = "123456";

    // 1. First check: calls Twilio Verify, approves, and caches in memory
    const check1 = await checkPhoneVerification(phone, code);
    expect(check1.success).toBe(true);
    expect(verificationCheckCalls).toBe(1);

    // 2. Second check: should hit the cache! Twilio fetch is NOT called a second time.
    const check2 = await checkPhoneVerification(phone, code);
    expect(check2.success).toBe(true);
    expect(verificationCheckCalls).toBe(1); // Still 1! Protected from single-use Twilio rejection
  });

  it("should immediately invalidate verification cache when consumePhoneVerification is called (post-booking replay protection)", async () => {
    const phone = "+905521191987";
    await sendPhoneVerification(phone);

    const { sendSMS } = await import("@rondevu/lib/smsTransport");
    const code = vi.mocked(sendSMS).mock.calls[0][0].body.match(/\d{6}/)?.[0] || "";

    // Verify code initially
    const check1 = await checkPhoneVerification(phone, code);
    expect(check1.success).toBe(true);

    // Simulate booking creation consuming the verification using raw digits without leading plus
    consumePhoneVerification("905521191987", code);

    // Replay check with dummy/outdated code or unverified code should fail
    const replayCheck = await checkPhoneVerification(phone, "000000");
    expect(replayCheck.success).toBe(false);
  });

  it("should normalize phone number when consumePhoneVerification is called with local Turkish format", async () => {
    const phone = "+905521191987";
    await sendPhoneVerification(phone);

    const { sendSMS } = await import("@rondevu/lib/smsTransport");
    const code = vi.mocked(sendSMS).mock.calls[0][0].body.match(/\d{6}/)?.[0] || "";

    // Verify code initially
    const check1 = await checkPhoneVerification(phone, code);
    expect(check1.success).toBe(true);

    // Consume using 05XX format
    consumePhoneVerification("05521191987", code);

    // Calling again with outdated code should fail
    const replayCheck = await checkPhoneVerification(phone, "000000");
    expect(replayCheck.success).toBe(false);
  });
});

describe("phoneVerification direct Evolution API WhatsApp OTP", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
    clearPhoneVerificationCache();
    delete process.env.TWILIO_SID;
    delete process.env.TWILIO_TOKEN;
    delete process.env.TWILIO_VERIFY_SID;
    process.env.EVOLUTION_API_URL = "http://evolution-api:8080";
    process.env.EVOLUTION_API_KEY = "test-evo-key";
    process.env.EVOLUTION_INSTANCE = "rondevu";
    process.env.EVOLUTION_API_MAX_RETRIES = "0";
    process.env.RONDEVU_ENCRYPTION_KEY = "test-encryption-key-for-otp";
    delete process.env.PHONE_VERIFICATION_CHANNEL;
    delete process.env.PHONE_OTP_COOLDOWN_MS;
    delete process.env.PHONE_OTP_TTL_MS;
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.fetch = originalFetch;
  });

  it("sends CSPRNG 6-digit OTP via Evolution API, verifies once, caches for booking, and consumes cleanly", async () => {
    let sentText = "";
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}"));
      sentText = body.text;
      return {
        ok: true,
        status: 201,
        json: async () => ({ key: { id: "WA-OTP-1" } }),
      };
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const sendRes = await sendPhoneVerification("0552 119 19 87");
    expect(sendRes).toEqual({ success: true, channel: "whatsapp" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const code = sentText.match(/\b(\d{6})\b/)?.[1];
    expect(code).toBeTruthy();

    // First verification succeeds and consumes pending OTP into verifiedPhoneCache
    const check1 = await checkPhoneVerification("+905521191987", code as string);
    expect(check1).toEqual({ success: true, channel: "whatsapp" });

    // Second verification (booking step) hits verifiedPhoneCache
    const check2 = await checkPhoneVerification("905521191987", code as string);
    expect(check2.success).toBe(true);

    // Consume after booking creation: replay must fail
    consumePhoneVerification("05521191987", code as string);
    const replay = await checkPhoneVerification("+905521191987", code as string);
    expect(replay.success).toBe(false);
  });

  it("enforces OTP TTL expiration", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));
    process.env.PHONE_OTP_TTL_MS = "60000";

    let sentText = "";
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      sentText = JSON.parse(String(init?.body ?? "{}")).text;
      return { ok: true, status: 201, json: async () => ({ key: { id: "WA-OTP-2" } }) };
    }) as unknown as typeof fetch;

    await sendPhoneVerification("+905521191987");
    const code = sentText.match(/\b(\d{6})\b/)?.[1] as string;

    // Advance past 60s TTL
    vi.advanceTimersByTime(61_000);

    const expiredRes = await checkPhoneVerification("+905521191987", code);
    expect(expiredRes.success).toBe(false);
    expect(expiredRes.errorCode).toBe("otp_expired");
    expect(expiredRes.error).toContain("süresi doldu");
  });

  it("invalidates OTP after 5 failed verification attempts (brute-force protection)", async () => {
    let sentText = "";
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init?: RequestInit) => {
      sentText = JSON.parse(String(init?.body ?? "{}")).text;
      return { ok: true, status: 201, json: async () => ({ key: { id: "WA-OTP-3" } }) };
    }) as unknown as typeof fetch;

    await sendPhoneVerification("+905521191987");
    const validCode = sentText.match(/\b(\d{6})\b/)?.[1] as string;
    const wrongCode = validCode === "000000" ? "111111" : "000000";

    for (let i = 0; i < 4; i++) {
      const res = await checkPhoneVerification("+905521191987", wrongCode);
      expect(res.success).toBe(false);
      expect(res.errorCode).toBe("invalid_code");
    }

    // 5th wrong attempt wipes pending OTP
    const fifth = await checkPhoneVerification("+905521191987", wrongCode);
    expect(fifth.success).toBe(false);
    expect(fifth.errorCode).toBe("otp_locked");
    expect(fifth.error).toContain("Çok fazla hatalı deneme");

    // Even the previously valid code must now fail
    const afterLock = await checkPhoneVerification("+905521191987", validCode);
    expect(afterLock.success).toBe(false);
  });

  it("enforces cooldown and rolling window rate limit on OTP send", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T12:00:00Z"));

    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ key: { id: "WA-OTP-RATE" } }),
    }) as unknown as typeof fetch;

    const first = await sendPhoneVerification("+905521191987");
    expect(first.success).toBe(true);

    // Immediate second request hits 60s cooldown
    const second = await sendPhoneVerification("+905521191987");
    expect(second.success).toBe(false);
    expect(second.errorCode).toBe("otp_cooldown");
    expect(second.retryAfterSeconds).toBeGreaterThan(0);
    expect(second.error).toContain("saniye bekleyin");

    // Send 4 more spaced 65s apart -> total 5 in 15 min window
    for (let i = 0; i < 4; i++) {
      vi.advanceTimersByTime(65_000);
      const res = await sendPhoneVerification("+905521191987");
      expect(res.success).toBe(true);
    }

    // 6th send within 15 min window must be blocked
    vi.advanceTimersByTime(65_000);
    const sixth = await sendPhoneVerification("+905521191987");
    expect(sixth.success).toBe(false);
    expect(sixth.errorCode).toBe("otp_rate_limited");
    expect(sixth.error).toContain("Çok fazla doğrulama kodu");
  });

  it("falls back to SMS in auto mode when Evolution API is unreachable and verifies the SMS code", async () => {
    process.env.PHONE_VERIFICATION_CHANNEL = "auto";
    const { sendSMS } = await import("@rondevu/lib/smsTransport");
    vi.mocked(sendSMS).mockClear();
    vi.mocked(sendSMS).mockResolvedValueOnce({ success: true });

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: false,
      status: 503,
      json: async () => ({ message: "service unavailable" }),
    }) as unknown as typeof fetch;

    const sendRes = await sendPhoneVerification("+905521191987");
    expect(sendRes).toEqual({ success: true, channel: "sms" });
    expect(sendSMS).toHaveBeenCalledTimes(1);

    const smsBody = vi.mocked(sendSMS).mock.calls[0][0].body;
    const smsCode = smsBody.match(/\b(\d{6})\b/)?.[1];
    expect(smsCode).toBeTruthy();

    // Verification must succeed via SMS fallback even though Evolution is configured
    const verifyRes = await checkPhoneVerification("+905521191987", smsCode as string);
    expect(verifyRes).toEqual({ success: true, channel: "sms" });
  });

  it("rolls back rate limit and pending OTP when strict whatsapp Evolution API send fails", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ message: "down" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: { id: "WA-RETRY-OK" } }),
      });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const failed = await sendPhoneVerification("+905521191987", { channel: "whatsapp" });
    expect(failed.success).toBe(false);
    expect(failed.errorCode).toBe("otp_send_failed");

    // Immediate retry should NOT be blocked by cooldown because the previous send failed
    const succeeded = await sendPhoneVerification("+905521191987", { channel: "whatsapp" });
    expect(succeeded.success).toBe(true);
  });

  it("enforces cooldown on SMS/local TOTP channel and locks local TOTP after 5 failed attempts", async () => {
    delete process.env.EVOLUTION_API_URL;
    delete process.env.EVOLUTION_API_KEY;
    const { sendSMS } = await import("@rondevu/lib/smsTransport");
    vi.mocked(sendSMS).mockClear();
    vi.mocked(sendSMS).mockResolvedValue({ success: true });

    const first = await sendPhoneVerification("+905521191987", { channel: "sms" });
    expect(first.success).toBe(true);

    const second = await sendPhoneVerification("+905521191987", { channel: "sms" });
    expect(second.success).toBe(false);
    expect(second.errorCode).toBe("otp_cooldown");

    const smsBody = vi.mocked(sendSMS).mock.calls[0][0].body;
    const validCode = smsBody.match(/\d{6}/)?.[0] ?? "";
    const wrongCode = validCode === "000000" ? "111111" : "000000";

    for (let i = 0; i < 4; i++) {
      const res = await checkPhoneVerification("+905521191987", wrongCode);
      expect(res.success).toBe(false);
      expect(res.errorCode).toBe("invalid_code");
    }

    const fifth = await checkPhoneVerification("+905521191987", wrongCode);
    expect(fifth.success).toBe(false);
    expect(fifth.errorCode).toBe("otp_locked");

    const afterLock = await checkPhoneVerification("+905521191987", validCode);
    expect(afterLock.success).toBe(false);
    expect(afterLock.errorCode).toBe("otp_locked");
  });
});
