import crypto from "node:crypto";
import process from "node:process";
import { normalizePhoneNumber } from "./normalizePhoneNumber";

export interface TwilioVoiceConfig {
  accountSid: string | undefined;
  authToken: string | undefined;
  fromNumber: string | undefined;
}

export interface TwilioVoiceConfigSummary {
  configured: boolean;
  mode: "twilio" | "simulation";
  forcedSimulation: boolean;
  hasAccountSid: boolean;
  accountSidSource: "TWILIO_SID" | "TWILIO_ACCOUNT_SID" | null;
  hasAuthToken: boolean;
  authTokenSource: "TWILIO_TOKEN" | "TWILIO_AUTH_TOKEN" | null;
  fromNumberMasked: string | null;
  fromNumberSource: "TWILIO_VOICE_FROM_NUMBER" | "TWILIO_PHONE_NUMBER" | null;
  voiceFromNumberMasked: string | null;
  smsFromNumberMasked: string | null;
  hasMessagingSid: boolean;
  hasVerifySid: boolean;
  webhookBaseUrl: string;
}

export interface TwilioVoiceAccountVerification {
  ok: boolean;
  accountStatus?: string;
  accountType?: string;
  friendlyName?: string;
  fromNumberMasked?: string | null;
  fromNumberMatch?: "incoming_voice" | "incoming_no_voice" | "outgoing_caller_id" | "not_found";
  incomingVoiceCount?: number;
  verifiedCallerIdCount?: number;
  error?: string;
}

export interface PlaceVoiceCallInput {
  to: string;
  twimlUrl?: string;
  twiml?: string;
  statusCallbackUrl?: string;
  forceSimulation?: boolean;
}

export interface PlaceVoiceCallResult {
  success: boolean;
  mode: "twilio" | "simulation";
  callSid?: string;
  normalizedTo?: string;
  error?: string;
}

export interface BuildConfirmationTwimlInput {
  businessName: string;
  customerName?: string | null;
  timeLabel: string;
  gatherActionUrl: string;
}

export interface BuildGatherResponseTwimlInput {
  digit: string | null | undefined;
  businessName?: string;
  retryActionUrl?: string;
}

function readEnv(key: string): string | undefined {
  const value = process.env[key]?.trim();
  return value ? value : undefined;
}

function maskPhone(phone: string | undefined): string | null {
  if (!phone) return null;
  if (phone.length <= 4) return "****";
  return `${phone.slice(0, 3)}${"*".repeat(Math.max(0, phone.length - 7))}${phone.slice(-4)}`;
}

export function getTwilioVoiceConfig(): TwilioVoiceConfig {
  return {
    accountSid: readEnv("TWILIO_SID") || readEnv("TWILIO_ACCOUNT_SID"),
    authToken: readEnv("TWILIO_TOKEN") || readEnv("TWILIO_AUTH_TOKEN"),
    fromNumber: readEnv("TWILIO_VOICE_FROM_NUMBER") || readEnv("TWILIO_PHONE_NUMBER"),
  };
}

export function isTwilioVoiceConfigured(config: TwilioVoiceConfig = getTwilioVoiceConfig()): boolean {
  return Boolean(config.accountSid && config.authToken && config.fromNumber);
}

export function isTwilioVoiceSimulationMode(config: TwilioVoiceConfig = getTwilioVoiceConfig()): boolean {
  if (process.env.NODE_ENV === "test") return true;
  if (process.env.NODE_ENV === "production") return false;
  if (readEnv("TWILIO_VOICE_SIMULATION") === "true") return true;
  return !isTwilioVoiceConfigured(config);
}

