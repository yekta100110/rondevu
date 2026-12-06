import { createHash } from "node:crypto";
import process from "node:process";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { hashEmail } from "@rondevu/lib/server/PiiHasher";
import { totpRawCheck } from "@rondevu/lib/totp";

export const verifyCodeUnAuthenticated = async (email: string, code: string) => {
  if (!email || !code) {
    throw new ErrorWithCode(ErrorCode.BadRequest, "invalid_code");
  }

  await checkRateLimitAndThrowError({
    rateLimitingType: "core",
    identifier: `emailVerifyCode.${hashEmail(email)}`,
  });

  const { default: isSmsCalEmail } = await import("@rondevu/lib/isSmsCalEmail");
  if (isSmsCalEmail(email)) {
    const rawDigits = email.split("@")[0].replace(/\D/g, "");
    const { checkPhoneVerification } = await import("./phoneVerification");
    const result = await checkPhoneVerification(rawDigits, code);
    if (!result.success) {
      throw new ErrorWithCode(ErrorCode.InvalidVerificationCode, result.errorCode || "invalid_code");
    }
    return true;
  }

  const secret = createHash("md5")
    .update(email + (process.env.RONDEVU_ENCRYPTION_KEY || ""))
    .digest("hex");

  const isValidToken = totpRawCheck(code, secret, { step: 900 });

  if (!isValidToken) {
    throw new ErrorWithCode(ErrorCode.InvalidVerificationCode, "invalid_code");
  }

  return true;
};
