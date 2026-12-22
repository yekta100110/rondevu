import { BookingStatus, NoShowDiscountType } from "@rondevu/prisma/enums";
import { describe, expect, it } from "vitest";
import { doesAttendeeMatchIdentity, resolveCustomerIdentity } from "../lib/customerIdentity";
import {
  buildTurkishRestrictionMessage,
  calculateNoShowLoyaltyDiscount,
  evaluateCustomerNoShowPolicy,
  type NoShowPolicyConfig,
  type PolicyEvaluationBooking,
  parseAppliedNoShowLoyaltyFromMetadata,
  serializeAppliedNoShowLoyalty,
} from "../lib/noShowPolicyMath";

const NOW = new Date("2026-12-22T12:00:00.000Z");

function makeConfig(overrides: Partial<NoShowPolicyConfig> = {}): NoShowPolicyConfig {
  return {
    loyaltyEnabled: true,
    loyaltyRequiredStreak: 5,
    loyaltyDiscountType: NoShowDiscountType.PERCENT,
    loyaltyDiscountValue: 20,
    restrictionEnabled: true,
    restrictionNoShowThreshold: 2,
    restrictionDurationDays: 14,
    ...overrides,
  };
}

function makeBooking(
  id: number,
  daysOffset: number,
  overrides: Partial<PolicyEvaluationBooking> = {}
): PolicyEvaluationBooking {
  const endTime = new Date(NOW.getTime() + daysOffset * 24 * 60 * 60 * 1000);
  const startTime = new Date(endTime.getTime() - 30 * 60 * 1000);
  return {
    id,
    status: BookingStatus.ACCEPTED,
    rescheduled: false,
    startTime,
    endTime,
    updatedAt: endTime,
    metadata: null,
    attendeeNoShow: false,
    ...overrides,
  };
}

describe("customerIdentity", () => {
  it("normalizes Turkish phone formats and synthetic @sms.rondevu.org emails to the same E.164 identity", () => {
    const a = resolveCustomerIdentity({ phone: "0555 123 45 67" });
    const b = resolveCustomerIdentity({ phone: "5551234567" });
    const c = resolveCustomerIdentity({ phone: "+905551234567" });
    const d = resolveCustomerIdentity({ email: "905551234567@sms.rondevu.org" });

    expect(a?.customerKey).toBe("phone:+905551234567");
    expect(b?.customerKey).toBe("phone:+905551234567");
    expect(c?.customerKey).toBe("phone:+905551234567");
    expect(d?.customerKey).toBe("phone:+905551234567");
    expect(d?.email).toBeNull();
    expect(d?.phone).toBe("+905551234567");
  });

  it("matches phone-only synthetic booking attendee with later phone+email booking", () => {
    const target = resolveCustomerIdentity({
      email: "ayse@example.com",
      phone: "05551234567",
    });
    expect(target).not.toBeNull();

    const matchesSynthetic = doesAttendeeMatchIdentity(
      { email: "905551234567@sms.rondevu.org", phoneNumber: null },
      target!
    );
    expect(matchesSynthetic).toBe(true);
  });

  it("falls back to normalized lowercase email when no phone is provided", () => {
    const id = resolveCustomerIdentity({ email: "  Mehmet@Example.COM " });
    expect(id).toEqual({
      customerKey: "email:mehmet@example.com",
      phone: null,
      email: "mehmet@example.com",
      name: null,
    });
  });
});

