import process from "node:process";
import {
  getTwilioVoiceConfig,
  getTwilioVoiceConfigSummary,
  isTwilioVoiceConfigured,
  isTwilioVoiceSimulationMode,
  placeTwilioVoiceCall,
  verifyTwilioVoiceAccount,
} from "../twilioVoice";
import type {
  AdminVoiceConfigSummary,
  VoiceConfigCheckItem,
  VoiceOutboundCallInput,
  VoiceOutboundCallResult,
  VoiceProvider,
  VoiceProviderVerification,
  VoiceWebhookUrls,
} from "./types";

function readEnv(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
}

export class TwilioVoiceProvider implements VoiceProvider {
  readonly id = "twilio" as const;
  readonly label = "Twilio";
  readonly supportsRawTwiml = true;

  isConfigured(): boolean {
    return isTwilioVoiceConfigured(getTwilioVoiceConfig());
  }

  isSimulationMode(): boolean {
    if (readEnv("VOICE_SIMULATION") === "true") return true;
    return isTwilioVoiceSimulationMode(getTwilioVoiceConfig());
  }

  getConfigSummary(): AdminVoiceConfigSummary {
    const legacy = getTwilioVoiceConfigSummary();
    const forcedSimulation = legacy.forcedSimulation || readEnv("VOICE_SIMULATION") === "true";
    const simulation = forcedSimulation || this.isSimulationMode();

    const checks: VoiceConfigCheckItem[] = [
      {
        key: "accountSid",
        label: "Hesap kimliği",
        ok: legacy.hasAccountSid,
        value: legacy.hasAccountSid ? "Tanımlı" : null,
        envHint: legacy.accountSidSource ?? "TWILIO_SID / TWILIO_ACCOUNT_SID",
      },
      {
        key: "authToken",
        label: "Yetki anahtarı",
        ok: legacy.hasAuthToken,
        value: legacy.hasAuthToken ? "Tanımlı" : null,
        envHint: legacy.authTokenSource ?? "TWILIO_TOKEN / TWILIO_AUTH_TOKEN",
      },
      {
        key: "fromNumber",
        label: "Arayan numara",
        ok: Boolean(legacy.fromNumberMasked),
        value: legacy.fromNumberMasked,
        envHint: legacy.fromNumberSource ?? "TWILIO_VOICE_FROM_NUMBER / TWILIO_PHONE_NUMBER",
      },
      {
        key: "webhookUrl",
        label: "Webhook adresi",
        ok: Boolean(legacy.webhookBaseUrl),
        value: `${legacy.webhookBaseUrl}/api/webhooks/twilio/voice/gather`,
        envHint: "NEXT_PUBLIC_WEBAPP_URL",
      },
    ];

    const missingCount = checks.filter((item) => !item.ok).length;

    return {
      provider: this.id,
      providerLabel: this.label,
      mode: simulation ? "simulation" : "live",
      configured: legacy.configured,
      forcedSimulation,
      fromNumberMasked: legacy.fromNumberMasked,
      webhookBaseUrl: legacy.webhookBaseUrl,
      missingCount,
      checks,
      supportsRawTwiml: this.supportsRawTwiml,
    };
  }

  async verifyAccount(fetchImpl: typeof fetch = fetch): Promise<VoiceProviderVerification> {
    const res = await verifyTwilioVoiceAccount(getTwilioVoiceConfig(), fetchImpl);
    return {
      ...res,
      provider: this.id,
    };
  }

  buildWebhookUrls({ callId, appBaseUrl }: { callId: number; appBaseUrl: string }): VoiceWebhookUrls {
    const cleanBase = appBaseUrl.replace(/\/$/, "");
    return {
      outboundUrl: `${cleanBase}/api/webhooks/twilio/voice/outbound?callId=${callId}`,
      gatherUrl: `${cleanBase}/api/webhooks/twilio/voice/gather?callId=${callId}`,
      statusUrl: `${cleanBase}/api/webhooks/twilio/voice/status?callId=${callId}`,
    };
  }

  buildTestGatherUrl(baseUrl: string, businessName: string): string {
    return `${baseUrl.replace(/\/$/, "")}/api/webhooks/twilio/voice/gather?test=1&businessName=${encodeURIComponent(
      businessName
    )}`;
  }

  async placeCall(input: VoiceOutboundCallInput): Promise<VoiceOutboundCallResult> {
    const res = await placeTwilioVoiceCall({
      to: input.to,
      twimlUrl: input.twimlUrl,
      twiml: input.twiml,
      statusCallbackUrl: input.statusCallbackUrl,
      forceSimulation: input.forceSimulation || readEnv("VOICE_SIMULATION") === "true",
    });

    const isSim = res.mode === "simulation";
    return {
      success: res.success,
      provider: this.id,
      mode: isSim ? "simulation" : "live",
      legacyMode: isSim ? "simulation" : "twilio",
      callSid: res.callSid,
      normalizedTo: res.normalizedTo,
      error: res.error,
    };
  }
}
