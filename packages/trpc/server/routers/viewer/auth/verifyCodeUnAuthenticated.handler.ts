import { verifyCodeUnAuthenticated } from "@rondevu/features/auth/lib/verifyCodeUnAuthenticated";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import { ErrorWithCode } from "@rondevu/lib/errors";
import getIP from "@rondevu/lib/getIP";
import { HttpError } from "@rondevu/lib/http-error";
import { piiHasher } from "@rondevu/lib/server/PiiHasher";
import type { ZVerifyCodeInputSchema } from "@rondevu/prisma/zod-utils";
import { TRPCError } from "@trpc/server";
import type { NextApiRequest } from "next";
import type { TRPCContext } from "../../../createContext";

type VerifyTokenOptions = {
  input: ZVerifyCodeInputSchema;
  req?: TRPCContext["req"];
};

const PROPAGATED_OTP_ERRORS = new Set([
  "invalid_code",
  "invalid_phone",
  "otp_expired",
  "otp_locked",
  "otp_rate_limited",
]);

function isPropagatedOtpMessage(message: string): boolean {
  return PROPAGATED_OTP_ERRORS.has(message) || /^otp_cooldown:\d+$/.test(message);
}

export const verifyCodeUnAuthenticatedHandler = async ({ input, req }: VerifyTokenOptions) => {
  const { email, code } = input;
  try {
    if (req) {
      const ipIdentifier = piiHasher.hash(getIP(req as NextApiRequest));
      await checkRateLimitAndThrowError({
        rateLimitingType: "core",
        identifier: `verifyCodeUnAuthenticated:${ipIdentifier}`,
      });
    }

    return await verifyCodeUnAuthenticated(email, code);
  } catch (error) {
    if (error instanceof TRPCError) {
      throw error;
    }
    if (error instanceof HttpError && error.statusCode === 429) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "otp_rate_limited" });
    }
    if (error instanceof ErrorWithCode && isPropagatedOtpMessage(error.message)) {
      const isRateLimit = error.message === "otp_rate_limited" || error.message.startsWith("otp_cooldown:");
      throw new TRPCError({
        code: isRateLimit ? "TOO_MANY_REQUESTS" : "BAD_REQUEST",
        message: error.message,
      });
    }
    throw new TRPCError({ code: "BAD_REQUEST", message: "invalid_code" });
  }
};
