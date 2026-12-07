import {
  type AppliedCouponMetadata,
  appliedCouponMetadataSchema,
  type DiscountCoupon,
} from "@rondevu/prisma/zod-utils";

export type CouponValidationErrorReason =
  | "not_found"
  | "inactive"
  | "expired"
  | "usage_limit_reached"
  | "customer_already_used"
  | "no_price";

export type CouponValidationResult =
  | {
      valid: true;
      appliedCoupon: AppliedCouponMetadata;
    }
  | {
      valid: false;
      reason: CouponValidationErrorReason;
    };

export function normalizeCouponCode(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, "")
    .replace(/ı/g, "I")
    .replace(/İ/g, "I")
    .replace(/ş/g, "S")
    .replace(/Ş/g, "S")
    .replace(/ğ/g, "G")
    .replace(/Ğ/g, "G")
    .replace(/ü/g, "U")
    .replace(/Ü/g, "U")
    .replace(/ö/g, "O")
    .replace(/Ö/g, "O")
    .replace(/ç/g, "C")
    .replace(/Ç/g, "C")
    .toUpperCase();
}

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function calculateCouponDiscount(
  originalAmount: number,
  coupon: Pick<DiscountCoupon, "id" | "code" | "discountType" | "discountValue">
): AppliedCouponMetadata {
  const safeOriginal = Math.max(0, roundMoney(originalAmount));
  let discountAmount = 0;

  if (coupon.discountType === "percent") {
    const pct = Math.max(0, Math.min(100, coupon.discountValue));
    discountAmount = roundMoney((safeOriginal * pct) / 100);
  } else {
    discountAmount = roundMoney(Math.min(safeOriginal, Math.max(0, coupon.discountValue)));
  }

  const netAmount = Math.max(0, roundMoney(safeOriginal - discountAmount));

  return {
    couponId: coupon.id,
    code: normalizeCouponCode(coupon.code),
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    originalAmount: safeOriginal,
    discountAmount,
    netAmount,
  };
}

export function validateCouponUsage(params: {
  coupon: DiscountCoupon | null | undefined;
  originalAmount: number | null;
  todayDateKey: string;
  totalUsedCount: number;
  customerUsedCount: number;
}): CouponValidationResult {
  const { coupon, originalAmount, todayDateKey, totalUsedCount, customerUsedCount } = params;

  if (!coupon) {
    return { valid: false, reason: "not_found" };
  }
  if (!coupon.active) {
    return { valid: false, reason: "inactive" };
  }
  if (coupon.expiresAt && todayDateKey > coupon.expiresAt) {
    return { valid: false, reason: "expired" };
  }
  if (coupon.maxTotalUses != null && totalUsedCount >= coupon.maxTotalUses) {
    return { valid: false, reason: "usage_limit_reached" };
  }
  if (!coupon.allowRepeatPerCustomer && customerUsedCount > 0) {
    return { valid: false, reason: "customer_already_used" };
  }
  if (originalAmount == null || !Number.isFinite(originalAmount) || originalAmount <= 0) {
    return { valid: false, reason: "no_price" };
  }

  return {
    valid: true,
    appliedCoupon: calculateCouponDiscount(originalAmount, coupon),
  };
}

export function parseAppliedCouponFromMetadata(metadata: unknown): AppliedCouponMetadata | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const raw = (metadata as Record<string, unknown>).appliedCoupon;
  if (!raw) return null;

  if (typeof raw === "string") {
    try {
      const parsedJson: unknown = JSON.parse(raw);
      const parsed = appliedCouponMetadataSchema.safeParse(parsedJson);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  const parsed = appliedCouponMetadataSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function serializeAppliedCoupon(applied: AppliedCouponMetadata): string {
  return JSON.stringify(applied);
}
