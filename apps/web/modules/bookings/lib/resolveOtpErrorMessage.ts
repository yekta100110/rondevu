type TranslateFn = (key: string, options?: Record<string, string | number>) => string;

/**
 * Translates structured OTP error codes from auth verification endpoints
 * into localized user-facing messages without swallowing rate-limit or lock states.
 */
export function resolveOtpErrorMessage(error: unknown, t: TranslateFn, fallbackKey: string): string {
  const message =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error && typeof error.message === "string"
        ? error.message
        : "";

  const trimmed = message.trim();
  const cooldownMatch = /^otp_cooldown:(\d+)$/.exec(trimmed);
  if (cooldownMatch) {
    return t("otp_cooldown_wait", { seconds: Number.parseInt(cooldownMatch[1], 10) });
  }

  switch (trimmed) {
    case "otp_expired":
      return t("otp_code_expired");
    case "otp_locked":
      return t("otp_too_many_attempts");
    case "otp_rate_limited":
      return t("otp_rate_limited");
    case "invalid_code":
      return t("code_provided_invalid");
    case "invalid_phone":
      return t("whatsapp_invalid_phone");
    default:
      break;
  }

  if (
    error &&
    typeof error === "object" &&
    "data" in error &&
    error.data &&
    typeof error.data === "object" &&
    "code" in error.data &&
    error.data.code === "TOO_MANY_REQUESTS"
  ) {
    return t("otp_rate_limited");
  }

  return t(fallbackKey);
}
