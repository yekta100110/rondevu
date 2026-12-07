import { describe, expect, it } from "vitest";
import isSmsCalEmail from "./isSmsCalEmail";

describe("isSmsCalEmail", () => {
  it("detects synthetic SMS emails across rondevu and cal.com domains", () => {
    expect(isSmsCalEmail("905521191987@sms.rondevu.com.tr")).toBe(true);
    expect(isSmsCalEmail("905521191987@sms.rondevu.org")).toBe(true);
    expect(isSmsCalEmail("905521191987@sms.cal.com")).toBe(true);
    expect(isSmsCalEmail("  905521191987@SMS.RONDEVU.COM.TR  ")).toBe(true);
    expect(isSmsCalEmail("Ahmet <905521191987@sms.rondevu.org>")).toBe(true);
  });

  it("returns false for real customer emails and empty values", () => {
    expect(isSmsCalEmail("musteri@gmail.com")).toBe(false);
    expect(isSmsCalEmail("iletisim@rondevu.org")).toBe(false);
    expect(isSmsCalEmail("sms@rondevu.org")).toBe(false);
    expect(isSmsCalEmail(null)).toBe(false);
    expect(isSmsCalEmail(undefined)).toBe(false);
    expect(isSmsCalEmail("")).toBe(false);
  });
});
