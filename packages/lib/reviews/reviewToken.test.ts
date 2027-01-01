import { describe, expect, it } from "vitest";
import { buildBookingReviewUrl, createReviewToken, verifyReviewToken } from "./reviewToken";

describe("reviewToken", () => {
  const secret = "test-review-secret-32-chars-minimum";

  it("creates and verifies a signed token bound to bookingUid", () => {
    const now = new Date("2026-12-20T10:00:00.000Z");
    const token = createReviewToken("bk-uid-12345", { now, secret });

    const verified = verifyReviewToken(token, { now, secret });
    expect(verified).toMatchObject({
      valid: true,
      bookingUid: "bk-uid-12345",
    });
  });

  it("rejects tampered payloads, altered signatures, and wrong secrets", () => {
    const now = new Date("2026-12-20T10:00:00.000Z");
    const token = createReviewToken("bk-uid-12345", { now, secret });
    const [payload, sig] = token.split(".");

    // Tampered payload
    const forgedPayload = Buffer.from(
      JSON.stringify({ v: 1, u: "bk-uid-99999", x: Math.floor(now.getTime() / 1000) + 3600 }),
      "utf8"
    ).toString("base64url");
    expect(verifyReviewToken(`${forgedPayload}.${sig}`, { now, secret })).toEqual({
      valid: false,
      reason: "invalid",
    });

    // Tampered signature
    const badSig = `${sig.slice(0, -1)}${sig.endsWith("a") ? "b" : "a"}`;
    expect(verifyReviewToken(`${payload}.${badSig}`, { now, secret })).toEqual({
      valid: false,
      reason: "invalid",
    });

    // Wrong secret
    expect(verifyReviewToken(token, { now, secret: "different-secret" })).toEqual({
      valid: false,
      reason: "invalid",
    });

    // Malformed / raw bookingUid
    expect(verifyReviewToken("bk-uid-12345", { now, secret })).toEqual({
      valid: false,
      reason: "invalid",
    });
    expect(verifyReviewToken("", { now, secret })).toEqual({
      valid: false,
      reason: "invalid",
    });
  });

  it("rejects expired tokens", () => {
    const createdAt = new Date("2026-01-01T10:00:00.000Z");
    const expiresAt = new Date("2026-01-10T10:00:00.000Z");
    const token = createReviewToken("bk-uid-expired", { now: createdAt, expiresAt, secret });

    expect(
      verifyReviewToken(token, {
        now: new Date("2026-01-10T10:00:01.000Z"),
        secret,
      })
    ).toEqual({
      valid: false,
      reason: "expired",
    });
  });

  it("builds a /yorum/<token> URL that verifies back to the bookingUid", () => {
    const now = new Date("2026-12-20T10:00:00.000Z");
    const url = buildBookingReviewUrl("bk-uid-777", {
      baseUrl: "https://rondevu.org/",
      bookingEndTime: new Date("2026-12-25T15:00:00.000Z"),
      now,
      secret,
    });

    expect(url.startsWith("https://rondevu.org/yorum/")).toBe(true);
    const token = url.replace("https://rondevu.org/yorum/", "");
    const verified = verifyReviewToken(token, { now, secret });
    expect(verified).toMatchObject({
      valid: true,
      bookingUid: "bk-uid-777",
    });
  });
});
