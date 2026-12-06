import process from "node:process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const revokeConsentByPhoneNumber = vi.fn();

vi.mock("@rondevu/features/whatsapp/repositories/WhatsAppConsentRepository", () => ({
  WhatsAppConsentRepository: class {
    revokeConsentByPhoneNumber = revokeConsentByPhoneNumber;
  },
}));

import { POST } from "./route";

describe("POST /api/webhooks/evolution", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.env.EVOLUTION_WEBHOOK_SECRET = "super-secret-webhook-token";
    revokeConsentByPhoneNumber.mockResolvedValue({ preferencesRevoked: 1, consentsRevoked: 2 });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("fails closed with 503 when EVOLUTION_WEBHOOK_SECRET is not configured", async () => {
    delete process.env.EVOLUTION_WEBHOOK_SECRET;
    delete process.env.RONDEVU_EVOLUTION_WEBHOOK_SECRET;

    const req = new Request("http://localhost:3000/api/webhooks/evolution", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event: "messages.upsert" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(503);
    expect(revokeConsentByPhoneNumber).not.toHaveBeenCalled();
  });

  it("rejects unauthorized requests with 401", async () => {
    const req = new Request("http://localhost:3000/api/webhooks/evolution", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Rondevu-Evolution-Ingress": "wrong-secret",
      },
      body: JSON.stringify({ event: "messages.upsert" }),
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
    expect(revokeConsentByPhoneNumber).not.toHaveBeenCalled();
  });

  it("revokes WhatsApp consent on authenticated DUR opt-out message", async () => {
    const req = new Request("http://localhost:3000/api/webhooks/evolution", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Rondevu-Evolution-Ingress": "super-secret-webhook-token",
      },
      body: JSON.stringify({
        event: "messages.upsert",
        data: {
          key: { remoteJid: "905521191987@s.whatsapp.net", fromMe: false },
          message: { conversation: "DUR" },
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({
      processed: true,
      optOut: true,
      revoked: true,
      preferencesRevoked: 1,
      consentsRevoked: 2,
    });
    expect(revokeConsentByPhoneNumber).toHaveBeenCalledWith("+905521191987");
  });

  it("returns 200 without revoking for non-opt-out messages", async () => {
    const req = new Request("http://localhost:3000/api/webhooks/evolution", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer super-secret-webhook-token",
      },
      body: JSON.stringify({
        event: "messages.upsert",
        data: {
          key: { remoteJid: "905521191987@s.whatsapp.net", fromMe: false },
          message: { conversation: "Teşekkürler" },
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ processed: true, optOut: false });
    expect(revokeConsentByPhoneNumber).not.toHaveBeenCalled();
  });
});