describe("noShowPolicyMath — Loyalty Streak & Discount", () => {
  it("grants loyalty eligibility on the 6th booking after 5 consecutive attended bookings", () => {
    const bookings = [
      makeBooking(1, -25),
      makeBooking(2, -20),
      makeBooking(3, -15),
      makeBooking(4, -10),
      makeBooking(5, -5),
    ];

    const result = evaluateCustomerNoShowPolicy({
      bookings,
      settings: makeConfig({ loyaltyRequiredStreak: 5 }),
      now: NOW,
    });

    expect(result.consecutiveAttendedCount).toBe(5);
    expect(result.loyaltyEligible).toBe(true);
    expect(result.remainingToReward).toBe(0);
    expect(result.isRestricted).toBe(false);

    const pct = calculateNoShowLoyaltyDiscount({
      originalAmount: 1000,
      discountType: NoShowDiscountType.PERCENT,
      discountValue: 20,
      requiredStreak: 5,
      achievedStreak: result.consecutiveAttendedCount,
    });
    expect(pct.discountAmount).toBe(200);
    expect(pct.netAmount).toBe(800);

    const fixed = calculateNoShowLoyaltyDiscount({
      originalAmount: 150,
      discountType: NoShowDiscountType.FIXED,
      discountValue: 250,
      requiredStreak: 5,
      achievedStreak: result.consecutiveAttendedCount,
    });
    expect(fixed.discountAmount).toBe(150);
    expect(fixed.netAmount).toBe(0);
  });

  it("resets streak and revokes discount immediately on a single no-show", () => {
    const bookings = [
      makeBooking(1, -25),
      makeBooking(2, -20),
      makeBooking(3, -15),
      makeBooking(4, -10),
      makeBooking(5, -5),
      makeBooking(6, -1, { attendeeNoShow: true }),
    ];

    const result = evaluateCustomerNoShowPolicy({
      bookings,
      settings: makeConfig({ loyaltyRequiredStreak: 5 }),
      now: NOW,
    });

    expect(result.consecutiveAttendedCount).toBe(0);
    expect(result.loyaltyEligible).toBe(false);
    expect(result.remainingToReward).toBe(5);
    expect(result.activeNoShowCount).toBe(1);
  });

  it("ignores cancelled, rejected, and rescheduled-out bookings without breaking or double-counting streak", () => {
    const bookings = [
      makeBooking(1, -30),
      makeBooking(2, -25, { status: BookingStatus.CANCELLED }),
      makeBooking(3, -22, { status: BookingStatus.REJECTED }),
      // Rescheduled pair: old booking marked rescheduled=true, new booking completed
      makeBooking(4, -20, { status: BookingStatus.CANCELLED, rescheduled: true }),
      makeBooking(5, -19),
      makeBooking(6, -15),
      makeBooking(7, -10),
      makeBooking(8, -5),
    ];

    const result = evaluateCustomerNoShowPolicy({
      bookings,
      settings: makeConfig({ loyaltyRequiredStreak: 5 }),
      now: NOW,
    });

    expect(result.consecutiveAttendedCount).toBe(5);
    expect(result.loyaltyEligible).toBe(true);
  });

  it("prevents parallel bookings from double-claiming the same loyalty reward, and restores it if cancelled", () => {
    const rewardMeta = {
      appliedNoShowLoyalty: serializeAppliedNoShowLoyalty(
        calculateNoShowLoyaltyDiscount({
          originalAmount: 500,
          discountType: NoShowDiscountType.PERCENT,
          discountValue: 20,
          requiredStreak: 5,
          achievedStreak: 5,
        })
      ),
    };

    expect(parseAppliedNoShowLoyaltyFromMetadata(rewardMeta)?.netAmount).toBe(400);

    const fiveCompleted = [
      makeBooking(1, -25),
      makeBooking(2, -20),
      makeBooking(3, -15),
      makeBooking(4, -10),
      makeBooking(5, -5),
    ];

    // Customer books 6th appointment in the future with discount applied, then tries to book a parallel 7th
    const withUpcomingRewarded = [...fiveCompleted, makeBooking(6, 2, { metadata: rewardMeta })];

    const parallelCheck = evaluateCustomerNoShowPolicy({
      bookings: withUpcomingRewarded,
      settings: makeConfig({ loyaltyRequiredStreak: 5 }),
      now: NOW,
    });
    expect(parallelCheck.consecutiveAttendedCount).toBe(0);
    expect(parallelCheck.loyaltyEligible).toBe(false);

    // If the rewarded 6th booking is cancelled, customer keeps their 5-streak reward
    const afterCancel = [
      ...fiveCompleted,
      makeBooking(6, 2, { status: BookingStatus.CANCELLED, metadata: rewardMeta }),
    ];
    const restoredCheck = evaluateCustomerNoShowPolicy({
      bookings: afterCancel,
      settings: makeConfig({ loyaltyRequiredStreak: 5 }),
      now: NOW,
    });
    expect(restoredCheck.consecutiveAttendedCount).toBe(5);
    expect(restoredCheck.loyaltyEligible).toBe(true);
  });

  it("does not count future uncompleted bookings toward attended streak", () => {
    const bookings = [
      makeBooking(1, -15),
      makeBooking(2, -10),
      makeBooking(3, -5),
      makeBooking(4, 2), // future
      makeBooking(5, 5), // future
    ];

    const result = evaluateCustomerNoShowPolicy({
      bookings,
      settings: makeConfig({ loyaltyRequiredStreak: 5 }),
      now: NOW,
    });

    expect(result.consecutiveAttendedCount).toBe(3);
    expect(result.loyaltyEligible).toBe(false);
    expect(result.remainingToReward).toBe(2);
  });
});

