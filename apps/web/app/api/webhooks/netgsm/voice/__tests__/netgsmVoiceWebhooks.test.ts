import { computeNetgsmWebhookSignature } from "@rondevu/lib/voice";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const handleGatherCallback = vi.fn();
const handleStatusCallback = vi.fn();

vi.mock("@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container", () => ({
  getVoiceConfirmationService: () => ({
    handleGatherCallback,
    handleStatusCallback,
  }),
}));

import { POST as gatherPOST } from "../gather/route";
import { POST as statusPOST } from "../status/route";

const SECRET = "netgsm-test-webhook-secret-999";

function createJsonRequest(
  url: string,
  bodyObj: Record<string, unknown>,
  headers: Record<string, string> = {}
) {
  const rawBody = JSON.stringify(bodyObj);
  return {
    rawBody,
    request: new NextRequest(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...headers,
      },
      body: rawBody,
    }),
  };
}

describe("NetGSM voice webhooks (fail-closed 403 & callbacks)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NETGSM_VOICE_WEBHOOK_SECRET", SECRET);
    vi.stubEnv("NEXT_PUBLIC_WEBAPP_URL", "https://rondevu.org");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns 403 fail-closed when NETGSM_VOICE_WEBHOOK_SECRET is unset", async () => {
    vi.stubEnv("NETGSM_VOICE_WEBHOOK_SECRET", "");
    const { request } = createJsonRequest(
      "https://rondevu.org/api/webhooks/netgsm/voice/gather?test=1",
      { digit: "1" },
      { authorization: `Bearer ${SECRET}` }
    );

    const res = await gatherPOST(request);
    expect(res.status).toBe(403);
  });

  it("returns 403 when signature/token header is missing or invalid", async () => {
    const { request: unsignedReq } = createJsonRequest(
      "https://rondevu.org/api/webhooks/netgsm/voice/gather?test=1",
      { digit: "1" }
    );
    expect((await gatherPOST(unsignedReq)).status).toBe(403);

    const { request: badSigReq } = createJsonRequest(
      "https://rondevu.org/api/webhooks/netgsm/voice/status?callId=10",
      { status: "noanswer" },
      { "x-netgsm-signature": "deadbeef" }
    );
    expect((await statusPOST(badSigReq)).status).toBe(403);
  });

  it("accepts valid HMAC-SHA256 signature on gather test webhook and returns Turkish prompt", async () => {
    const payload = { digit: "1" };
    const rawBody = JSON.stringify(payload);
    const sig = computeNetgsmWebhookSignature(rawBody, SECRET);

    const req = new NextRequest(
      "https://rondevu.org/api/webhooks/netgsm/voice/gather?test=1&businessName=Klinik%20A",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-netgsm-signature": `sha256=${sig}`,
        },
        body: rawBody,
      }
    );

    const res = await gatherPOST(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; digit: string; promptText: string };
    expect(json.ok).toBe(true);
    expect(json.digit).toBe("1");
    expect(json.promptText).toContain("Klinik A randevunuz onaylandı");
  });

  it("accepts valid Bearer token on status webhook and normalizes NetGSM status", async () => {
    handleStatusCallback.mockResolvedValue({ updated: true, status: "NO_ANSWER" });
    const { request } = createJsonRequest(
      "https://rondevu.org/api/webhooks/netgsm/voice/status?callId=42",
      { bulkid: "NETGSM_42", status: "noanswer" },
      { authorization: `Bearer ${SECRET}` }
    );

    const res = await statusPOST(request);
    expect(res.status).toBe(200);
    expect(handleStatusCallback).toHaveBeenCalledWith({
      callId: 42,
      callSid: "NETGSM_42",
      callStatus: "no-answer",
    });
  });
});