export function getTwilioVoiceConfigSummary(): TwilioVoiceConfigSummary {
  const config = getTwilioVoiceConfig();
  const twilioSid = readEnv("TWILIO_SID");
  const twilioAccountSid = readEnv("TWILIO_ACCOUNT_SID");
  const twilioToken = readEnv("TWILIO_TOKEN");
  const twilioAuthToken = readEnv("TWILIO_AUTH_TOKEN");
  const voiceFrom = readEnv("TWILIO_VOICE_FROM_NUMBER");
  const smsFrom = readEnv("TWILIO_PHONE_NUMBER");
  const forcedSimulation = readEnv("TWILIO_VOICE_SIMULATION") === "true";
  const configured = isTwilioVoiceConfigured(config);
  const simulation = isTwilioVoiceSimulationMode(config);

  return {
    configured,
    mode: simulation ? "simulation" : "twilio",
    forcedSimulation,
    hasAccountSid: Boolean(config.accountSid),
    accountSidSource: twilioSid ? "TWILIO_SID" : twilioAccountSid ? "TWILIO_ACCOUNT_SID" : null,
    hasAuthToken: Boolean(config.authToken),
    authTokenSource: twilioToken ? "TWILIO_TOKEN" : twilioAuthToken ? "TWILIO_AUTH_TOKEN" : null,
    fromNumberMasked: maskPhone(config.fromNumber),
    fromNumberSource: voiceFrom ? "TWILIO_VOICE_FROM_NUMBER" : smsFrom ? "TWILIO_PHONE_NUMBER" : null,
    voiceFromNumberMasked: maskPhone(voiceFrom),
    smsFromNumberMasked: maskPhone(smsFrom),
    hasMessagingSid: Boolean(readEnv("TWILIO_MESSAGING_SID")),
    hasVerifySid: Boolean(readEnv("TWILIO_VERIFY_SID")),
    webhookBaseUrl: (readEnv("NEXT_PUBLIC_WEBAPP_URL") || "https://rondevu.org").replace(/\/$/, ""),
  };
}

