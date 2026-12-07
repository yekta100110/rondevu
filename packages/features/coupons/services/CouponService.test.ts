import type { PrismaClient } from "@rondevu/prisma";
import type { DiscountCoupon } from "@rondevu/prisma/zod-utils";
import { describe, expect, it, vi } from "vitest";
import { calculateCouponDiscount } from "../lib/couponMath";
import { CouponService } from "./CouponService";

function makeCoupon(overrides: Partial<DiscountCoupon> = {}): DiscountCoupon {
  return {
    id: "cpn-1",
    code: "YAZ20",
    discountType: "percent",
    discountValue: 20,
    active: true,
    expiresAt: null,
    maxTotalUses: null,
    allowRepeatPerCustomer: true,
    createdAt: "2026-12-01T00:00:00.000Z",
    ...overrides,
  };
}

function createMockPrisma(params: {
  eventType: {
    id: number;
    userId: number | null;
    teamId: number | null;
    metadata: Record<string, unknown>;
  } | null;
  ownerMetadata?: Record<string, unknown>;
  bookings?: Array<{
    metadata: unknown;
    attendees: Array<{ email: string; phoneNumber: string | null }>;
  }>;
}): PrismaClient {
  const ownerObj = params.eventType
    ? {
        id: params.eventType.userId ?? 7,
        timeZone: "Europe/Istanbul",
        metadata: params.ownerMetadata ?? {},
      }
    : null;
  const mock = {
    eventType: {
      findUnique: vi.fn().mockResolvedValue(
        params.eventType
          ? {
              ...params.eventType,
              owner: ownerObj,
              team: null,
            }
          : null
      ),
      findMany: vi.fn().mockResolvedValue(params.eventType ? [{ id: params.eventType.id }] : []),
    },
    membership: {
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
    },
    user: {
      findUnique: vi.fn().mockResolvedValue({
        metadata: params.ownerMetadata ?? {},
        timeZone: "Europe/Istanbul",
      }),
    },
    booking: {
      findMany: vi.fn().mockResolvedValue(params.bookings ?? []),
    },
  };
  return mock as unknown as PrismaClient;
}

describe("CouponService — Campaign & Discount Coupon Application", () => {
  it("validates a percentage coupon and computes exact discountAmount and netAmount", async () => {
    const prisma = createMockPrisma({
      eventType: {
        id: 101,
        userId: 7,
        teamId: null,
        metadata: { displayPrice: { amount: 1000, currency: "TRY" } },
      },
      ownerMetadata: {
        discountCoupons: [makeCoupon({ code: "INDIRIM25", discountType: "percent", discountValue: 25 })],
      },
    });

    const service = new CouponService(prisma);
    const result = await service.validateCouponForEventType({
      eventTypeId: 101,
      code: "indirim 25",
      attendeeEmail: "ayse@example.com",
      attendeePhone: "+905321112233",
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.appliedCoupon.code).toBe("INDIRIM25");
      expect(result.appliedCoupon.originalAmount).toBe(1000);
      expect(result.appliedCoupon.discountAmount).toBe(250);
      expect(result.appliedCoupon.netAmount).toBe(750);
    }
  });

  it("validates a fixed TL (amount) coupon and caps discount at service price", async () => {
    const prisma = createMockPrisma({
      eventType: {
        id: 102,
        userId: 7,
        teamId: null,
        metadata: { displayPrice: { amount: 300, currency: "TRY" } },
      },
      ownerMetadata: {
        discountCoupons: [
          makeCoupon({ id: "cpn-tl", code: "HOSGELDIN500", discountType: "amount", discountValue: 500 }),
        ],
      },
    });

    const service = new CouponService(prisma);
    const result = await service.validateCouponForEventType({
      eventTypeId: 102,
      code: "hosgeldin500",
    });

    expect(result.valid).toBe(true);
    if (result.valid) {
      expect(result.appliedCoupon.originalAmount).toBe(300);
      expect(result.appliedCoupon.discountAmount).toBe(300);
      expect(result.appliedCoupon.netAmount).toBe(0);
    }
  });

  it("blocks repeat usage when allowRepeatPerCustomer is false and customer matches by phone", async () => {
    const prisma = createMockPrisma({
      eventType: {
        id: 103,
        userId: 7,
        teamId: null,
        metadata: { displayPrice: { amount: 800, currency: "TRY" } },
      },
      ownerMetadata: {
        discountCoupons: [makeCoupon({ id: "cpn-once", code: "TEKSEFER", allowRepeatPerCustomer: false })],
      },
      bookings: [
        {
          metadata: {
            appliedCoupon: calculateCouponDiscount(800, makeCoupon({ id: "cpn-once", code: "TEKSEFER" })),
          },
          attendees: [{ email: "905321112233@sms.rondevu.org", phoneNumber: "+905321112233" }],
        },
      ],
    });

    const service = new CouponService(prisma);
    const result = await service.validateCouponForEventType({
      eventTypeId: 103,
      code: "TEKSEFER",
      attendeePhone: "05321112233",
    });

    expect(result).toEqual({ valid: false, reason: "customer_already_used" });
  });

  it("rejects expired or exhausted coupons", async () => {
    const prisma = createMockPrisma({
      eventType: {
        id: 104,
        userId: 7,
        teamId: null,
        metadata: { displayPrice: { amount: 500, currency: "TRY" } },
      },
      ownerMetadata: {
        discountCoupons: [
          makeCoupon({ id: "cpn-exp", code: "ESKI", expiresAt: "2020-01-01" }),
          makeCoupon({ id: "cpn-max", code: "DOLU", maxTotalUses: 1 }),
        ],
      },
      bookings: [
        {
          metadata: {
            appliedCoupon: calculateCouponDiscount(
              500,
              makeCoupon({ id: "cpn-max", code: "DOLU", maxTotalUses: 1 })
            ),
          },
          attendees: [{ email: "other@example.com", phoneNumber: "+905399998877" }],
        },
      ],
    });

    const service = new CouponService(prisma);
    expect(await service.validateCouponForEventType({ eventTypeId: 104, code: "ESKI" })).toEqual({
      valid: false,
      reason: "expired",
    });
    expect(await service.validateCouponForEventType({ eventTypeId: 104, code: "DOLU" })).toEqual({
      valid: false,
      reason: "usage_limit_reached",
    });
  });
});
