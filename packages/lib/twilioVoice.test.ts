import process from "node:process";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildGatherResponseTwiml,
  buildVoiceConfirmationTwiml,
  computeTwilioSignature,
  getTwilioVoiceConfig,
  getTwilioVoiceConfigSummary,
  isTwilioVoiceSimulationMode,
  placeTwilioVoiceCall,
  validateTwilioSignature,
  verifyTwilioVoiceAccount,
} from "./twilioVoice";

describe("twilioVoice", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });
  it("builds valid Turkish TwiML with Gather numDigits=1 and XML escaping", () => {
    const xml = buildVoiceConfirmationTwiml({
      businessName: "Güzellik & Bakım <Studio>",
      customerName: "Ayşe",
      timeLabel: "saat 14:30",
      gatherActionUrl: "https://rondevu.org/api/webhooks/twilio/voice/gather?callId=42&step=1",
    });

    expect(xml).toContain('language="tr-TR"');
    expect(xml).toContain('<Gather numDigits="1"');
    expect(xml).toContain("Onaylıyorsanız 1&apos;e, iptal etmek için 2&apos;ye basın.");
    expect(xml).toContain("Güzellik &amp; Bakım &lt;Studio&gt;");
    expect(xml).toContain("callId=42&amp;step=1");
  });

  it("builds gather response TwiML for 1 (confirm), 2 (cancel), and invalid digits", () => {
    const confirmed = buildGatherResponseTwiml({ digit: "1", businessName: "Klinik A" });
    expect(confirmed).toContain("randevunuz onaylandı");
    expect(confirmed).toContain("<Hangup/>");

    const cancelled = buildGatherResponseTwiml({ digit: "2", businessName: "Klinik A" });
    expect(cancelled).toContain("randevunuz iptal edildi");
    expect(cancelled).toContain("<Hangup/>");

    const retry = buildGatherResponseTwiml({
      digit: "9",
      retryActionUrl: "https://rondevu.org/api/webhooks/twilio/voice/gather?callId=5",
    });
    expect(retry).toContain('<Gather numDigits="1"');
    expect(retry).toContain("Geçersiz bir tuşa bastınız");
  });

  it("validates Twilio HMAC-SHA1 signatures accurately", () => {
    const url = "https://rondevu.org/api/webhooks/twilio/voice/gather?callId=10";
    const params = { CallSid: "CA123456", Digits: "1", From: "+905551234567" };
    const authToken = "test-twilio-auth-token";
    const signature = computeTwilioSignature(url, params, authToken);

    expect(validateTwilioSignature({ url, params, signature, authToken })).toBe(true);
    expect(validateTwilioSignature({ url, params: { ...params, Digits: "2" }, signature, authToken })).toBe(
      false
    );
    expect(validateTwilioSignature({ url, params, signature: null, authToken })).toBe(false);
  });

  it("runs safely in simulation mode in test environment without outbound HTTP calls", async () => {
    expect(isTwilioVoiceSimulationMode()).toBe(true);

    const okResult = await placeTwilioVoiceCall({
      to: "0555 123 45 67",
      twimlUrl: "https://rondevu.org/api/webhooks/twilio/voice/outbound?callId=1",
      statusCallbackUrl: "https://rondevu.org/api/webhooks/twilio/voice/status?callId=1",
    });
    expect(okResult.success).toBe(true);
    expect(okResult.mode).toBe("simulation");
    expect(okResult.callSid).toMatch(/^SIM_/);

    const invalidResult = await placeTwilioVoiceCall({
      to: "123",
      twimlUrl: "https://rondevu.org/outbound",
      statusCallbackUrl: "https://rondevu.org/status",
    });
    expect(invalidResult.success).toBe(false);
  });

  it("reads trimmed Twilio env keys with SMS fallback and never exposes secrets in summary", () => {
    process.env.TWILIO_SID = " AC-test-account-sid-example ";
    process.env.TWILIO_TOKEN = " secret-token-value ";
    process.env.TWILIO_VOICE_FROM_NUMBER = "+905521191987";
    process.env.TWILIO_PHONE_NUMBER = "+14155553253";
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;

    const config = getTwilioVoiceConfig();
    expect(config.accountSid).toBe("AC-test-account-sid-example");
    expect(config.authToken).toBe("secret-token-value");
    expect(config.fromNumber).toBe("+905521191987");

    const summary = getTwilioVoiceConfigSummary();
    expect(summary.configured).toBe(true);
    expect(summary.accountSidSource).toBe("TWILIO_SID");
    expect(summary.authTokenSource).toBe("TWILIO_TOKEN");
    expect(summary.fromNumberSource).toBe("TWILIO_VOICE_FROM_NUMBER");
    expect(summary.fromNumberMasked).toBe("+90******1987");
    expect(JSON.stringify(summary)).not.toContain("secret-token-value");
    expect(JSON.stringify(summary)).not.toContain("AC-test-account-sid-example");
  });

  it("verifies Twilio account and matches verified OutgoingCallerId read-only", async () => {
    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.endsWith("/IncomingPhoneNumbers.json")) {
        return new Response(
          JSON.stringify({
            incoming_phone_numbers: [{ phone_number: "+14155553253", capabilities: { voice: true } }],
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/OutgoingCallerIds.json")) {
        return new Response(
          JSON.stringify({
            outgoing_caller_ids: [{ phone_number: "+905521191987" }],
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({ status: "active", type: "Trial", friendly_name: "Test Account" }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    const res = await verifyTwilioVoiceAccount(
      { accountSid: "AC123", authToken: "tok", fromNumber: "+905521191987" },
      mockFetch
    );

    expect(res.ok).toBe(true);
    expect(res.accountStatus).toBe("active");
    expect(res.accountType).toBe("Trial");
    expect(res.fromNumberMatch).toBe("outgoing_caller_id");
    expect(res.incomingVoiceCount).toBe(1);
    expect(res.verifiedCallerIdCount).toBe(1);
  });

  it("supports inline TwiML dry-run simulation without outbound HTTP calls", async () => {
    const twiml = buildVoiceConfirmationTwiml({
      businessName: "Test Klinik",
      customerName: "Ali",
      timeLabel: "saat 10:00",
      gatherActionUrl: "https://rondevu.org/api/webhooks/twilio/voice/gather?test=1",
    });

    const result = await placeTwilioVoiceCall({
      to: "0555 111 22 33",
      twiml,
      forceSimulation: true,
    });

    expect(result.success).toBe(true);
    expect(result.mode).toBe("simulation");
    expect(result.normalizedTo).toBe("+905551112233");
    expect(result.callSid).toMatch(/^SIM_/);
  });
});