describe("noShowPolicyMath — Automatic Restriction, Undo & Lift", () => {
  it("triggers restriction when no-show threshold is reached and formats natural Turkish message", () => {
    const bookings = [
      makeBooking(1, -10, { attendeeNoShow: true }),
      makeBooking(2, -2, { attendeeNoShow: true }),
    ];

    const result = evaluateCustomerNoShowPolicy({
      bookings,
      settings: makeConfig({ restrictionNoShowThreshold: 2, restrictionDurationDays: 14 }),
      now: NOW,
    });

    expect(result.isRestricted).toBe(true);
    expect(result.activeNoShowCount).toBe(2);
    expect(result.restrictedUntil?.toISOString()).toBe("2027-01-05T12:00:00.000Z");

    const msg = buildTurkishRestrictionMessage(result.restrictedUntil!, "Europe/Istanbul");
    expect(msg).toContain("5 Ocak 2027");
    expect(msg.toLowerCase()).not.toContain("altyapı");
    expect(msg).not.toContain("@sms.rondevu");
  });

  it("clears restriction and restores streak when a no-show is undone (noShow flipped to false)", () => {
    const existingRestricted = {
      restrictedUntil: new Date("2027-01-05T12:00:00.000Z"),
      restrictionTriggeredAt: NOW,
      restrictionLiftedAt: null,
    };

    // Second no-show was undone -> only 1 no-show remains (< threshold 2)
    const bookingsAfterUndo = [
      makeBooking(1, -20, { attendeeNoShow: true }),
      makeBooking(2, -5, { attendeeNoShow: false }),
    ];

    const result = evaluateCustomerNoShowPolicy({
      bookings: bookingsAfterUndo,
      settings: makeConfig({ restrictionNoShowThreshold: 2, restrictionDurationDays: 14 }),
      existingStanding: existingRestricted,
      now: NOW,
    });

    expect(result.isRestricted).toBe(false);
    expect(result.restrictedUntil).toBeNull();
    expect(result.activeNoShowCount).toBe(1);
    expect(result.consecutiveAttendedCount).toBe(1);
  });

  it("respects manual restriction lift watermark so old no-shows do not re-trigger restriction", () => {
    const liftedAt = new Date("2026-12-21T12:00:00.000Z");
    const bookings = [
      makeBooking(1, -10, { attendeeNoShow: true }), // before lift
      makeBooking(2, -3, { attendeeNoShow: true }), // before lift
    ];

    const result = evaluateCustomerNoShowPolicy({
      bookings,
      settings: makeConfig({ restrictionNoShowThreshold: 2, restrictionDurationDays: 14 }),
      existingStanding: {
        restrictedUntil: null,
        restrictionTriggeredAt: null,
        restrictionLiftedAt: liftedAt,
      },
      now: NOW,
    });

    expect(result.isRestricted).toBe(false);
    expect(result.activeNoShowCount).toBe(0);
    expect(result.totalNoShowCount).toBe(2);
  });

  it("starts a fresh penalty cycle after a restriction naturally expires", () => {
    const triggeredAt = new Date("2026-12-01T12:00:00.000Z");
    const expiredAt = new Date("2026-12-15T12:00:00.000Z"); // before NOW (Dec 22)

    const bookingsWithOneNewNoShow = [
      makeBooking(1, -25, { attendeeNoShow: true }),
      makeBooking(2, -22, { attendeeNoShow: true }),
      makeBooking(3, -3, { attendeeNoShow: true }), // 1 new no-show after previous penalty
    ];

    const afterOneNew = evaluateCustomerNoShowPolicy({
      bookings: bookingsWithOneNewNoShow,
      settings: makeConfig({ restrictionNoShowThreshold: 2, restrictionDurationDays: 14 }),
      existingStanding: {
        restrictedUntil: expiredAt,
        restrictionTriggeredAt: triggeredAt,
        restrictionLiftedAt: null,
      },
      now: NOW,
    });

    expect(afterOneNew.isRestricted).toBe(false);
    expect(afterOneNew.activeNoShowCount).toBe(1);

    const bookingsWithTwoNewNoShows = [
      ...bookingsWithOneNewNoShow,
      makeBooking(4, -1, { attendeeNoShow: true }),
    ];

    const afterTwoNew = evaluateCustomerNoShowPolicy({
      bookings: bookingsWithTwoNewNoShows,
      settings: makeConfig({ restrictionNoShowThreshold: 2, restrictionDurationDays: 14 }),
      existingStanding: {
        restrictedUntil: expiredAt,
        restrictionTriggeredAt: triggeredAt,
        restrictionLiftedAt: null,
      },
      now: NOW,
    });

    expect(afterTwoNew.isRestricted).toBe(true);
    expect(afterTwoNew.activeNoShowCount).toBe(2);
  });
});
