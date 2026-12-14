import crypto from "node:crypto";
import process from "node:process";

function safeCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface CronAuthRequestLike {
  headers: {
    get: (name: string) => string | null;
  };
  nextUrl?: {
    searchParams: {
      get: (name: string) => string | null;
    };
  };
  url?: string;
}

/**
 * Validates incoming cron requests with timing-safe comparison.
 * Requires either CRON_SECRET or CRON_API_KEY to be set in environment variables.
 * If neither is configured, all requests are strictly rejected.
 */
export function validateCronAuth(request: CronAuthRequestLike): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const cronApiKey = process.env.CRON_API_KEY?.trim();

  // If neither secret is configured in the environment, reject all requests.
  if (!cronSecret && !cronApiKey) {
    return false;
  }

  const authHeader = request.headers.get("authorization") || "";

  // 1. Validate Bearer token against CRON_SECRET
  if (cronSecret && safeCompare(authHeader, `Bearer ${cronSecret}`)) {
    return true;
  }

  // 2. Validate Authorization header against CRON_API_KEY (query params are rejected to avoid leaking secrets in logs)
  if (cronApiKey && safeCompare(authHeader, cronApiKey)) {
    return true;
  }

  return false;
}
