import { BookingStatus, NoShowDiscountType } from "@rondevu/prisma/enums";
import {
  type AppliedNoShowLoyaltyMetadata,
  appliedNoShowLoyaltyMetadataSchema,
} from "@rondevu/prisma/zod-utils";

export interface NoShowPolicyConfig {
  loyaltyEnabled: boolean;
  loyaltyRequiredStreak: number;
  loyaltyDiscountType: NoShowDiscountType;
  loyaltyDiscountValue: number;
  restrictionEnabled: boolean;
  restrictionNoShowThreshold: number;
  restrictionDurationDays: number;
}

export const DEFAULT_NOSHOW_POLICY_CONFIG: NoShowPolicyConfig = {
  loyaltyEnabled: false,
  loyaltyRequiredStreak: 5,
  loyaltyDiscountType: NoShowDiscountType.PERCENT,
  loyaltyDiscountValue: 10,
  restrictionEnabled: false,
  restrictionNoShowThreshold: 2,
  restrictionDurationDays: 14,
};

export interface PolicyEvaluationBooking {
  id: number;
  status: BookingStatus;
  rescheduled: boolean | null;
  startTime: Date;
  endTime: Date;
  updatedAt: Date | null;
  metadata: unknown;
  attendeeNoShow: boolean;
}

export interface ExistingStandingState {
  restrictedUntil: Date | null;
  restrictionTriggeredAt: Date | null;
  restrictionLiftedAt: Date | null;
}

export interface PolicyEvaluationResult {
  consecutiveAttendedCount: number;
  activeNoShowCount: number;
  totalNoShowCount: number;
  loyaltyEligible: boolean;
  remainingToReward: number;
  isRestricted: boolean;
  restrictedUntil: Date | null;
  restrictionTriggeredAt: Date | null;
  lastNoShowAt: Date | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseAppliedNoShowLoyaltyFromMetadata(
  metadata: unknown
): AppliedNoShowLoyaltyMetadata | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const raw = (metadata as Record<string, unknown>).appliedNoShowLoyalty;
  if (!raw) return null;

