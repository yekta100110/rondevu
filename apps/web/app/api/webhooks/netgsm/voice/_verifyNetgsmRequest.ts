import { validateNetgsmWebhookAuth } from "@rondevu/lib/voice";
import type { NextRequest } from "next/server";

export interface ParsedNetgsmWebhook {
  rawBody: string;
  params: Record<string, string>;
}

export async function parseNetgsmWebhookPayload(request: NextRequest): Promise<ParsedNetgsmWebhook> {
  const rawBody = await request.text();
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  const params: Record<string, string> = {};

  if (!rawBody.trim()) {
    return { rawBody, params };
  }

  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(rawBody) as Record<string, unknown>;
      if (parsed && typeof parsed === "object") {
        for (const [key, value] of Object.entries(parsed)) {
          if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
            params[key] = String(value);
          }
        }
      }
    } catch {
      // Leave params empty; auth check still runs against rawBody
    }
    return { rawBody, params };
  }

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const sp = new URLSearchParams(rawBody);
    sp.forEach((value, key) => {
      params[key] = value;
    });
    return { rawBody, params };
  }

  // Fallback: attempt JSON parse, then URLSearchParams
  try {
    const parsed = JSON.parse(rawBody) as Record<string, unknown>;
    if (parsed && typeof parsed === "object") {
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
          params[key] = String(value);
        }
      }
      return { rawBody, params };
    }
  } catch {
    const sp = new URLSearchParams(rawBody);
    sp.forEach((value, key) => {
      params[key] = value;
    });
  }

  return { rawBody, params };
}

/**
 * Fail-closed NetGSM webhook verification:
 * Rejects with false (403) when NETGSM_VOICE_WEBHOOK_SECRET is unset or when
 * signature/token header is missing or invalid.
 */
export function verifyNetgsmWebhookRequest(request: NextRequest, rawBody: string): boolean {
  const valid = validateNetgsmWebhookAuth({
    rawBody,
    signatureHeader: request.headers.get("x-netgsm-signature"),
    tokenHeader: request.headers.get("x-netgsm-webhook-token"),
    authorizationHeader: request.headers.get("authorization"),
  });

  if (!valid && process.env.NODE_ENV !== "test") {
    const reqUrl = new URL(request.url);
    console.warn("[netgsm-voice] Rejected unauthenticated NetGSM webhook request", {
      pathname: reqUrl.pathname,
      hasSignature: Boolean(request.headers.get("x-netgsm-signature")),
      hasToken: Boolean(
        request.headers.get("x-netgsm-webhook-token") || request.headers.get("authorization")
      ),
    });
  }

  return valid;
}

export function resolveNetgsmAppBaseUrl(request: NextRequest): string {
  if (process.env.NEXT_PUBLIC_WEBAPP_URL) {
    return process.env.NEXT_PUBLIC_WEBAPP_URL.trim().replace(/\/$/, "");
  }
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost =
    request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
    request.headers.get("host")?.split(",")[0]?.trim();
  if (forwardedProto && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}
