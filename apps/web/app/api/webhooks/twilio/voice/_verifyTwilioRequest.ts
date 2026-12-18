import {
  getTwilioVoiceConfig,
  isTwilioVoiceSimulationMode,
  validateTwilioSignature,
} from "@rondevu/lib/twilioVoice";
import type { NextRequest } from "next/server";

export async function parseTwilioFormParams(request: NextRequest): Promise<Record<string, string>> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/x-www-form-urlencoded")) {
    const raw = await request.text();
    const sp = new URLSearchParams(raw);
    const params: Record<string, string> = {};
    sp.forEach((v, k) => {
      params[k] = v;
    });
    return params;
  }

  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const params: Record<string, string> = {};
    for (const [k, v] of Object.entries(body)) {
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        params[k] = String(v);
      }
    }
    return params;
  }

  return {};
}

export function resolvePublicRequestUrl(request: NextRequest): string {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedProto && forwardedHost) {
    const url = new URL(request.url);
    return `${forwardedProto}://${forwardedHost}${url.pathname}${url.search}`;
  }
  return request.url;
}

export function resolveAppBaseUrl(request: NextRequest): string {
  if (process.env.NEXT_PUBLIC_WEBAPP_URL) {
    return process.env.NEXT_PUBLIC_WEBAPP_URL.replace(/\/$/, "");
  }
  const url = new URL(resolvePublicRequestUrl(request));
  return `${url.protocol}//${url.host}`;
}

export function verifyTwilioWebhookRequest(request: NextRequest, params: Record<string, string>): boolean {
  const config = getTwilioVoiceConfig();
  const signature = request.headers.get("x-twilio-signature");

  // In live mode, Twilio signature validation is strictly mandatory.
  if (!isTwilioVoiceSimulationMode(config)) {
    return validateTwilioSignature({
      url: resolvePublicRequestUrl(request),
      params,
      signature,
      authToken: config.authToken,
    });
  }

  // In simulation mode, validate if both authToken and signature are provided; otherwise allow simulated calls.
  if (config.authToken && signature) {
    return validateTwilioSignature({
      url: resolvePublicRequestUrl(request),
      params,
      signature,
      authToken: config.authToken,
    });
  }

  return true;
}