  if (typeof raw === "string") {
    try {
      const parsedJson: unknown = JSON.parse(raw);
      const parsed = appliedNoShowLoyaltyMetadataSchema.safeParse(parsedJson);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  const parsed = appliedNoShowLoyaltyMetadataSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function serializeAppliedNoShowLoyalty(applied: AppliedNoShowLoyaltyMetadata): string {
  return JSON.stringify(applied);
}

export function calculateNoShowLoyaltyDiscount(params: {
  originalAmount: number;
  discountType: NoShowDiscountType;
  discountValue: number;
  requiredStreak: number;
  achievedStreak: number;
}): AppliedNoShowLoyaltyMetadata {
  const safeOriginal = Math.max(0, roundMoney(params.originalAmount));
  let discountAmount = 0;

  if (params.discountType === NoShowDiscountType.PERCENT) {
    const pct = Math.max(0, Math.min(100, params.discountValue));
    discountAmount = roundMoney((safeOriginal * pct) / 100);
  } else {
    discountAmount = roundMoney(Math.min(safeOriginal, Math.max(0, params.discountValue)));
  }

  const netAmount = Math.max(0, roundMoney(safeOriginal - discountAmount));

  return {
    requiredStreak: params.requiredStreak,
    achievedStreak: params.achievedStreak,
    discountType: params.discountType,
    discountValue: params.discountValue,
    originalAmount: safeOriginal,
    discountAmount,
    netAmount,
  };
}

export function formatTurkishRestrictionDate(date: Date, timeZone = "Europe/Istanbul"): string {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      timeZone,
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat("tr-TR", {
      timeZone: "Europe/Istanbul",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  }
}

export function buildTurkishRestrictionMessage(restrictedUntil: Date, timeZone = "Europe/Istanbul"): string {
  const formattedDate = formatTurkishRestrictionDate(restrictedUntil, timeZone);
  return `Önceki randevularınıza katılım sağlanamadığı için bu işletmeden yeni randevu alımınız ${formattedDate} tarihine kadar geçici olarak kısıtlanmıştır. Detaylı bilgi için işletmeyle doğrudan iletişime geçebilirsiniz.`;
}

function getEffectiveNoShowTimestamp(booking: PolicyEvaluationBooking): Date {
  // Use the booking's scheduled endTime (or startTime if ongoing) as the canonical event time
  // so that watermark comparisons against manual lift / expired restrictions stay deterministic.
  return booking.endTime;
}

/**
 * Pure, deterministic evaluation of a customer's loyalty streak and restriction standing
 * for a single business scope.
 *
 * Edge-case guarantees:
 * - Cancelled, rejected, and rescheduled-out bookings are ignored (neither increment nor break streak).
 * - Undoing a no-show (attendeeNoShow flipped back to false) restores the streak and clears
 *   any auto-restriction if activeNoShowCount drops below the threshold.
 * - A booking that already consumed a loyalty discount resets the streak cycle immediately
 *   (even while upcoming), preventing parallel bookings from double-claiming the same reward.
 * - If that rewarded upcoming booking is later cancelled, it is ignored and the customer retains
 *   their earned reward for their next booking.
 */
export function evaluateCustomerNoShowPolicy(params: {
  bookings: ReadonlyArray<PolicyEvaluationBooking>;
  settings: NoShowPolicyConfig;
  existingStanding?: ExistingStandingState | null;
  now: Date;
}): PolicyEvaluationResult {
  const { settings, existingStanding, now } = params;
  const nowMs = now.getTime();

  const sorted = [...params.bookings].sort((a, b) => {
    const diff = a.endTime.getTime() - b.endTime.getTime();
    return diff !== 0 ? diff : a.id - b.id;
  });

  // Determine the restriction cycle watermark:
  // 1) If the owner manually lifted a restriction, no-shows on or before restrictionLiftedAt
  //    do not re-trigger a restriction.
  // 2) If a previous restriction has already naturally expired (restrictedUntil <= now),
  //    no-shows on or before its restrictionTriggeredAt belong to the served penalty cycle.
  let cycleWatermarkMs: number | null = null;
  if (existingStanding?.restrictionLiftedAt) {
    cycleWatermarkMs = existingStanding.restrictionLiftedAt.getTime();
  }
  if (
    existingStanding?.restrictedUntil &&
    existingStanding.restrictedUntil.getTime() <= nowMs &&
    existingStanding.restrictionTriggeredAt
  ) {
    const expiredTriggerMs = existingStanding.restrictionTriggeredAt.getTime();
    cycleWatermarkMs =
      cycleWatermarkMs !== null ? Math.max(cycleWatermarkMs, expiredTriggerMs) : expiredTriggerMs;
  }

  let consecutiveAttendedCount = 0;
  let activeNoShowCount = 0;
  let totalNoShowCount = 0;
  let lastNoShowAt: Date | null = null;

  for (const booking of sorted) {
    // Ignore cancelled, rejected, or superseded rescheduled bookings completely.
    if (
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.REJECTED ||
      booking.rescheduled === true
    ) {
      continue;
    }

    if (booking.attendeeNoShow) {
      consecutiveAttendedCount = 0;
      totalNoShowCount += 1;
      const noShowTime = getEffectiveNoShowTimestamp(booking);
      if (!lastNoShowAt || noShowTime.getTime() > lastNoShowAt.getTime()) {
        lastNoShowAt = noShowTime;
      }
      if (cycleWatermarkMs === null || noShowTime.getTime() > cycleWatermarkMs) {
        activeNoShowCount += 1;
      }
      continue;
    }

    if (booking.status !== BookingStatus.ACCEPTED) {
      continue;
    }

    // If this active booking already claimed a no-show loyalty discount, consume the current
    // streak cycle so parallel bookings cannot double-claim the same reward.
    const consumedLoyalty = parseAppliedNoShowLoyaltyFromMetadata(booking.metadata) !== null;
    if (consumedLoyalty) {
      consecutiveAttendedCount = 0;
      continue;
    }

    // Only completed past bookings (endTime <= now) count as attended.
    if (booking.endTime.getTime() <= nowMs) {
      consecutiveAttendedCount += 1;
    }
  }

  const requiredStreak = Math.max(1, settings.loyaltyRequiredStreak);
  const loyaltyEligible = settings.loyaltyEnabled && consecutiveAttendedCount >= requiredStreak;
  const remainingToReward = settings.loyaltyEnabled
    ? Math.max(0, requiredStreak - consecutiveAttendedCount)
    : requiredStreak;

  let isRestricted = false;
  let restrictedUntil: Date | null = null;
  let restrictionTriggeredAt: Date | null = null;

  if (settings.restrictionEnabled) {
    const threshold = Math.max(1, settings.restrictionNoShowThreshold);
    const durationDays = Math.max(1, settings.restrictionDurationDays);

    if (activeNoShowCount >= threshold) {
      const hasActiveExistingRestriction =
        existingStanding?.restrictedUntil !== null &&
        existingStanding?.restrictedUntil !== undefined &&
        existingStanding.restrictedUntil.getTime() > nowMs;

      if (hasActiveExistingRestriction) {
        restrictedUntil = existingStanding.restrictedUntil;
        restrictionTriggeredAt = existingStanding.restrictionTriggeredAt ?? now;
      } else {
        restrictionTriggeredAt = now;
        restrictedUntil = new Date(nowMs + durationDays * MS_PER_DAY);
      }
      isRestricted = restrictedUntil !== null && restrictedUntil.getTime() > nowMs;
    } else {
      // Active no-show count dropped below threshold (e.g., due to no-show undo) -> clear restriction.
      isRestricted = false;
      restrictedUntil = null;
      restrictionTriggeredAt = null;
    }
  }

  return {
    consecutiveAttendedCount,
    activeNoShowCount,
    totalNoShowCount,
    loyaltyEligible,
    remainingToReward,
    isRestricted,
    restrictedUntil,
    restrictionTriggeredAt,
    lastNoShowAt,
  };
}
