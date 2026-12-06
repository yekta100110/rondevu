import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { HttpError } from "@rondevu/lib/http-error";
import { TRPCError } from "@trpc/server";
import type { NextApiRequest } from "next";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { verifyCodeUnAuthenticatedHandler } from "./verifyCodeUnAuthenticated.handler";

const mockCheckRateLimit = vi.fn();
const mockVerifyCodeUnAuthenticated = vi.fn();

vi.mock("@rondevu/lib/checkRateLimitAndThrowError", () => ({
  checkRateLimitAndThrowError: (...args: unknown[]) => mockCheckRateLimit(...args),
}));

vi.mock("@rondevu/features/auth/lib/verifyCodeUnAuthenticated", () => ({
  verifyCodeUnAuthenticated: (...args: unknown[]) => mockVerifyCodeUnAuthenticated(...args),
}));

vi.mock("@rondevu/lib/getIP", () => ({
  default: () => "203.0.113.42",
}));

vi.mock("@rondevu/lib/server/PiiHasher", () => ({
  piiHasher: {
    hash: (val: string) => `hashed:${val}`,
  },
}));

describe("verifyCodeUnAuthenticatedHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCheckRateLimit.mockResolvedValue({ success: true });
    mockVerifyCodeUnAuthenticated.mockResolvedValue(true);
  });

  it("applies IP-based rate limiting when req is present and preserves 429 as TOO_MANY_REQUESTS", async () => {
    mockCheckRateLimit.mockRejectedValueOnce(
      new HttpError({ statusCode: 429, message: "Rate limit exceeded" })
    );

    const fakeReq = { headers: {} } as unknown as NextApiRequest;

    await expect(
      verifyCodeUnAuthenticatedHandler({
        input: { email: "905521191987@sms.rondevu.org", code: "123456" },
        req: fakeReq,
      })
    ).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "otp_rate_limited",
    });

    expect(mockCheckRateLimit).toHaveBeenCalledWith({
      rateLimitingType: "core",
      identifier: "verifyCodeUnAuthenticated:hashed:203.0.113.42",
    });
    expect(mockVerifyCodeUnAuthenticated).not.toHaveBeenCalled();
  });

  it("propagates otp_expired, otp_locked, and otp_cooldown error codes without overwriting with invalid_code", async () => {
    mockVerifyCodeUnAuthenticated.mockRejectedValueOnce(
      new ErrorWithCode(ErrorCode.InvalidVerificationCode, "otp_expired")
    );
    await expect(
      verifyCodeUnAuthenticatedHandler({
        input: { email: "905521191987@sms.rondevu.org", code: "123456" },
      })
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "otp_expired",
    });

    mockVerifyCodeUnAuthenticated.mockRejectedValueOnce(
      new ErrorWithCode(ErrorCode.InvalidVerificationCode, "otp_locked")
    );
    await expect(
      verifyCodeUnAuthenticatedHandler({
        input: { email: "905521191987@sms.rondevu.org", code: "123456" },
      })
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "otp_locked",
    });

    mockVerifyCodeUnAuthenticated.mockRejectedValueOnce(
      new ErrorWithCode(ErrorCode.BadRequest, "otp_cooldown:42")
    );
    await expect(
      verifyCodeUnAuthenticatedHandler({
        input: { email: "905521191987@sms.rondevu.org", code: "123456" },
      })
    ).rejects.toMatchObject({
      code: "TOO_MANY_REQUESTS",
      message: "otp_cooldown:42",
    });
  });

  it("falls back to BAD_REQUEST invalid_code on unexpected internal errors", async () => {
    mockVerifyCodeUnAuthenticated.mockRejectedValueOnce(new Error("unexpected db failure"));

    await expect(
      verifyCodeUnAuthenticatedHandler({
        input: { email: "905521191987@sms.rondevu.org", code: "123456" },
      })
    ).rejects.toBeInstanceOf(TRPCError);
  });
});