export async function verifyTwilioVoiceAccount(
  config: TwilioVoiceConfig = getTwilioVoiceConfig(),
  fetchImpl: typeof fetch = fetch
): Promise<TwilioVoiceAccountVerification> {
  if (!config.accountSid || !config.authToken) {
    return {
      ok: false,
      error: "TWILIO_SID/TWILIO_ACCOUNT_SID veya TWILIO_TOKEN/TWILIO_AUTH_TOKEN eksik.",
    };
  }

  const basicAuth = Buffer.from(`${config.accountSid}:${config.authToken}`).toString("base64");
  const headers = { Authorization: `Basic ${basicAuth}` };
  const baseUrl = `https://api.twilio.com/2010-04-01/Accounts/${config.accountSid}`;

  try {
    const [accRes, incomingRes, callerIdRes] = await Promise.all([
      fetchImpl(`${baseUrl}.json`, { method: "GET", headers, signal: AbortSignal.timeout(15_000) }),
      fetchImpl(`${baseUrl}/IncomingPhoneNumbers.json`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(15_000),
      }),
      fetchImpl(`${baseUrl}/OutgoingCallerIds.json`, {
        method: "GET",
        headers,
        signal: AbortSignal.timeout(15_000),
      }),
    ]);

    const accData = (await accRes.json().catch(() => ({}))) as {
      status?: string;
      type?: string;
      friendly_name?: string;
      message?: string;
    };

    if (!accRes.ok) {
      return {
        ok: false,
        error: accData.message || `Twilio doğrulama hatası (HTTP ${accRes.status})`,
      };
    }

    const incomingData = incomingRes.ok
      ? ((await incomingRes.json().catch(() => ({}))) as {
          incoming_phone_numbers?: Array<{
            phone_number?: string;
            capabilities?: { voice?: boolean };
          }>;
        })
      : {};

    const callerIdData = callerIdRes.ok
      ? ((await callerIdRes.json().catch(() => ({}))) as {
          outgoing_caller_ids?: Array<{ phone_number?: string }>;
        })
      : {};

    const incomingNumbers = incomingData.incoming_phone_numbers ?? [];
    const callerIds = callerIdData.outgoing_caller_ids ?? [];
    const normalizedFrom = config.fromNumber ? normalizePhoneNumber(config.fromNumber, "twilio") : undefined;

    let fromNumberMatch: TwilioVoiceAccountVerification["fromNumberMatch"] = "not_found";
    if (normalizedFrom) {
      const matchedIncoming = incomingNumbers.find(
        (n) => n.phone_number && normalizePhoneNumber(n.phone_number, "twilio") === normalizedFrom
      );
      if (matchedIncoming) {
        fromNumberMatch = matchedIncoming.capabilities?.voice ? "incoming_voice" : "incoming_no_voice";
      } else {
        const matchedCallerId = callerIds.find(
          (c) => c.phone_number && normalizePhoneNumber(c.phone_number, "twilio") === normalizedFrom
        );
        if (matchedCallerId) {
          fromNumberMatch = "outgoing_caller_id";
        }
      }
    }

    return {
      ok: true,
      accountStatus: accData.status,
      accountType: accData.type,
      friendlyName: accData.friendly_name,
      fromNumberMasked: maskPhone(config.fromNumber),
      fromNumberMatch,
      incomingVoiceCount: incomingNumbers.filter((n) => n.capabilities?.voice).length,
      verifiedCallerIdCount: callerIds.length,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Computes Twilio's X-Twilio-Signature (HMAC-SHA1 base64 of URL + sorted param key/value pairs).
 */
export function computeTwilioSignature(
  url: string,
  params: Record<string, string>,
  authToken: string
): string {
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + (params[key] ?? "");
  }
  return crypto.createHmac("sha1", authToken).update(data, "utf8").digest("base64");
}

export function validateTwilioSignature({
  url,
  params,
  signature,
  authToken,
}: {
  url: string;
  params: Record<string, string>;
  signature: string | null | undefined;
  authToken: string | undefined;
}): boolean {
  if (!signature || !authToken) return false;
  const expected = computeTwilioSignature(url, params, authToken);
  const expectedBuf = Buffer.from(expected, "utf8");
  const actualBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function buildVoiceConfirmationTwiml({
  businessName,
  customerName,
  timeLabel,
  gatherActionUrl,
}: BuildConfirmationTwimlInput): string {
  const greeting = customerName ? `Merhaba ${customerName}. ` : "Merhaba. ";
  const prompt = `${greeting}${businessName} işletmesindeki ${timeLabel} randevunuzu teyit etmek için arıyoruz. Onaylıyorsanız 1'e, iptal etmek için 2'ye basın.`;
  const noInput =
    "Herhangi bir tuşa basılmadı. Randevu durumunuz için işletme ile iletişime geçebilirsiniz. İyi günler.";

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    `  <Gather numDigits="1" action="${escapeXml(gatherActionUrl)}" method="POST" timeout="8">`,
    `    <Say language="tr-TR">${escapeXml(prompt)}</Say>`,
    "  </Gather>",
    `  <Say language="tr-TR">${escapeXml(noInput)}</Say>`,
    "</Response>",
  ].join("\n");
}

export function buildGatherResponseTwiml({
  digit,
  businessName,
  retryActionUrl,
}: BuildGatherResponseTwimlInput): string {
  const cleanDigit = digit?.trim();

  if (cleanDigit === "1") {
    const msg = businessName
      ? `Teşekkür ederiz. ${businessName} randevunuz onaylandı. Görüşmek üzere.`
      : "Teşekkür ederiz. Randevunuz onaylandı. Görüşmek üzere.";
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<Response>",
      `  <Say language="tr-TR">${escapeXml(msg)}</Say>`,
      "  <Hangup/>",
      "</Response>",
    ].join("\n");
  }

  if (cleanDigit === "2") {
    const msg = businessName
      ? `${businessName} randevunuz iptal edildi. Yeni randevu oluşturmak için tekrar ulaşabilirsiniz. İyi günler.`
      : "Randevunuz iptal edildi. İyi günler.";
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<Response>",
      `  <Say language="tr-TR">${escapeXml(msg)}</Say>`,
      "  <Hangup/>",
      "</Response>",
    ].join("\n");
  }

  if (retryActionUrl) {
    const retryMsg = "Geçersiz bir tuşa bastınız. Onaylıyorsanız 1'e, iptal etmek için 2'ye basın.";
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<Response>",
      `  <Gather numDigits="1" action="${escapeXml(retryActionUrl)}" method="POST" timeout="8">`,
      `    <Say language="tr-TR">${escapeXml(retryMsg)}</Say>`,
      "  </Gather>",
      '  <Say language="tr-TR">Yanıt alınamadı. İyi günler.</Say>',
      "  <Hangup/>",
      "</Response>",
    ].join("\n");
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    '  <Say language="tr-TR">Geçersiz seçim yapıldı. İyi günler.</Say>',
    "  <Hangup/>",
    "</Response>",
  ].join("\n");
}

