import { getTwilioVoiceConfig, validateTwilioSignature } from "@rondevu/lib/twilioVoice";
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

function firstHeaderToken(value: string | null): string | null {
  if (!value) return null;
  const token = value.split(",")[0]?.trim();
  return token ? token : null;
}

export function resolvePublicRequestUrl(request: NextRequest): string {
  const forwardedProto = firstHeaderToken(request.headers.get("x-forwarded-proto"));
  const forwardedHost =
    firstHeaderToken(request.headers.get("x-forwarded-host")) ||
    firstHeaderToken(request.headers.get("host"));
  if (forwardedProto && forwardedHost) {
    const url = new URL(request.url);
    return `${forwardedProto}://${forwardedHost}${url.pathname}${url.search}`;
  }
  return request.url;
}

export function resolveAppBaseUrl(request: NextRequest): string {
  if (process.env.NEXT_PUBLIC_WEBAPP_URL) {
    return process.env.NEXT_PUBLIC_WEBAPP_URL.trim().replace(/\/$/, "");
  }
  const url = new URL(resolvePublicRequestUrl(request));
  return `${url.protocol}//${url.host}`;
}

function buildSearchCandidates(reqUrl: URL): string[] {
  const candidates = new Set<string>();
  const rawSearch = reqUrl.search;
  candidates.add(rawSearch);

  if (rawSearch.length > 1) {
    // NextRequest normalizes query strings via URLSearchParams (spaces become "+"),
    // while Twilio signs the exact URL from <Gather action="..."> where spaces are "%20".
    candidates.add(rawSearch.replace(/\+/g, "%20"));

    // Cover encodeURIComponent serialization for characters like ! ' ( ) * that
    // URLSearchParams encodes differently from encodeURIComponent.
    const encodedPairs: string[] = [];
    reqUrl.searchParams.forEach((value, key) => {
      encodedPairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
    });
    if (encodedPairs.length > 0) {
      candidates.add(`?${encodedPairs.join("&")}`);
    }
  }

  return Array.from(candidates);
}

export function buildCandidateWebhookUrls(request: NextRequest): string[] {
  const reqUrl = new URL(request.url);
  const origins = new Set<string>();

  const forwardedProto = firstHeaderToken(request.headers.get("x-forwarded-proto"));
  const forwardedHost =
    firstHeaderToken(request.headers.get("x-forwarded-host")) ||
    firstHeaderToken(request.headers.get("host"));
  if (forwardedProto && forwardedHost) {
    origins.add(`${forwardedProto}://${forwardedHost}`);
  }

  if (process.env.NEXT_PUBLIC_WEBAPP_URL) {
    origins.add(process.env.NEXT_PUBLIC_WEBAPP_URL.trim().replace(/\/$/, ""));
  }

  origins.add(reqUrl.origin);

  const searchCandidates = buildSearchCandidates(reqUrl);
  const urls = new Set<string>();

  for (const origin of Array.from(origins)) {
    for (const search of searchCandidates) {
      urls.add(`${origin}${reqUrl.pathname}${search}`);
    }
  }

  return Array.from(urls);
}

export function verifyTwilioWebhookRequest(request: NextRequest, params: Record<string, string>): boolean {
  const config = getTwilioVoiceConfig();
  const signature = request.headers.get("x-twilio-signature");

  const validateAgainstCandidates = (): boolean => {
    const candidateUrls = buildCandidateWebhookUrls(request);
    for (const url of candidateUrls) {
      if (
        validateTwilioSignature({
          url,
          params,
          signature,
          authToken: config.authToken,
        })
      ) {
        return true;
      }
    }

    if (process.env.NODE_ENV !== "test") {
      const reqUrl = new URL(request.url);
      console.warn("[twilio-voice] Invalid Twilio webhook signature", {
        pathname: reqUrl.pathname,
        hasSignature: Boolean(signature),
        candidateCount: candidateUrls.length,
      });
    }

    return false;
  };

  // Simulation exemption is strictly restricted to automated test runs.
  if (process.env.NODE_ENV === "test") {
    if (config.authToken && signature) {
      return validateAgainstCandidates();
    }
    return true;
  }

  // Fail-closed outside test: both authToken and Twilio signature header are mandatory.
  if (!config.authToken || !signature) {
    const reqUrl = new URL(request.url);
    console.warn("[twilio-voice] Rejected Twilio webhook request (fail-closed)", {
      pathname: reqUrl.pathname,
      hasAuthToken: Boolean(config.authToken),
      hasSignature: Boolean(signature),
    });
    return false;
  }

  return validateAgainstCandidates();
}
