import { finalAmount } from "@rondevu/lib/displayPrice";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { NoShowDiscountType } from "@rondevu/prisma/enums";
import { type AppliedNoShowLoyaltyMetadata, displayPriceSchema } from "@rondevu/prisma/zod-utils";
import { doesAttendeeMatchIdentity, resolveCustomerIdentity } from "../lib/customerIdentity";
import {
  buildTurkishRestrictionMessage,
  calculateNoShowLoyaltyDiscount,
  DEFAULT_NOSHOW_POLICY_CONFIG,
  evaluateCustomerNoShowPolicy,
  type NoShowPolicyConfig,
  type PolicyEvaluationBooking,
} from "../lib/noShowPolicyMath";
import type {
  BookingForPolicyRow,
  CustomerNoShowStandingRow,
  NoShowPolicyRepository,
  NoShowSettingsRow,
} from "../repositories/NoShowPolicyRepository";
import type {
  CustomerBookingNoShowCheckDto,
  CustomerIdentity,
  CustomerNoShowStandingDto,
  NoShowPolicySettingsDto,
  NoShowScope,
  UpdateNoShowPolicySettingsInput,
} from "../types";

export interface INoShowPolicyServiceDeps {
  repository: NoShowPolicyRepository;
  now?: () => Date;
}

function toSettingsDto(row: NoShowSettingsRow | null, scope: NoShowScope): NoShowPolicySettingsDto {
  return {
    id: row?.id ?? null,
    ownerUserId: row?.ownerUserId ?? (scope.type === "user" ? scope.userId : null),
    teamId: row?.teamId ?? (scope.type === "team" ? scope.teamId : null),
    loyaltyEnabled: row?.loyaltyEnabled ?? DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyEnabled,
    loyaltyRequiredStreak: row?.loyaltyRequiredStreak ?? DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyRequiredStreak,
    loyaltyDiscountType: row?.loyaltyDiscountType ?? DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyDiscountType,
    loyaltyDiscountValue: row?.loyaltyDiscountValue ?? DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyDiscountValue,
    restrictionEnabled: row?.restrictionEnabled ?? DEFAULT_NOSHOW_POLICY_CONFIG.restrictionEnabled,
    restrictionNoShowThreshold:
      row?.restrictionNoShowThreshold ?? DEFAULT_NOSHOW_POLICY_CONFIG.restrictionNoShowThreshold,
    restrictionDurationDays:
      row?.restrictionDurationDays ?? DEFAULT_NOSHOW_POLICY_CONFIG.restrictionDurationDays,
  };
}

function toPolicyConfig(row: NoShowSettingsRow | null): NoShowPolicyConfig {
  if (!row) return { ...DEFAULT_NOSHOW_POLICY_CONFIG };
  return {
    loyaltyEnabled: row.loyaltyEnabled,
    loyaltyRequiredStreak: row.loyaltyRequiredStreak,
    loyaltyDiscountType: row.loyaltyDiscountType,
    loyaltyDiscountValue: row.loyaltyDiscountValue,
    restrictionEnabled: row.restrictionEnabled,
    restrictionNoShowThreshold: row.restrictionNoShowThreshold,
    restrictionDurationDays: row.restrictionDurationDays,
  };
}

