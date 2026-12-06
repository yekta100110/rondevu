import process from "node:process";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  formatEvolutionRecipientNumber,
  getEvolutionConfig,
  getEvolutionConfigSummary,
  getEvolutionConnectionState,
  isEvolutionConfigured,
  sendEvolutionTextMessage,
} from "./evolutionApi";

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

describe("evolutionApi", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    process.env = { ...originalEnv };
    delete process.env.EVOLUTION_API_URL;
    delete process.env.EVOLUTION_API_KEY;
    delete process.env.EVOLUTION_INSTANCE;
    delete process.env.EVOLUTION_API_TIMEOUT_MS;
    delete process.env.EVOLUTION_API_MAX_RETRIES;
    delete process.env.EVOLUTION_API_ALLOW_PRIVATE_HTTP;
    delete process.env.EVOLUTION_API_SIMULATION;
    delete process.env.EVOLUTION_WHATSAPP_ENABLED;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  it("returns null config when required env variables are missing", () => {
    expect(isEvolutionConfigured()).toBe(false);
    expect(getEvolutionConfig()).toBeNull();
  });

  it("respects EVOLUTION_WHATSAPP_ENABLED=false kill-switch", () => {
    process.env.EVOLUTION_API_URL = "https://wp.rondevu.org";
    process.env.EVOLUTION_API_KEY = "secret-key";
    process.env.EVOLUTION_WHATSAPP_ENABLED = "false";

    expect(isEvolutionConfigured()).toBe(false);
    expect(getEvolutionConfigSummary().configured).toBe(false);
  });

  it("rejects HTTP URLs when EVOLUTION_API_ALLOW_PRIVATE_HTTP=false", () => {
    process.env.EVOLUTION_API_URL = "http://evolution-api:8080";
    process.env.EVOLUTION_API_KEY = "secret-key";
    process.env.EVOLUTION_API_ALLOW_PRIVATE_HTTP = "false";

    expect(isEvolutionConfigured()).toBe(false);
  });

  it("normalizes Turkish local and E.164 phone numbers for Evolution API", () => {
    expect(formatEvolutionRecipientNumber("0552 119 19 87")).toEqual({
      e164: "+905521191987",
      evolutionNumber: "905521191987",
    });
    expect(formatEvolutionRecipientNumber("+905521191987")).toEqual({
      e164: "+905521191987",
      evolutionNumber: "905521191987",
    });
    expect(formatEvolutionRecipientNumber("123")).toBeNull();
  });

  it("sends text message directly to Evolution API with apikey header and stripped plus number", async () => {
    process.env.EVOLUTION_API_URL = "http://evolution-api:8080/";
    process.env.EVOLUTION_API_KEY = "super-secret-evo-key";
    process.env.EVOLUTION_INSTANCE = "rondevu";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ key: { id: "BAE5F123456" } }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEvolutionTextMessage({
      to: "05521191987",
      text: "rOndevu test mesajı",
    });

    expect(result).toEqual({
      success: true,
      statusCode: 201,
      messageId: "BAE5F123456",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("http://evolution-api:8080/message/sendText/rondevu");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({
      "Content-Type": "application/json",
      apikey: "super-secret-evo-key",
    });
    expect(JSON.parse(init.body)).toEqual({
      number: "905521191987",
      text: "rOndevu test mesajı",
    });
  });

  it("retries once on transient 503 failure and succeeds on second attempt", async () => {
    process.env.EVOLUTION_API_URL = "https://wp.rondevu.org";
    process.env.EVOLUTION_API_KEY = "secret-key";
    process.env.EVOLUTION_API_MAX_RETRIES = "1";

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ error: "temporarily unavailable" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ key: { id: "MSG-2" } }),
      });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEvolutionTextMessage({
      to: "+905521191987",
      text: "Yeniden deneme testi",
    });

    expect(result.success).toBe(true);
    expect(result.messageId).toBe("MSG-2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not retry on 401 authentication failure and never leaks apiKey", async () => {
    process.env.EVOLUTION_API_URL = "https://wp.rondevu.org";
    process.env.EVOLUTION_API_KEY = "do-not-leak-this-key";
    process.env.EVOLUTION_API_MAX_RETRIES = "2";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ message: "Unauthorized" }),
    });
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEvolutionTextMessage({
      to: "+905521191987",
      text: "Yetki testi",
    });

    expect(result.success).toBe(false);
    expect(result.retryable).toBe(false);
    expect(result.statusCode).toBe(401);
    expect(result.error).not.toContain("do-not-leak-this-key");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("supports simulation mode without performing any network calls", async () => {
    process.env.EVOLUTION_API_SIMULATION = "true";
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const result = await sendEvolutionTextMessage({
      to: "+905521191987",
      text: "Simülasyon mesajı",
    });

    expect(result.success).toBe(true);
    expect(result.simulated).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();

    const state = await getEvolutionConnectionState();
    expect(state).toEqual({ connected: true, state: "open" });
  });
});
