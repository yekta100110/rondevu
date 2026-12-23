import crypto from "node:crypto";
import process from "node:process";
import { normalizePhoneNumber } from "../normalizePhoneNumber";
import { buildVoiceConfirmationPromptText } from "./prompts";
import type {
  AdminVoiceConfigSummary,
  VoiceConfigCheckItem,
  VoiceOutboundCallInput,
  VoiceOutboundCallResult,
  VoiceProvider,
  VoiceProviderVerification,
  VoiceWebhookUrls,
} from "./types";

export interface NetgsmVoiceConfig {
  usercode: string | undefined;
  password: string | undefined;
  callerId: string | undefined;
  webhookSecret: string | undefined;
  apiUrl: string;
  balanceUrl: string;
}

const DEFAULT_NETGSM_VOICE_API_URL = "https://api.netgsm.com.tr/voicesms/send";
const DEFAULT_NETGSM_BALANCE_URL = "https://api.netgsm.com.tr/balance/list/get";

function readEnv(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
}

function maskValue(value: string | undefined): string | null {
  if (!value) return null;
  if (value.length <= 4) return "****";
  return `${value.slice(0, 3)}${"*".repeat(Math.max(0, value.length - 7))}${value.slice(-4)}`;
}

export function getNetgsmVoiceConfig(): NetgsmVoiceConfig {
  return {
    usercode: readEnv("NETGSM_USERCODE"),
    password: readEnv("NETGSM_PASSWORD"),
    callerId:
      readEnv("NETGSM_VOICE_CALLER_ID") || readEnv("NETGSM_CALLER_ID") || readEnv("NETGSM_SANTRAL_NO"),
    webhookSecret: readEnv("NETGSM_VOICE_WEBHOOK_SECRET"),
    apiUrl: readEnv("NETGSM_VOICE_API_URL") || DEFAULT_NETGSM_VOICE_API_URL,
    balanceUrl: DEFAULT_NETGSM_BALANCE_URL,
  };
}

export function isNetgsmVoiceConfigured(config: NetgsmVoiceConfig = getNetgsmVoiceConfig()): boolean {
  return Boolean(config.usercode && config.password && config.callerId && config.webhookSecret);
}

export function isNetgsmVoiceSimulationMode(config: NetgsmVoiceConfig = getNetgsmVoiceConfig()): boolean {
  if (process.env.NODE_ENV === "test") return true;
  if (process.env.NODE_ENV === "production") return false;
  if (readEnv("VOICE_SIMULATION") === "true" || readEnv("NETGSM_VOICE_SIMULATION") === "true") return true;
  return !isNetgsmVoiceConfigured(config);
}

