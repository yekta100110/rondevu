import process from "node:process";
import { normalizePhoneNumber } from "./normalizePhoneNumber";

export interface EvolutionSendTextPayload {
  to: string;
  text: string;
  /** Override retry count for this call (clamped to 0..3). */
  maxRetries?: number;
  /** Override request timeout in milliseconds (clamped to 1000..30000). */
  timeoutMs?: number;
}

export interface EvolutionSendResult {
  success: boolean;
  messageId?: string;
  simulated?: boolean;
  statusCode?: number;
  retryable?: boolean;
  error?: string;
}

export interface EvolutionConnectionStateResult {
  connected: boolean;
  state?: string;
  error?: string;
}

export interface EvolutionConfig {
  baseUrl: string;
  apiKey: string;
  instance: string;
  timeoutMs: number;
  maxRetries: number;
  simulation: boolean;
  allowPrivateHttp: boolean;
}

const DEFAULT_INSTANCE = "rondevu";
const DEFAULT_TIMEOUT_MS = 8_000;
const MIN_TIMEOUT_MS = 1_000;
const MAX_TIMEOUT_MS = 30_000;
const DEFAULT_MAX_RETRIES = 1;
const MAX_ALLOWED_RETRIES = 3;
const RETRY_BASE_DELAY_MS = 250;
const E164_REGEX = /^\+[1-9]\d{6,14}$/;
const INSTANCE_NAME_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;

function clampInteger(raw: string | number | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw === "") return fallback;
  const parsed = typeof raw === "number" ? raw : Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(parsed)));
}

function isExplicitlyDisabled(raw: string | undefined): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === "false" || normalized === "0" || normalized === "off";
}

function isExplicitlyEnabled(raw: string | undefined): boolean {
  if (!raw) return false;
  const normalized = raw.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "on";
}

