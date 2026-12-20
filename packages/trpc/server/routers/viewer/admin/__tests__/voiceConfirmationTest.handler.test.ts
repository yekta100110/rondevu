import process from "node:process";
import { afterEach, describe, expect, it } from "vitest";
import type { TrpcSessionUser } from "../../../../types";
import {
  getVoiceConfigHandler,
  previewVoiceTwimlHandler,
  sendTestVoiceCallHandler,
  verifyVoiceConfigHandler,
} from "../voiceConfirmationTest.handler";

const mockCtx = { user: { id: 1, role: "ADMIN" } as TrpcSessionUser };

describe("admin voiceConfirmationTest.handler", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("returns provider-agnostic overview with both twilio and netgsm summaries", async () => {
    process.env.VOICE_PROVIDER = "netgsm";
    process.env.NETGSM_USERCODE = "8503001234";
    process.env.NETGSM_PASSWORD = "pw";
    process.env.NETGSM_VOICE_CALLER_ID = "08503001234";
    process.env.NETGSM_VOICE_WEBHOOK_SECRET = "sec";

    const config = await getVoiceConfigHandler({ ctx: mockCtx });
    expect(config.provider).toBe("netgsm");
    expect(config.providerLabel).toBe("NetGSM");
    expect(config.supportsRawTwiml).toBe(false);
    expect(config.providers.twilio.provider).toBe("twilio");
    expect(config.providers.netgsm.provider).toBe("netgsm");
    expect(config.providers.netgsm.configured).toBe(true);
  });

  it("previews Turkish prompts for both twilio (with raw XML) and netgsm (without raw XML)", async () => {
    process.env.VOICE_PROVIDER = "twilio";
    const twilioPreview = await previewVoiceTwimlHandler({
      ctx: mockCtx,
      input: { businessName: "Salon A", customerName: "Ali", timeLabel: "saat 15:00" },
    });
    expect(twilioPreview.provider).toBe("twilio");
    expect(twilioPreview.supportsRawTwiml).toBe(true);
    expect(twilioPreview.steps.outbound.text).toContain("Salon A");
    expect(twilioPreview.steps.outbound.rawXml).toContain("<Gather");

    process.env.VOICE_PROVIDER = "netgsm";
    const netgsmPreview = await previewVoiceTwimlHandler({
      ctx: mockCtx,
      input: { businessName: "Salon A", customerName: "Ali", timeLabel: "saat 15:00" },
    });
    expect(netgsmPreview.provider).toBe("netgsm");
    expect(netgsmPreview.supportsRawTwiml).toBe(false);
    expect(netgsmPreview.steps.outbound.text).toContain("Salon A");
    expect(netgsmPreview.steps.outbound.rawXml).toBeNull();
  });

  it("runs dry-run simulation calls safely for both providers", async () => {
    process.env.VOICE_PROVIDER = "twilio";
    const twilioRes = await sendTestVoiceCallHandler({
      ctx: mockCtx,
      input: {
        phoneNumber: "0555 123 45 67",
        businessName: "Test İşletmesi",
        customerName: "Ahmet",
        timeLabel: "saat 14:30",
        dryRun: true,
      },
    });
    expect(twilioRes.success).toBe(true);
    expect(twilioRes.provider).toBe("twilio");
    expect(twilioRes.mode).toBe("simulation");

    process.env.VOICE_PROVIDER = "netgsm";
    const netgsmRes = await sendTestVoiceCallHandler({
      ctx: mockCtx,
      input: {
        phoneNumber: "0555 123 45 67",
        businessName: "Test İşletmesi",
        customerName: "Ahmet",
        timeLabel: "saat 14:30",
        dryRun: true,
      },
    });
    expect(netgsmRes.success).toBe(true);
    expect(netgsmRes.provider).toBe("netgsm");
    expect(netgsmRes.mode).toBe("simulation");
    expect(netgsmRes.callSid).toMatch(/^NETGSM_SIM_/);
  });

  it("returns clean error from verifyVoiceConfigHandler when selected provider credentials are missing", async () => {
    delete process.env.NETGSM_USERCODE;
    delete process.env.NETGSM_PASSWORD;
    const res = await verifyVoiceConfigHandler({ ctx: mockCtx, input: { provider: "netgsm" } });
    expect(res.ok).toBe(false);
    expect(res.provider).toBe("netgsm");
  });
});
