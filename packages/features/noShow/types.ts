import type { NoShowDiscountType } from "@rondevu/prisma/enums";
import type { AppliedNoShowLoyaltyMetadata } from "@rondevu/prisma/zod-utils";

export type NoShowScope = { type: "user"; userId: number } | { type: "team"; teamId: number };

export interface CustomerIdentity {
  customerKey: string;
  phone: string | null;
  email: string | null;
  name?: string | null;
}

export interface NoShowPolicySettingsDto {
  id: number | null;
  ownerUserId: number | null;
  teamId: number | null;
  loyaltyEnabled: boolean;
  loyaltyRequiredStreak: number;
  loyaltyDiscountType: NoShowDiscountType;
  loyaltyDiscountValue: number;
  restrictionEnabled: boolean;
  restrictionNoShowThreshold: number;
  restrictionDurationDays: number;
}

export interface UpdateNoShowPolicySettingsInput {
  loyaltyEnabled?: boolean;
  loyaltyRequiredStreak?: number;
  loyaltyDiscountType?: NoShowDiscountType;
  loyaltyDiscountValue?: number;
  restrictionEnabled?: boolean;
  restrictionNoShowThreshold?: number;
  restrictionDurationDays?: number;
}

export interface CustomerNoShowStandingDto {
  id: number;
  ownerUserId: number | null;
  teamId: number | null;
  customerKey: string;
  customerPhone: string | null;
  customerEmail: string | null;
  customerName: string | null;
  consecutiveAttendedCount: number;
  noShowCount: number;
  totalNoShowCount: number;
  loyaltyEligible: boolean;
  isRestricted: boolean;
  restrictedUntil: string | null;
  restrictionTriggeredAt: string | null;
  restrictionLiftedAt: string | null;
  restrictionLiftedByUserId: number | null;
  restrictionLiftReason: string | null;
  lastNoShowAt: string | null;
  updatedAt: string;
}

export interface CustomerBookingNoShowCheckDto {
  restricted: boolean;
  restrictedUntil: string | null;
  restrictionMessage: string | null;
  loyalty: {
    enabled: boolean;
    eligible: boolean;
    consecutiveAttendedCount: number;
    requiredStreak: number;
    remainingToReward: number;
    discountType: NoShowDiscountType;
    discountValue: number;
    previewDiscount: AppliedNoShowLoyaltyMetadata | null;
  };
}