function parseValidatedBaseUrl(rawUrl: string | undefined, allowPrivateHttp: boolean): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    if (parsed.protocol === "http:" && !allowPrivateHttp) {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function getEvolutionConfig(): EvolutionConfig | null {
  if (isExplicitlyDisabled(process.env.EVOLUTION_WHATSAPP_ENABLED)) {
    return null;
  }

  const simulation = isExplicitlyEnabled(process.env.EVOLUTION_API_SIMULATION);
  const allowPrivateHttp = !isExplicitlyDisabled(process.env.EVOLUTION_API_ALLOW_PRIVATE_HTTP);
  const instance = (process.env.EVOLUTION_INSTANCE || DEFAULT_INSTANCE).trim();

  if (!INSTANCE_NAME_REGEX.test(instance)) {
    return null;
  }

  const timeoutMs = clampInteger(
    process.env.EVOLUTION_API_TIMEOUT_MS,
    DEFAULT_TIMEOUT_MS,
    MIN_TIMEOUT_MS,
    MAX_TIMEOUT_MS
  );
  const maxRetries = clampInteger(
    process.env.EVOLUTION_API_MAX_RETRIES,
    DEFAULT_MAX_RETRIES,
    0,
    MAX_ALLOWED_RETRIES
  );

  if (simulation) {
    return {
      baseUrl: "https://simulation.evolution.invalid",
      apiKey: "",
      instance,
      timeoutMs,
      maxRetries: 0,
      simulation: true,
      allowPrivateHttp,
    };
  }

  const baseUrl = parseValidatedBaseUrl(process.env.EVOLUTION_API_URL, allowPrivateHttp);
  const apiKey = process.env.EVOLUTION_API_KEY?.trim() || "";

  if (!baseUrl || !apiKey) {
    return null;
  }

  return {
    baseUrl,
    apiKey,
    instance,
    timeoutMs,
    maxRetries,
    simulation: false,
    allowPrivateHttp,
  };
}

export function isEvolutionConfigured(): boolean {
  return getEvolutionConfig() !== null;
}

export function getEvolutionConfigSummary() {
  const config = getEvolutionConfig();
  return {
    configured: config !== null,
    simulation: config?.simulation ?? false,
    instance: config?.instance ?? null,
    timeoutMs: config?.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxRetries: config?.maxRetries ?? DEFAULT_MAX_RETRIES,
  };
}

/**
 * Formats a phone number to E.164 and strips the leading "+" as expected by Evolution API.
 * Returns null if the number is not a valid E.164 phone number.
 */
export function formatEvolutionRecipientNumber(
  rawPhone: string
): { e164: string; evolutionNumber: string } | null {
  const e164 = normalizePhoneNumber(rawPhone, "general");
  if (!e164 || !E164_REGEX.test(e164)) {
    return null;
  }
  return {
    e164,
    evolutionNumber: e164.slice(1),
  };
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractMessageId(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const record = body as Record<string, unknown>;
  const key = record.key;
  if (key && typeof key === "object" && typeof (key as Record<string, unknown>).id === "string") {
    return (key as Record<string, unknown>).id as string;
  }
  if (typeof record.messageId === "string") {
    return record.messageId;
  }
  if (typeof record.id === "string") {
    return record.id;
  }
  return undefined;
}

function sanitizeHttpError(status: number): string {
  if (status === 401 || status === 403) {
    return "Evolution API authentication failed.";
  }
  if (status === 404) {
    return "Evolution API instance or endpoint was not found.";
  }
  if (status === 429) {
    return "Evolution API rate limit exceeded.";
  }
  if (status >= 500) {
    return `Evolution API server error (HTTP ${status}).`;
  }
  return `Evolution API request failed (HTTP ${status}).`;
}

/**
 * Sends a plain text WhatsApp message directly via Evolution API (`POST /message/sendText/:instance`).
 * Never exposes API keys or raw phone/message bodies in error strings.
 */
export async function sendEvolutionTextMessage(
  payload: EvolutionSendTextPayload
): Promise<EvolutionSendResult> {
  const config = getEvolutionConfig();
  if (!config) {
    return {
      success: false,
      retryable: false,
      error: "Evolution API is not configured or is disabled.",
    };
  }

  const recipient = formatEvolutionRecipientNumber(payload.to);
  if (!recipient) {
    return {
      success: false,
      retryable: false,
      error: "Invalid recipient phone number.",
    };
  }

  const text = payload.text.trim();
  if (!text) {
    return {
      success: false,
      retryable: false,
      error: "Message text cannot be empty.",
    };
  }

  if (config.simulation) {
    return {
      success: true,
      simulated: true,
      messageId: `evo-sim-${Date.now()}`,
    };
  }

  const timeoutMs = clampInteger(payload.timeoutMs, config.timeoutMs, MIN_TIMEOUT_MS, MAX_TIMEOUT_MS);
  const maxRetries = clampInteger(payload.maxRetries, config.maxRetries, 0, MAX_ALLOWED_RETRIES);
  const endpoint = `${config.baseUrl}/message/sendText/${encodeURIComponent(config.instance)}`;

  let lastResult: EvolutionSendResult = {
    success: false,
    retryable: true,
    error: "Evolution API request failed.",
  };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: config.apiKey,
        },
        body: JSON.stringify({
          number: recipient.evolutionNumber,
          text,
        }),
        signal: controller.signal,
      });

      const responseBody = await response.json().catch(() => null);

      if (response.ok) {
        return {
          success: true,
          statusCode: response.status,
          messageId: extractMessageId(responseBody),
        };
      }

      const retryable = isRetryableStatus(response.status);
      lastResult = {
        success: false,
        statusCode: response.status,
        retryable,
        error: sanitizeHttpError(response.status),
      };

      if (!retryable || attempt === maxRetries) {
        return lastResult;
      }
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === "AbortError";
      lastResult = {
        success: false,
        retryable: true,
        error: isTimeout ? "Evolution API request timed out." : "Evolution API network request failed.",
      };

      if (attempt === maxRetries) {
        return lastResult;
      }
    } finally {
      clearTimeout(timer);
    }

    const backoffMs = RETRY_BASE_DELAY_MS * 2 ** attempt;
    await sleep(backoffMs);
  }

  return lastResult;
}

/**
 * Checks the Evolution API instance connection state (`GET /instance/connectionState/:instance`).
 */
export async function getEvolutionConnectionState(): Promise<EvolutionConnectionStateResult> {
  const config = getEvolutionConfig();
  if (!config) {
    return {
      connected: false,
      error: "Evolution API is not configured or is disabled.",
    };
  }

  if (config.simulation) {
    return {
      connected: true,
      state: "open",
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const endpoint = `${config.baseUrl}/instance/connectionState/${encodeURIComponent(config.instance)}`;
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        apikey: config.apiKey,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        connected: false,
        error: sanitizeHttpError(response.status),
      };
    }

    const data = (await response.json().catch(() => null)) as {
      instance?: { state?: string };
      state?: string;
    } | null;
    const state = data?.instance?.state ?? data?.state;

    return {
      connected: state === "open",
      state,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === "AbortError";
    return {
      connected: false,
      error: isTimeout
        ? "Evolution API connection check timed out."
        : "Evolution API connection check failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}