export function computeNetgsmWebhookSignature(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

function constantTimeEquals(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8");
  const bBuf = Buffer.from(b, "utf8");
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

/**
 * Fail-closed NetGSM webhook authentication:
 * - Always rejects (returns false) if NETGSM_VOICE_WEBHOOK_SECRET is missing or empty.
 * - Accepts HMAC-SHA256 hex signature in `x-netgsm-signature` (optionally prefixed with `sha256=`)
 *   OR exact constant-time bearer/header token match in `x-netgsm-webhook-token` / `Authorization: Bearer ...`.
 */
export function validateNetgsmWebhookAuth({
  rawBody,
  signatureHeader,
  tokenHeader,
  authorizationHeader,
  secret = getNetgsmVoiceConfig().webhookSecret,
}: {
  rawBody: string;
  signatureHeader?: string | null;
  tokenHeader?: string | null;
  authorizationHeader?: string | null;
  secret?: string | undefined;
}): boolean {
  const trimmedSecret = secret?.trim();
  if (!trimmedSecret) {
    return false;
  }

  const trimmedSig = signatureHeader?.trim();
  if (trimmedSig) {
    const normalizedSig = trimmedSig.toLowerCase().startsWith("sha256=")
      ? trimmedSig.slice(7).trim().toLowerCase()
      : trimmedSig.toLowerCase();
    const expectedHex = computeNetgsmWebhookSignature(rawBody, trimmedSecret).toLowerCase();
    if (constantTimeEquals(expectedHex, normalizedSig)) {
      return true;
    }
    return false;
  }

  const trimmedToken = tokenHeader?.trim();
  if (trimmedToken) {
    return constantTimeEquals(trimmedSecret, trimmedToken);
  }

  const trimmedAuth = authorizationHeader?.trim();
  if (trimmedAuth && trimmedAuth.toLowerCase().startsWith("bearer ")) {
    const bearerToken = trimmedAuth.slice(7).trim();
    if (bearerToken) {
      return constantTimeEquals(trimmedSecret, bearerToken);
    }
  }

  return false;
}

export function mapNetgsmCallStatus(rawStatus: string | null | undefined): string {
  const value = (rawStatus ?? "").trim().toLowerCase();
  if (!value) return "";
  if (value === "answered" || value === "completed" || value === "ok" || value === "1") return "completed";
  if (value === "noanswer" || value === "no-answer" || value === "unanswered" || value === "timeout") {
    return "no-answer";
  }
  if (value === "busy" || value === "mesgul") return "busy";
  if (value === "failed" || value === "error" || value === "rejected" || value === "canceled") {
    return "failed";
  }
  return value;
}

export class NetgsmVoiceProvider implements VoiceProvider {
  readonly id = "netgsm" as const;
  readonly label = "NetGSM";
  readonly supportsRawTwiml = false;

  isConfigured(): boolean {
    return isNetgsmVoiceConfigured(getNetgsmVoiceConfig());
  }

  isSimulationMode(): boolean {
    return isNetgsmVoiceSimulationMode(getNetgsmVoiceConfig());
  }

  getConfigSummary(): AdminVoiceConfigSummary {
    const config = getNetgsmVoiceConfig();
    const forcedSimulation =
      readEnv("VOICE_SIMULATION") === "true" || readEnv("NETGSM_VOICE_SIMULATION") === "true";
    const configured = isNetgsmVoiceConfigured(config);
    const simulation = forcedSimulation || isNetgsmVoiceSimulationMode(config);
    const webhookBaseUrl = (readEnv("NEXT_PUBLIC_WEBAPP_URL") || "https://rondevu.org").replace(/\/$/, "");
    const callerSource = readEnv("NETGSM_VOICE_CALLER_ID")
      ? "NETGSM_VOICE_CALLER_ID"
      : readEnv("NETGSM_CALLER_ID")
        ? "NETGSM_CALLER_ID"
        : readEnv("NETGSM_SANTRAL_NO")
          ? "NETGSM_SANTRAL_NO"
          : "NETGSM_VOICE_CALLER_ID";

    const checks: VoiceConfigCheckItem[] = [
      {
        key: "usercode",
        label: "NetGSM kullanıcı kodu",
        ok: Boolean(config.usercode),
        value: maskValue(config.usercode),
        envHint: "NETGSM_USERCODE",
      },
      {
        key: "password",
        label: "NetGSM şifresi",
        ok: Boolean(config.password),
        value: config.password ? "Tanımlı" : null,
        envHint: "NETGSM_PASSWORD",
      },
      {
        key: "callerId",
        label: "Santral / Arayan numara",
        ok: Boolean(config.callerId),
        value: maskValue(config.callerId),
        envHint: callerSource,
      },
      {
        key: "webhookSecret",
        label: "Webhook doğrulama anahtarı",
        ok: Boolean(config.webhookSecret),
        value: config.webhookSecret ? "Tanımlı" : null,
        envHint: "NETGSM_VOICE_WEBHOOK_SECRET",
      },
      {
        key: "webhookUrl",
        label: "Webhook adresi",
        ok: Boolean(webhookBaseUrl),
        value: `${webhookBaseUrl}/api/webhooks/netgsm/voice/gather`,
        envHint: "NEXT_PUBLIC_WEBAPP_URL",
      },
    ];

    const missingCount = checks.filter((item) => !item.ok).length;

    return {
      provider: this.id,
      providerLabel: this.label,
      mode: simulation ? "simulation" : "live",
      configured,
      forcedSimulation,
      fromNumberMasked: maskValue(config.callerId),
      webhookBaseUrl,
      missingCount,
      checks,
      supportsRawTwiml: this.supportsRawTwiml,
    };
  }

  async verifyAccount(fetchImpl: typeof fetch = fetch): Promise<VoiceProviderVerification> {
    const config = getNetgsmVoiceConfig();
    if (!config.usercode || !config.password) {
      return {
        ok: false,
        provider: this.id,
        error: "NETGSM_USERCODE veya NETGSM_PASSWORD eksik.",
      };
    }

    if (!config.callerId) {
      return {
        ok: false,
        provider: this.id,
        error: "NETGSM_VOICE_CALLER_ID eksik.",
      };
    }

    if (!config.webhookSecret) {
      return {
        ok: false,
        provider: this.id,
        error: "NETGSM_VOICE_WEBHOOK_SECRET eksik.",
      };
    }

    try {
      const formBody = new URLSearchParams({
        usercode: config.usercode,
        password: config.password,
        stip: "2",
      });

      const res = await fetchImpl(config.balanceUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: formBody.toString(),
        signal: AbortSignal.timeout(15_000),
      });

      const rawText = (await res.text()).trim();
      if (!res.ok) {
        return {
          ok: false,
          provider: this.id,
          error: `NetGSM doğrulama hatası (HTTP ${res.status})`,
        };
      }

      const code = rawText.split(/\s+/)[0] ?? "";
      if (code === "30") {
        return {
          ok: false,
          provider: this.id,
          error: "NetGSM kullanıcı kodu veya şifre geçersiz (kod 30).",
        };
      }
      if (code === "40" || code === "60" || code === "70") {
        return {
          ok: false,
          provider: this.id,
          error: `NetGSM hesap doğrulama hatası (kod ${code}).`,
        };
      }

      return {
        ok: true,
        provider: this.id,
        accountStatus: "active",
        accountType: "NetGSM Santral",
        fromNumberMasked: maskValue(config.callerId),
        fromNumberMatch: "incoming_voice",
        balance: rawText.startsWith("00 ") ? rawText.slice(3).trim() : rawText || null,
      };
    } catch (err) {
      return {
        ok: false,
        provider: this.id,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  buildWebhookUrls({ callId, appBaseUrl }: { callId: number; appBaseUrl: string }): VoiceWebhookUrls {
    const cleanBase = appBaseUrl.replace(/\/$/, "");
    return {
      outboundUrl: `${cleanBase}/api/webhooks/netgsm/voice/gather?callId=${callId}`,
      gatherUrl: `${cleanBase}/api/webhooks/netgsm/voice/gather?callId=${callId}`,
      statusUrl: `${cleanBase}/api/webhooks/netgsm/voice/status?callId=${callId}`,
    };
  }

  buildTestGatherUrl(baseUrl: string, businessName: string): string {
    return `${baseUrl.replace(/\/$/, "")}/api/webhooks/netgsm/voice/gather?test=1&businessName=${encodeURIComponent(
      businessName
    )}`;
  }

  async placeCall(
    input: VoiceOutboundCallInput,
    fetchImpl: typeof fetch = fetch
  ): Promise<VoiceOutboundCallResult> {
    const normalizedTo = normalizePhoneNumber(input.to, "netgsm");
    const digitsOnly = normalizedTo.replace(/\D/g, "");
    const config = getNetgsmVoiceConfig();
    const shouldSimulate = Boolean(input.forceSimulation || isNetgsmVoiceSimulationMode(config));

    if (!digitsOnly || digitsOnly.length < 10) {
      return {
        success: false,
        provider: this.id,
        mode: shouldSimulate ? "simulation" : "live",
        legacyMode: shouldSimulate ? "simulation" : "netgsm",
        error: "Geçersiz telefon numarası.",
      };
    }

    if (shouldSimulate) {
      const callSid = `NETGSM_SIM_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      console.info(`[rOndevu NetGSM Sesli Teyit Simülasyonu] Alıcı: ${digitsOnly} | CallSid: ${callSid}`);
      return {
        success: true,
        provider: this.id,
        mode: "simulation",
        legacyMode: "simulation",
        callSid,
        normalizedTo: `+90${digitsOnly.slice(-10)}`,
      };
    }

    if (!isNetgsmVoiceConfigured(config)) {
      const error = "NetGSM Voice credentials are not configured.";
      console.error(`[netgsm-voice] ${error}`);
      return {
        success: false,
        provider: this.id,
        mode: "live",
        legacyMode: "netgsm",
        normalizedTo: `+90${digitsOnly.slice(-10)}`,
        error,
      };
    }

    const promptText =
      input.promptText?.trim() ||
      buildVoiceConfirmationPromptText({
        businessName: input.businessName || "rOndevu",
        customerName: input.customerName,
        timeLabel: input.timeLabel || "yaklaşan",
      });

    try {
      const payload = {
        usercode: config.usercode,
        password: config.password,
        callerId: config.callerId,
        no: digitsOnly,
        message: promptText,
        language: "tr-TR",
        gatherUrl: input.gatherActionUrl,
        statusCallbackUrl: input.statusCallbackUrl,
      };

      const res = await fetchImpl(config.apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });

      const rawText = (await res.text()).trim();
      if (!res.ok) {
        const error = `NetGSM Voice HTTP Error ${res.status}`;
        console.error("[netgsm-voice] Outbound call failed", { status: res.status });
        return {
          success: false,
          provider: this.id,
          mode: "live",
          legacyMode: "netgsm",
          normalizedTo: `+90${digitsOnly.slice(-10)}`,
          error,
        };
      }

      let parsedId: string | undefined;
      try {
        const parsed = JSON.parse(rawText) as {
          code?: string;
          jobid?: string;
          bulkid?: string;
          id?: string;
          description?: string;
        };
        if (parsed.code && parsed.code !== "00" && parsed.code !== "01" && parsed.code !== "02") {
          return {
            success: false,
            provider: this.id,
            mode: "live",
            legacyMode: "netgsm",
            normalizedTo: `+90${digitsOnly.slice(-10)}`,
            error: parsed.description || `NetGSM Voice hata kodu: ${parsed.code}`,
          };
        }
        parsedId = parsed.jobid || parsed.bulkid || parsed.id;
      } catch {
        const parts = rawText.split(/\s+/);
        const code = parts[0];
        if (code !== "00" && code !== "01" && code !== "02") {
          return {
            success: false,
            provider: this.id,
            mode: "live",
            legacyMode: "netgsm",
            normalizedTo: `+90${digitsOnly.slice(-10)}`,
            error: `NetGSM Voice hata kodu: ${rawText || "bilinmiyor"}`,
          };
        }
        parsedId = parts[1];
      }

      return {
        success: true,
        provider: this.id,
        mode: "live",
        legacyMode: "netgsm",
        callSid: parsedId || `NETGSM_${Date.now()}`,
        normalizedTo: `+90${digitsOnly.slice(-10)}`,
      };
    } catch (err) {
      return {
        success: false,
        provider: this.id,
        mode: "live",
        legacyMode: "netgsm",
        normalizedTo: `+90${digitsOnly.slice(-10)}`,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