function toStandingDto(row: CustomerNoShowStandingRow, now: Date): CustomerNoShowStandingDto {
  const isRestricted = row.restrictedUntil !== null && row.restrictedUntil.getTime() > now.getTime();
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    teamId: row.teamId,
    customerKey: row.customerKey,
    customerPhone: row.customerPhone,
    customerEmail: row.customerEmail,
    customerName: row.customerName,
    consecutiveAttendedCount: row.consecutiveAttendedCount,
    noShowCount: row.noShowCount,
    totalNoShowCount: row.totalNoShowCount,
    loyaltyEligible: row.loyaltyEligible,
    isRestricted,
    restrictedUntil: row.restrictedUntil ? row.restrictedUntil.toISOString() : null,
    restrictionTriggeredAt: row.restrictionTriggeredAt ? row.restrictionTriggeredAt.toISOString() : null,
    restrictionLiftedAt: row.restrictionLiftedAt ? row.restrictionLiftedAt.toISOString() : null,
    restrictionLiftedByUserId: row.restrictionLiftedByUserId,
    restrictionLiftReason: row.restrictionLiftReason,
    lastNoShowAt: row.lastNoShowAt ? row.lastNoShowAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function resolveDisplayPriceAmount(metadata: unknown): number | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const parsed = displayPriceSchema.safeParse((metadata as Record<string, unknown>).displayPrice);
  if (!parsed.success) return null;
  const amount = finalAmount(parsed.data);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

function mapBookingsForCustomer(
  bookings: ReadonlyArray<BookingForPolicyRow>,
  identity: CustomerIdentity
): { evaluationBookings: PolicyEvaluationBooking[]; latestName: string | null } {
  const evaluationBookings: PolicyEvaluationBooking[] = [];
  let latestName: string | null = identity.name ?? null;

  for (const booking of bookings) {
    const matchedAttendees = booking.attendees.filter((att) =>
      doesAttendeeMatchIdentity(att, identity, booking.smsReminderNumber)
    );
    if (matchedAttendees.length === 0) continue;

    const anyNoShow = matchedAttendees.some((att) => att.noShow === true);
    const nonEmptyName = matchedAttendees.find((att) => att.name?.trim())?.name?.trim();
    if (nonEmptyName) {
      latestName = nonEmptyName;
    }

    evaluationBookings.push({
      id: booking.id,
      status: booking.status,
      rescheduled: booking.rescheduled,
      startTime: booking.startTime,
      endTime: booking.endTime,
      updatedAt: booking.updatedAt,
      metadata: booking.metadata,
      attendeeNoShow: anyNoShow,
    });
  }

  return { evaluationBookings, latestName };
}

export class NoShowPolicyService {
  private readonly repository: NoShowPolicyRepository;
  private readonly getNow: () => Date;

  constructor(deps: INoShowPolicyServiceDeps) {
    this.repository = deps.repository;
    this.getNow = deps.now ?? (() => new Date());
  }

  private async resolveAuthorizedScope(userId: number, teamId?: number | null): Promise<NoShowScope> {
    if (teamId) {
      const canManage = await this.repository.isTeamAdminOrOwner(userId, teamId);
      if (!canManage) {
        throw new ErrorWithCode(
          ErrorCode.Forbidden,
          "Bu işletmenin katılım politikası ayarlarını yönetme yetkiniz yok."
        );
      }
      return { type: "team", teamId };
    }
    return { type: "user", userId };
  }

  async getSettings(userId: number, teamId?: number | null): Promise<NoShowPolicySettingsDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const row = await this.repository.findSettings(scope);
    return toSettingsDto(row, scope);
  }

  async updateSettings(
    userId: number,
    teamId: number | null | undefined,
    input: UpdateNoShowPolicySettingsInput
  ): Promise<NoShowPolicySettingsDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const existing = await this.repository.findSettings(scope);

    const nextDiscountType =
      input.loyaltyDiscountType ?? existing?.loyaltyDiscountType ?? NoShowDiscountType.PERCENT;
    const nextDiscountValue =
      input.loyaltyDiscountValue ??
      existing?.loyaltyDiscountValue ??
      DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyDiscountValue;

    if (
      input.loyaltyRequiredStreak !== undefined &&
      (!Number.isInteger(input.loyaltyRequiredStreak) ||
        input.loyaltyRequiredStreak < 1 ||
        input.loyaltyRequiredStreak > 50)
    ) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Sadakat indirimi için gerekli ardışık katılım sayısı 1 ile 50 arasında olmalıdır."
      );
    }

    if (!Number.isFinite(nextDiscountValue) || nextDiscountValue <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "İndirim değeri 0'dan büyük olmalıdır.");
    }

    if (nextDiscountType === NoShowDiscountType.PERCENT && nextDiscountValue > 100) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Yüzde indirimi %100'den büyük olamaz.");
    }

    if (
      input.restrictionNoShowThreshold !== undefined &&
      (!Number.isInteger(input.restrictionNoShowThreshold) ||
        input.restrictionNoShowThreshold < 1 ||
        input.restrictionNoShowThreshold > 20)
    ) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Kısıtlama eşiği 1 ile 20 arasında olmalıdır.");
    }

    if (
      input.restrictionDurationDays !== undefined &&
      (!Number.isInteger(input.restrictionDurationDays) ||
        input.restrictionDurationDays < 1 ||
        input.restrictionDurationDays > 365)
    ) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Kısıtlama süresi 1 ile 365 gün arasında olmalıdır.");
    }

    const updated = await this.repository.upsertSettings(scope, {
      ...input,
      ...(input.loyaltyDiscountValue !== undefined
        ? { loyaltyDiscountValue: Math.round(input.loyaltyDiscountValue * 100) / 100 }
        : {}),
    });
    return toSettingsDto(updated, scope);
  }

  async listRestrictedCustomers(
    userId: number,
    teamId: number | null | undefined,
    options?: { includeLiftedOrExpired?: boolean }
  ): Promise<CustomerNoShowStandingDto[]> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const now = this.getNow();
    const rows = await this.repository.listStandings(scope, {
      includeLiftedOrExpired: options?.includeLiftedOrExpired ?? false,
      now,
    });
    return rows.map((row) => toStandingDto(row, now));
  }

  async liftRestriction(
    userId: number,
    teamId: number | null | undefined,
    input: { standingId: number; reason?: string | null }
  ): Promise<CustomerNoShowStandingDto> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const existing = await this.repository.findStandingById(input.standingId);
    if (!existing) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Müşteri kısıtlama kaydı bulunamadı.");
    }

    const belongsToScope =
      scope.type === "team"
        ? existing.teamId === scope.teamId
        : existing.ownerUserId === scope.userId && existing.teamId === null;

    if (!belongsToScope) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Bu müşteri kısıtlama kaydına erişim yetkiniz yok.");
    }

    const now = this.getNow();
    const updated = await this.repository.liftStandingRestriction(existing.id, {
      liftedAt: now,
      liftedByUserId: userId,
      reason: input.reason?.trim() || null,
    });
    return toStandingDto(updated, now);
  }

  async getCustomerStandingForBusiness(
    userId: number,
    teamId: number | null | undefined,
    input: { email?: string | null; phone?: string | null }
  ): Promise<CustomerNoShowStandingDto | null> {
    const scope = await this.resolveAuthorizedScope(userId, teamId);
    const identity = resolveCustomerIdentity({ email: input.email, phone: input.phone });
    if (!identity) return null;

    const now = this.getNow();
    const { standing } = await this.recomputeAndPersistStanding(scope, identity, now, false);
    return standing ? toStandingDto(standing, now) : null;
  }

  /**
   * Called after handleMarkNoShow marks or unmarks attendee(s) as no-show.
   * Recomputes each affected customer's streak and restriction state deterministically
   * and persists it in CustomerNoShowStanding.
   */
  async syncAfterNoShowUpdate(params: {
    bookingUid: string;
    attendees: ReadonlyArray<{ email: string; noShow: boolean }>;
  }): Promise<void> {
    if (params.attendees.length === 0) return;

    const booking = await this.repository.findBookingForNoShowSync(params.bookingUid);
    if (!booking) return;

    const updatedEmails = new Set(params.attendees.map((a) => a.email.trim().toLowerCase()));
    const affectedAttendees = booking.attendees.filter((a) =>
      updatedEmails.has(a.email.trim().toLowerCase())
    );

    const now = this.getNow();
    const processedKeys = new Set<string>();

    for (const attendee of affectedAttendees) {
      const identity = resolveCustomerIdentity({
        email: attendee.email,
        phone: attendee.phoneNumber,
        smsReminderNumber: booking.smsReminderNumber,
        name: attendee.name,
      });
      if (!identity || processedKeys.has(identity.customerKey)) continue;
      processedKeys.add(identity.customerKey);

      await this.recomputeAndPersistStanding(booking.scope, identity, now, true);
    }
  }

  /**
   * Public pre-booking check for a customer against a specific eventType.
   * Returns restriction status (with natural Turkish message) and loyalty discount eligibility.
   */
  async checkCustomerEligibilityForEventType(params: {
    eventTypeId: number;
    attendeeEmail?: string | null;
    attendeePhone?: string | null;
  }): Promise<CustomerBookingNoShowCheckDto> {
    const defaultResult: CustomerBookingNoShowCheckDto = {
      restricted: false,
      restrictedUntil: null,
      restrictionMessage: null,
      loyalty: {
        enabled: false,
        eligible: false,
        consecutiveAttendedCount: 0,
        requiredStreak: DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyRequiredStreak,
        remainingToReward: DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyRequiredStreak,
        discountType: DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyDiscountType,
        discountValue: DEFAULT_NOSHOW_POLICY_CONFIG.loyaltyDiscountValue,
        previewDiscount: null,
      },
    };

    const eventTypeInfo = await this.repository.findEventTypeScopeAndPrice(params.eventTypeId);
    if (!eventTypeInfo) return defaultResult;

    const settingsRow = await this.repository.findSettings(eventTypeInfo.scope);
    const config = toPolicyConfig(settingsRow);

    if (!config.loyaltyEnabled && !config.restrictionEnabled) {
      return defaultResult;
    }

    const identity = resolveCustomerIdentity({
      email: params.attendeeEmail,
      phone: params.attendeePhone,
    });

    if (!identity) {
      return {
        ...defaultResult,
        loyalty: {
          enabled: config.loyaltyEnabled,
          eligible: false,
          consecutiveAttendedCount: 0,
          requiredStreak: config.loyaltyRequiredStreak,
          remainingToReward: config.loyaltyRequiredStreak,
          discountType: config.loyaltyDiscountType,
          discountValue: config.loyaltyDiscountValue,
          previewDiscount: null,
        },
      };
    }

    const now = this.getNow();
    const { evaluation } = await this.evaluateForScope(eventTypeInfo.scope, identity, config, now);

    const restrictionMessage =
      evaluation.isRestricted && evaluation.restrictedUntil
        ? buildTurkishRestrictionMessage(evaluation.restrictedUntil, eventTypeInfo.timeZone)
        : null;

    let previewDiscount: AppliedNoShowLoyaltyMetadata | null = null;
    if (evaluation.loyaltyEligible) {
      const originalAmount = resolveDisplayPriceAmount(eventTypeInfo.eventTypeMetadata);
      if (originalAmount !== null && originalAmount > 0) {
        previewDiscount = calculateNoShowLoyaltyDiscount({
          originalAmount,
          discountType: config.loyaltyDiscountType,
          discountValue: config.loyaltyDiscountValue,
          requiredStreak: config.loyaltyRequiredStreak,
          achievedStreak: evaluation.consecutiveAttendedCount,
        });
      }
    }

    return {
      restricted: evaluation.isRestricted,
      restrictedUntil: evaluation.restrictedUntil ? evaluation.restrictedUntil.toISOString() : null,
      restrictionMessage,
      loyalty: {
        enabled: config.loyaltyEnabled,
        eligible: evaluation.loyaltyEligible,
        consecutiveAttendedCount: evaluation.consecutiveAttendedCount,
        requiredStreak: config.loyaltyRequiredStreak,
        remainingToReward: evaluation.remainingToReward,
        discountType: config.loyaltyDiscountType,
        discountValue: config.loyaltyDiscountValue,
        previewDiscount,
      },
    };
  }

  /**
   * Guard executed during booking creation (RegularBookingService).
   * Throws ErrorWithCode(ErrorCode.CustomerBookingRestricted) with natural Turkish copy
   * if the customer is currently restricted by this business.
   */
  async assertCustomerNotRestrictedForEventType(params: {
    eventTypeId: number;
    attendeeEmail?: string | null;
    attendeePhone?: string | null;
  }): Promise<void> {
    const eventTypeInfo = await this.repository.findEventTypeScopeAndPrice(params.eventTypeId);
    if (!eventTypeInfo) return;

    const settingsRow = await this.repository.findSettings(eventTypeInfo.scope);
    const config = toPolicyConfig(settingsRow);
    if (!config.restrictionEnabled) return;

    const identity = resolveCustomerIdentity({
      email: params.attendeeEmail,
      phone: params.attendeePhone,
    });
    if (!identity) return;

    const now = this.getNow();
    const { evaluation } = await this.evaluateForScope(eventTypeInfo.scope, identity, config, now);

    if (evaluation.isRestricted && evaluation.restrictedUntil) {
      throw new ErrorWithCode(
        ErrorCode.CustomerBookingRestricted,
        buildTurkishRestrictionMessage(evaluation.restrictedUntil, eventTypeInfo.timeZone)
      );
    }
  }

  /**
   * Server-side loyalty discount resolution during booking creation.
   * Returns AppliedNoShowLoyaltyMetadata if the customer is eligible and not restricted.
   */
  async resolveLoyaltyDiscountForBooking(params: {
    eventTypeId: number;
    attendeeEmail?: string | null;
    attendeePhone?: string | null;
  }): Promise<AppliedNoShowLoyaltyMetadata | null> {
    const check = await this.checkCustomerEligibilityForEventType(params);
    if (check.restricted || !check.loyalty.eligible) return null;
    return check.loyalty.previewDiscount;
  }

  private async evaluateForScope(
    scope: NoShowScope,
    identity: CustomerIdentity,
    config: NoShowPolicyConfig,
    now: Date
  ) {
    const [existingStanding, rawBookings] = await Promise.all([
      this.repository.findStandingByCustomer(scope, identity),
      this.repository.findCustomerBookingsInScope(scope, identity),
    ]);

    const { evaluationBookings, latestName } = mapBookingsForCustomer(rawBookings, identity);
    const evaluation = evaluateCustomerNoShowPolicy({
      bookings: evaluationBookings,
      settings: config,
      existingStanding: existingStanding
        ? {
            restrictedUntil: existingStanding.restrictedUntil,
            restrictionTriggeredAt: existingStanding.restrictionTriggeredAt,
            restrictionLiftedAt: existingStanding.restrictionLiftedAt,
          }
        : null,
      now,
    });

    return { existingStanding, evaluation, latestName };
  }

  private async recomputeAndPersistStanding(
    scope: NoShowScope,
    identity: CustomerIdentity,
    now: Date,
    persist: boolean
  ): Promise<{ standing: CustomerNoShowStandingRow | null }> {
    const settingsRow = await this.repository.findSettings(scope);
    const config = toPolicyConfig(settingsRow);
    const { existingStanding, evaluation, latestName } = await this.evaluateForScope(
      scope,
      identity,
      config,
      now
    );

    if (
      !persist &&
      !existingStanding &&
      evaluation.consecutiveAttendedCount === 0 &&
      evaluation.totalNoShowCount === 0
    ) {
      return { standing: null };
    }

    const effectiveKey = existingStanding?.customerKey ?? identity.customerKey;
    const saved = await this.repository.upsertStanding(scope, {
      customerKey: effectiveKey,
      customerPhone: identity.phone ?? existingStanding?.customerPhone ?? null,
      customerEmail: identity.email ?? existingStanding?.customerEmail ?? null,
      customerName: latestName ?? existingStanding?.customerName ?? null,
      consecutiveAttendedCount: evaluation.consecutiveAttendedCount,
      noShowCount: evaluation.activeNoShowCount,
      totalNoShowCount: evaluation.totalNoShowCount,
      loyaltyEligible: evaluation.loyaltyEligible,
      restrictedUntil: evaluation.restrictedUntil,
      restrictionTriggeredAt: evaluation.restrictionTriggeredAt,
      lastNoShowAt: evaluation.lastNoShowAt,
    });

    return { standing: saved };
  }
}
