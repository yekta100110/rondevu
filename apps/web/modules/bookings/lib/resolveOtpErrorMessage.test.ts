import { describe, expect, it } from "vitest";
import { resolveOtpErrorMessage } from "./resolveOtpErrorMessage";

const mockT = (key: string, options?: Record<string, string | number>) => {
  if (options && "seconds" in options) {
    return `${key}:${options.seconds}`;
  }
  return key;
};

describe("resolveOtpErrorMessage", () => {
  it("maps structured OTP error codes to localized i18n keys", () => {
    expect(resolveOtpErrorMessage({ message: "otp_expired" }, mockT, "fallback")).toBe("otp_code_expired");
    expect(resolveOtpErrorMessage({ message: "otp_locked" }, mockT, "fallback")).toBe(
      "otp_too_many_attempts"
    );
    expect(resolveOtpErrorMessage({ message: "otp_cooldown:45" }, mockT, "fallback")).toBe(
      "otp_cooldown_wait:45"
    );
    expect(resolveOtpErrorMessage({ message: "otp_rate_limited" }, mockT, "fallback")).toBe(
      "otp_rate_limited"
    );
    expect(resolveOtpErrorMessage({ message: "invalid_code" }, mockT, "fallback")).toBe(
      "code_provided_invalid"
    );
    expect(resolveOtpErrorMessage({ message: "invalid_phone" }, mockT, "fallback")).toBe(
      "whatsapp_invalid_phone"
    );
  });

  it("detects tRPC TOO_MANY_REQUESTS data code and falls back cleanly for unknown errors", () => {
    expect(
      resolveOtpErrorMessage(
        { message: "Rate limited", data: { code: "TOO_MANY_REQUESTS" } },
        mockT,
        "fallback"
      )
    ).toBe("otp_rate_limited");
    expect(resolveOtpErrorMessage({ message: "something_else" }, mockT, "team_otp_send_failed")).toBe(
      "team_otp_send_failed"
    );
  });
});
