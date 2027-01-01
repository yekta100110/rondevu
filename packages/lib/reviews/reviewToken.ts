import { createHmac, timingSafeEqual } from "node:crypto";
import { WEBAPP_URL } from "../constants";

const TOKEN_VERSION = 1;
const TOKEN_DOMAIN = "rondevu:booking-review:v1";
const DEFAULT_TTL_DAYS = 180;
const POST_END_TTL_DAYS = 90;
const SECONDS_PER_DAY = 86_400;

export type VerifyReviewTokenResult =
  | {
      valid: true;
      bookingUid: string;
      expiresAt: Date;
    }
  | {
      valid: false;
      reason: "invalid" | "expired";
    };

function resolveSigningSecret(explicitSecret?: string): string {
  if (explicitSecret) return explicitSecret;
  const envSecret =
    process.env.RONDEVU_REVIEW_TOKEN_SECRET ||
    process.env.RONDEVU_ENCRYPTION_KEY ||
    process.env.NEXTAUTH_SECRET;
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("Missing signing secret for verified review tokens");
  }
  return "rondevu-dev-review-token-secret";
}

function signPayload(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret).update(`${TOKEN_DOMAIN}:${encodedPayload}`).digest("base64url");
}

/**
 * Creates a cryptographically signed, URL-safe token bound to a specific booking UID.
 */
export function createReviewToken(
  bookingUid: string,
  options?: {
    expiresAt?: Date;
    now?: Date;
    secret?: string;
  }
): string {
  const uid = bookingUid.trim();
  if (!uid) {
    throw new Error("bookingUid is required to create a review token");
  }

  const now = options?.now ?? new Date();
  const exp = options?.expiresAt
    ? Math.floor(options.expiresAt.getTime() / 1000)
    : Math.floor(now.getTime() / 1000) + DEFAULT_TTL_DAYS * SECONDS_PER_DAY;

  const encodedPayload = Buffer.from(
    JSON.stringify({
      v: TOKEN_VERSION,
      u: uid,
      x: exp,
    }),
    "utf8"
  ).toString("base64url");

  const secret = resolveSigningSecret(options?.secret);
  const signature = signPayload(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies a signed review token using timing-safe HMAC comparison.
 */
export function verifyReviewToken(
  token: string | null | undefined,
  options?: {
    now?: Date;
    secret?: string;
  }
): VerifyReviewTokenResult {
  if (!token || typeof token !== "string") {
    return { valid: false, reason: "invalid" };
  }

  const trimmed = token.trim();
  const parts = trimmed.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, reason: "invalid" };
  }

  const [encodedPayload, receivedSignature] = parts;

  try {
    const secret = resolveSigningSecret(options?.secret);
    const expectedSignature = signPayload(encodedPayload, secret);

    const receivedBuf = Buffer.from(receivedSignature, "utf8");
    const expectedBuf = Buffer.from(expectedSignature, "utf8");
    if (receivedBuf.length !== expectedBuf.length || !timingSafeEqual(receivedBuf, expectedBuf)) {
      return { valid: false, reason: "invalid" };
    }

    const decoded = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as {
      v?: unknown;
      u?: unknown;
      x?: unknown;
    };

    if (
      decoded.v !== TOKEN_VERSION ||
      typeof decoded.u !== "string" ||
      decoded.u.trim().length === 0 ||
      typeof decoded.x !== "number" ||
      !Number.isFinite(decoded.x)
    ) {
      return { valid: false, reason: "invalid" };
    }

    const nowSec = Math.floor((options?.now ?? new Date()).getTime() / 1000);
    if (nowSec > decoded.x) {
      return { valid: false, reason: "expired" };
    }

    return {
      valid: true,
      bookingUid: decoded.u.trim(),
      expiresAt: new Date(decoded.x * 1000),
    };
  } catch {
    return { valid: false, reason: "invalid" };
  }
}

/**
 * Builds the verified public review URL (`/yorum/<token>`) for a specific booking.
 */
export function buildBookingReviewUrl(
  bookingUid: string,
  options?: {
    baseUrl?: string;
    bookingEndTime?: Date | string | null;
    expiresAt?: Date;
    now?: Date;
    secret?: string;
  }
): string {
  const now = options?.now ?? new Date();
  let expiresAt = options?.expiresAt;
  if (!expiresAt && options?.bookingEndTime) {
    const endMs = new Date(options.bookingEndTime).getTime();
    if (Number.isFinite(endMs)) {
      const anchorMs = Math.max(endMs, now.getTime());
      expiresAt = new Date(anchorMs + POST_END_TTL_DAYS * SECONDS_PER_DAY * 1000);
    }
  }

  const token = createReviewToken(bookingUid, {
    expiresAt,
    now,
    secret: options?.secret,
  });

  const cleanBase = (options?.baseUrl || WEBAPP_URL).replace(/\/+$/, "");
  return `${cleanBase}/yorum/${token}`;
}
