import { sendEmailVerificationByCode } from "@rondevu/features/auth/lib/verifyEmail";
import { getEventTypeService } from "@rondevu/features/eventtypes/di/EventTypeService.container";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import { ErrorWithCode } from "@rondevu/lib/errors";
import getIP from "@rondevu/lib/getIP";
import { HttpError } from "@rondevu/lib/http-error";
import { hashEmail, piiHasher } from "@rondevu/lib/server/PiiHasher";
import { TRPCError } from "@trpc/server";
import type { NextApiRequest } from "next";
import type { TRPCContext } from "../../../createContext";
import type { TSendVerifyEmailCodeSchema } from "./sendVerifyEmailCode.schema";

type SendVerifyEmailCode = {
  input: TSendVerifyEmailCodeSchema;
  req: TRPCContext["req"] | undefined;
};

export const sendVerifyEmailCodeHandler = async ({ input, req }: SendVerifyEmailCode) => {
  const identifier = req ? piiHasher.hash(getIP(req as NextApiRequest)) : hashEmail(input.email);
  return sendVerifyEmailCode({ input, identifier });
};

export const sendVerifyEmailCode = async ({
  input,
  identifier,
}: {
  input: TSendVerifyEmailCodeSchema;
  identifier: string;
}) => {
  try {
    await checkRateLimitAndThrowError({
      rateLimitingType: "core",
      identifier: `sendVerifyEmailCode:${identifier}`,
    });

    let hideBranding = false;
    if (input.eventTypeId) {
      const eventTypeService = getEventTypeService();
      hideBranding = await eventTypeService.shouldHideBrandingForEventType(input.eventTypeId);
    }

    return await sendEmailVerificationByCode({
      email: input.email,
      username: input.username,
      language: input.language,
      isVerifyingEmail: input.isVerifyingEmail,
      hideBranding,
      ipAddress: identifier,
    });
  } catch (error) {
    if (error instanceof TRPCError) {
      throw error;
    }
    if (error instanceof HttpError && error.statusCode === 429) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "otp_rate_limited" });
    }
    if (error instanceof ErrorWithCode) {
      const isRateLimit = error.message === "otp_rate_limited" || error.message.startsWith("otp_cooldown:");
      throw new TRPCError({
        code: isRateLimit ? "TOO_MANY_REQUESTS" : "BAD_REQUEST",
        message: error.message,
      });
    }
    throw error;
  }
};