export async function placeTwilioVoiceCall(input: PlaceVoiceCallInput): Promise<PlaceVoiceCallResult> {
  const normalizedTo = normalizePhoneNumber(input.to, "twilio");
  if (!normalizedTo || normalizedTo.length < 8) {
    return {
      success: false,
      mode: input.forceSimulation || isTwilioVoiceSimulationMode() ? "simulation" : "twilio",
      error: "Geçersiz telefon numarası.",
    };
  }

  const config = getTwilioVoiceConfig();
  if (input.forceSimulation || isTwilioVoiceSimulationMode(config)) {
    const callSid = `SIM_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    console.info(
      `[rOndevu Sesli Teyit Simülasyonu] Alıcı: ${normalizedTo} | CallSid: ${callSid} | TwiML: ${input.twimlUrl ?? "inline"}`
    );
    return {
      success: true,
      mode: "simulation",
      callSid,
      normalizedTo,
    };
  }

  if (!input.twiml && !input.twimlUrl) {
    return {
      success: false,
      mode: "twilio",
      normalizedTo,
      error: "TwiML içeriği veya TwiML URL belirtilmelidir.",
    };
  }

  if (!isTwilioVoiceConfigured(config)) {
    const error = "Twilio Voice credentials are not configured.";
    console.error(`[twilio-voice] ${error}`);
    return {
      success: false,
      mode: "twilio",
      normalizedTo,
      error,
    };
  }

  const accountSid = config.accountSid as string;
  const authToken = config.authToken as string;
  const fromNumber = config.fromNumber as string;
  const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const params = new URLSearchParams();
  params.append("To", normalizedTo);
  params.append("From", fromNumber);
  if (input.twiml) {
    params.append("Twiml", input.twiml);
  } else if (input.twimlUrl) {
    params.append("Url", input.twimlUrl);
    params.append("Method", "POST");
  }
  if (input.statusCallbackUrl) {
    params.append("StatusCallback", input.statusCallbackUrl);
    params.append("StatusCallbackMethod", "POST");
    params.append("StatusCallbackEvent", "completed");
    params.append("StatusCallbackEvent", "busy");
    params.append("StatusCallbackEvent", "no-answer");
    params.append("StatusCallbackEvent", "failed");
  }

  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
      signal: AbortSignal.timeout(15_000),
    });

    const data = (await res.json()) as { sid?: string; message?: string };
    if (!res.ok) {
      const error = data.message || `Twilio Voice HTTP Error ${res.status}`;
      console.error("[twilio-voice] Outbound call failed", { status: res.status, error });
      return {
        success: false,
        mode: "twilio",
        normalizedTo,
        error,
      };
    }

    return {
      success: true,
      mode: "twilio",
      callSid: data.sid,
      normalizedTo,
    };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error("[twilio-voice] Outbound call request threw", { error });
    return {
      success: false,
      mode: "twilio",
      normalizedTo,
      error,
    };
  }
}
