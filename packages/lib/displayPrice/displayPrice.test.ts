import { describe, expect, it } from "vitest";

import { finalAmount, isDiscountActive } from "./index";

const now = new Date("2026-11-20T10:00:00Z");

describe("displayPrice", () => {
  it("applies an active percent discount", () => {
    expect(finalAmount({ amount: 1500, currency: "TRY", discount: { kind: "percent", value: 20 } }, now)).toBe(1200);
  });
  it("applies a fixed discount", () => {
    expect(finalAmount({ amount: 2200, currency: "TRY", discount: { kind: "fixed", value: 300 } }, now)).toBe(1900);
  });
  it("ignores an expired discount", () => {
    const p = { amount: 1000, currency: "TRY" as const, discount: { kind: "percent" as const, value: 10, until: "2026-11-19" } };
    expect(isDiscountActive(p, now)).toBe(false);
    expect(finalAmount(p, now)).toBe(1000);
  });
  it("keeps the discount on its last day", () => {
    expect(isDiscountActive({ amount: 1000, currency: "TRY", discount: { kind: "fixed", value: 100, until: "2026-11-20" } }, now)).toBe(true);
  });
  it("rejects a fixed discount not below the price", () => {
    expect(finalAmount({ amount: 500, currency: "TRY", discount: { kind: "fixed", value: 500 } }, now)).toBe(500);
  });
});
