import crypto from "node:crypto";
import process from "node:process";
import { normalizePhoneNumber } from "./normalizePhoneNumber";

export interface TwilioVoiceConfig {
  accountSid: string | undefined;
  authToken: string | undefined;
  fromNumber: string | undefined;
}

export interface PlaceVoiceCallInput {
  to: string;
  twimlUrl: string;
  statusCallbackUrl: string;
}

export interface PlaceVoiceCallResult {
  success: boolean;
  mode: "twilio" | "simulation";
  callSid?: string;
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

export function getTwilioVoiceConfig(): TwilioVoiceConfig {
  return {
    accountSid: process.env.TWILIO_ACCOUNT_SID || process.env.TWILIO_SID,
    authToken: process.env.TWILIO_AUTH_TOKEN || process.env.TWILIO_TOKEN,
    fromNumber: process.env.TWILIO_VOICE_FROM_NUMBER || process.env.TWILIO_PHONE_NUMBER,
  };
}

export function isTwilioVoiceConfigured(config: TwilioVoiceConfig = getTwilioVoiceConfig()): boolean {
  return Boolean(config.accountSid && config.authToken && config.fromNumber);
}

export function isTwilioVoiceSimulationMode(config: TwilioVoiceConfig = getTwilioVoiceConfig()): boolean {
  if (process.env.NODE_ENV === "test") return true;
  if (process.env.TWILIO_VOICE_SIMULATION === "true") return true;
  return !isTwilioVoiceConfigured(config);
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
      mode: isTwilioVoiceSimulationMode() ? "simulation" : "twilio",
      error: "Geçersiz telefon numarası.",
    };
  }

  const config = getTwilioVoiceConfig();
  if (isTwilioVoiceSimulationMode(config)) {
    const callSid = `SIM_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    console.info(
      `[rOndevu Sesli Teyit Simülasyonu] Alıcı: ${normalizedTo} | CallSid: ${callSid} | TwiML: ${input.twimlUrl}`
    );
    return {
      success: true,
      mode: "simulation",
      callSid,
    };
  }

  const accountSid = config.accountSid as string;
  const authToken = config.authToken as string;
  const fromNumber = config.fromNumber as string;
  const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString("base64");

  const params = new URLSearchParams();
  params.append("To", normalizedTo);
  params.append("From", fromNumber);
  params.append("Url", input.twimlUrl);
  params.append("Method", "POST");
  params.append("StatusCallback", input.statusCallbackUrl);
  params.append("StatusCallbackMethod", "POST");
  params.append("StatusCallbackEvent", "completed");
  params.append("StatusCallbackEvent", "busy");
  params.append("StatusCallbackEvent", "no-answer");
  params.append("StatusCallbackEvent", "failed");

  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: params.toString(),
    });

    const data = (await res.json()) as { sid?: string; message?: string };
    if (!res.ok) {
      return {
        success: false,
        mode: "twilio",
        error: data.message || `Twilio Voice HTTP Error ${res.status}`,
      };
    }

    return {
      success: true,
      mode: "twilio",
      callSid: data.sid,
    };
  } catch (err) {
    return {
      success: false,
      mode: "twilio",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
