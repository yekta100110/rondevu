import type { DiscountCoupon } from "@rondevu/prisma/zod-utils";
import { describe, expect, it } from "vitest";
import {
  calculateCouponDiscount,
  normalizeCouponCode,
  parseAppliedCouponFromMetadata,
  serializeAppliedCoupon,
  validateCouponUsage,
} from "./couponMath";

function makeCoupon(overrides: Partial<DiscountCoupon> = {}): DiscountCoupon {
  return {
    id: "cpn-1",
    code: "YAZ20",
    discountType: "percent",
    discountValue: 20,
    active: true,
    expiresAt: "2026-12-31",
    allowRepeatPerCustomer: false,
    maxTotalUses: 10,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("couponMath", () => {
  it("normalizes Turkish characters and whitespace in coupon codes", () => {
    expect(normalizeCouponCode("  yaz 20 şükür  ")).toBe("YAZ20SUKUR");
    expect(normalizeCouponCode("indirim10")).toBe("INDIRIM10");
  });

  it("calculates percent and fixed TL discounts without going below zero", () => {
    const pct = calculateCouponDiscount(500, makeCoupon({ discountType: "percent", discountValue: 20 }));
    expect(pct.discountAmount).toBe(100);
    expect(pct.netAmount).toBe(400);

    const fixed = calculateCouponDiscount(150, makeCoupon({ discountType: "amount", discountValue: 250 }));
    expect(fixed.discountAmount).toBe(150);
    expect(fixed.netAmount).toBe(0);
  });

  it("enforces active, expiry, total usage limit, and per-customer repeat rules", () => {
    const cpn = makeCoupon();

    expect(
      validateCouponUsage({
        coupon: cpn,
        originalAmount: 500,
        todayDateKey: "2026-12-07",
        totalUsedCount: 0,
        customerUsedCount: 0,
      })
    ).toMatchObject({ valid: true, appliedCoupon: { netAmount: 400 } });

    expect(
      validateCouponUsage({
        coupon: { ...cpn, active: false },
        originalAmount: 500,
        todayDateKey: "2026-12-07",
        totalUsedCount: 0,
        customerUsedCount: 0,
      })
    ).toEqual({ valid: false, reason: "inactive" });

    expect(
      validateCouponUsage({
        coupon: cpn,
        originalAmount: 500,
        todayDateKey: "2027-01-01",
        totalUsedCount: 0,
        customerUsedCount: 0,
      })
    ).toEqual({ valid: false, reason: "expired" });

    expect(
      validateCouponUsage({
        coupon: cpn,
        originalAmount: 500,
        todayDateKey: "2026-12-07",
        totalUsedCount: 10,
        customerUsedCount: 0,
      })
    ).toEqual({ valid: false, reason: "usage_limit_reached" });

    expect(
      validateCouponUsage({
        coupon: cpn,
        originalAmount: 500,
        todayDateKey: "2026-12-07",
        totalUsedCount: 2,
        customerUsedCount: 1,
      })
    ).toEqual({ valid: false, reason: "customer_already_used" });

    expect(
      validateCouponUsage({
        coupon: { ...cpn, allowRepeatPerCustomer: true },
        originalAmount: 500,
        todayDateKey: "2026-12-07",
        totalUsedCount: 2,
        customerUsedCount: 1,
      })
    ).toMatchObject({ valid: true });
  });

  it("serializes and parses appliedCoupon cleanly inside Booking.metadata", () => {
    const applied = calculateCouponDiscount(600, makeCoupon({ discountType: "amount", discountValue: 100 }));
    const serialized = serializeAppliedCoupon(applied);
    expect(parseAppliedCouponFromMetadata({ appliedCoupon: serialized })).toEqual(applied);
  });
});
