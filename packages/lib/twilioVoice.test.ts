import { describe, expect, it } from "vitest";
import {
  buildGatherResponseTwiml,
  buildVoiceConfirmationTwiml,
  computeTwilioSignature,
  isTwilioVoiceSimulationMode,
  placeTwilioVoiceCall,
  validateTwilioSignature,
} from "./twilioVoice";

describe("twilioVoice", () => {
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
});
