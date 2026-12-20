import process from "node:process";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeNetgsmWebhookSignature,
  getActiveVoiceProviderId,
  getAdminVoiceConfigOverview,
  getVoiceProvider,
  mapNetgsmCallStatus,
  NetgsmVoiceProvider,
  TwilioVoiceProvider,
  validateNetgsmWebhookAuth,
} from "./index";

describe("VoiceProvider abstraction & NetgsmVoiceProvider", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("defaults to twilio and switches to netgsm via VOICE_PROVIDER env", () => {
    delete process.env.VOICE_PROVIDER;
    expect(getActiveVoiceProviderId()).toBe("twilio");
    expect(getVoiceProvider()).toBeInstanceOf(TwilioVoiceProvider);

    process.env.VOICE_PROVIDER = "netgsm";
    expect(getActiveVoiceProviderId()).toBe("netgsm");
    expect(getVoiceProvider()).toBeInstanceOf(NetgsmVoiceProvider);

    process.env.VOICE_PROVIDER = "  NETGSM ";
    expect(getActiveVoiceProviderId()).toBe("netgsm");
  });

  it("returns readiness overview for both providers without leaking secrets", () => {
    process.env.VOICE_PROVIDER = "netgsm";
    process.env.TWILIO_SID = "AC_secret_sid_value";
    process.env.TWILIO_TOKEN = "twilio_super_secret_token";
    process.env.TWILIO_VOICE_FROM_NUMBER = "+905521191987";
    process.env.NETGSM_USERCODE = "8503001234";
    process.env.NETGSM_PASSWORD = "netgsm_super_secret_password";
    process.env.NETGSM_VOICE_CALLER_ID = "08503001234";
    process.env.NETGSM_VOICE_WEBHOOK_SECRET = "netgsm_webhook_secret_xyz";
    process.env.NEXT_PUBLIC_WEBAPP_URL = "https://rondevu.org";

    const overview = getAdminVoiceConfigOverview();
    expect(overview.provider).toBe("netgsm");
    expect(overview.providerLabel).toBe("NetGSM");
    expect(overview.configured).toBe(true);
    expect(overview.supportsRawTwiml).toBe(false);
    expect(overview.missingCount).toBe(0);
    expect(overview.providers.twilio.configured).toBe(true);
    expect(overview.providers.twilio.supportsRawTwiml).toBe(true);
    expect(overview.providers.netgsm.configured).toBe(true);
    expect(overview.providers.netgsm.fromNumberMasked).toBe("085****1234");

    const serialized = JSON.stringify(overview);
    expect(serialized).not.toContain("twilio_super_secret_token");
    expect(serialized).not.toContain("AC_secret_sid_value");
    expect(serialized).not.toContain("netgsm_super_secret_password");
    expect(serialized).not.toContain("netgsm_webhook_secret_xyz");
  });

  it("places NetGSM simulated test call safely without outbound HTTP", async () => {
    const provider = new NetgsmVoiceProvider();
    const mockFetch = vi.fn();

    const result = await provider.placeCall(
      {
        to: "0555 123 45 67",
        businessName: "Salon Yekta",
        customerName: "Ayşe",
        timeLabel: "saat 14:30",
        forceSimulation: true,
      },
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).not.toHaveBeenCalled();
    expect(result.success).toBe(true);
    expect(result.provider).toBe("netgsm");
    expect(result.mode).toBe("simulation");
    expect(result.normalizedTo).toBe("+905551234567");
    expect(result.callSid).toMatch(/^NETGSM_SIM_/);

    const invalid = await provider.placeCall(
      { to: "123", forceSimulation: true },
      mockFetch as unknown as typeof fetch
    );
    expect(invalid.success).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("places NetGSM live call using mocked fetch when configured and not simulating", async () => {
    vi.stubEnv("NODE_ENV", "production");
    process.env.VOICE_SIMULATION = "false";
    process.env.NETGSM_VOICE_SIMULATION = "false";
    process.env.NETGSM_USERCODE = "8503001234";
    process.env.NETGSM_PASSWORD = "secret";
    process.env.NETGSM_VOICE_CALLER_ID = "08503001234";
    process.env.NETGSM_VOICE_WEBHOOK_SECRET = "wh-secret";

    const mockFetch = vi.fn(async () => new Response("00 987654321", { status: 200 }));
    const provider = new NetgsmVoiceProvider();

    const result = await provider.placeCall(
      {
        to: "0555 111 22 33",
        promptText: "Merhaba, randevunuzu onaylıyorsanız 1'e basın.",
        gatherActionUrl: "https://rondevu.org/api/webhooks/netgsm/voice/gather?callId=9",
        statusCallbackUrl: "https://rondevu.org/api/webhooks/netgsm/voice/status?callId=9",
      },
      mockFetch as unknown as typeof fetch
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(result.success).toBe(true);
    expect(result.mode).toBe("live");
    expect(result.legacyMode).toBe("netgsm");
    expect(result.callSid).toBe("987654321");
    expect(result.normalizedTo).toBe("+905551112233");
  });

  it("verifies NetGSM credentials read-only and rejects invalid credentials (code 30)", async () => {
    process.env.NETGSM_USERCODE = "8503001234";
    process.env.NETGSM_PASSWORD = "secret";
    process.env.NETGSM_VOICE_CALLER_ID = "08503001234";
    process.env.NETGSM_VOICE_WEBHOOK_SECRET = "wh-secret";

    const provider = new NetgsmVoiceProvider();
    const okFetch = vi.fn(async () => new Response("00 125.50 TL", { status: 200 }));
    const okRes = await provider.verifyAccount(okFetch as unknown as typeof fetch);
    expect(okRes.ok).toBe(true);
    expect(okRes.provider).toBe("netgsm");
    expect(okRes.balance).toBe("125.50 TL");

    const badFetch = vi.fn(async () => new Response("30", { status: 200 }));
    const badRes = await provider.verifyAccount(badFetch as unknown as typeof fetch);
    expect(badRes.ok).toBe(false);
    expect(badRes.error).toContain("kod 30");
  });

  it("enforces fail-closed NetGSM webhook authentication", () => {
    const body = JSON.stringify({ callId: 42, digit: "1" });
    const secret = "super-secret-netgsm-webhook-key";

    // Missing secret -> fail-closed
    expect(
      validateNetgsmWebhookAuth({
        rawBody: body,
        tokenHeader: secret,
        secret: undefined,
      })
    ).toBe(false);

    // Valid HMAC-SHA256 signature (raw & sha256= prefixed)
    const sig = computeNetgsmWebhookSignature(body, secret);
    expect(
      validateNetgsmWebhookAuth({
        rawBody: body,
        signatureHeader: sig,
        secret,
      })
    ).toBe(true);
    expect(
      validateNetgsmWebhookAuth({
        rawBody: body,
        signatureHeader: `sha256=${sig}`,
        secret,
      })
    ).toBe(true);

    // Tampered payload
    expect(
      validateNetgsmWebhookAuth({
        rawBody: JSON.stringify({ callId: 42, digit: "2" }),
        signatureHeader: sig,
        secret,
      })
    ).toBe(false);

    // Valid token header & Bearer auth
    expect(
      validateNetgsmWebhookAuth({
        rawBody: body,
        tokenHeader: secret,
        secret,
      })
    ).toBe(true);
    expect(
      validateNetgsmWebhookAuth({
        rawBody: body,
        authorizationHeader: `Bearer ${secret}`,
        secret,
      })
    ).toBe(true);

    // Missing or wrong token
    expect(validateNetgsmWebhookAuth({ rawBody: body, secret })).toBe(false);
    expect(
      validateNetgsmWebhookAuth({
        rawBody: body,
        authorizationHeader: "Bearer wrong-token",
        secret,
      })
    ).toBe(false);
  });

  it("maps NetGSM call statuses to unified statuses", () => {
    expect(mapNetgsmCallStatus("answered")).toBe("completed");
    expect(mapNetgsmCallStatus("noanswer")).toBe("no-answer");
    expect(mapNetgsmCallStatus("mesgul")).toBe("busy");
    expect(mapNetgsmCallStatus("rejected")).toBe("failed");
  });
});
