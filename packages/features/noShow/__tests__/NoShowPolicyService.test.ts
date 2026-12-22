import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { BookingStatus, NoShowDiscountType } from "@rondevu/prisma/enums";
import { describe, expect, it, vi } from "vitest";
import type {
  BookingForNoShowSync,
  BookingForPolicyRow,
  CustomerNoShowStandingRow,
  EventTypeScopeAndPrice,
  NoShowPolicyRepository,
  NoShowSettingsRow,
} from "../repositories/NoShowPolicyRepository";
import { NoShowPolicyService } from "../services/NoShowPolicyService";
import type { CustomerIdentity, NoShowScope } from "../types";

const NOW = new Date("2026-12-22T12:00:00.000Z");

function scopeKey(scope: NoShowScope): string {
  return scope.type === "team" ? `team:${scope.teamId}` : `user:${scope.userId}`;
}

class InMemoryNoShowPolicyRepo {
  settings = new Map<string, NoShowSettingsRow>();
  standings = new Map<number, CustomerNoShowStandingRow>();
  bookingsByScope = new Map<string, BookingForPolicyRow[]>();
  eventTypes = new Map<number, EventTypeScopeAndPrice>();
  bookingsByUid = new Map<string, BookingForNoShowSync>();
  teamAdmins = new Set<string>();
  private nextId = 1;

  async isTeamAdminOrOwner(userId: number, teamId: number): Promise<boolean> {
    return this.teamAdmins.has(`${userId}:${teamId}`);
  }

  async findSettings(scope: NoShowScope): Promise<NoShowSettingsRow | null> {
    return this.settings.get(scopeKey(scope)) ?? null;
  }

  async upsertSettings(scope: NoShowScope, data: Partial<NoShowSettingsRow>): Promise<NoShowSettingsRow> {
    const key = scopeKey(scope);
    const existing = this.settings.get(key);
    const row: NoShowSettingsRow = {
      id: existing?.id ?? this.nextId++,
      ownerUserId: scope.type === "user" ? scope.userId : null,
      teamId: scope.type === "team" ? scope.teamId : null,
      loyaltyEnabled: data.loyaltyEnabled ?? existing?.loyaltyEnabled ?? false,
      loyaltyRequiredStreak: data.loyaltyRequiredStreak ?? existing?.loyaltyRequiredStreak ?? 5,
      loyaltyDiscountType:
        data.loyaltyDiscountType ?? existing?.loyaltyDiscountType ?? NoShowDiscountType.PERCENT,
      loyaltyDiscountValue: data.loyaltyDiscountValue ?? existing?.loyaltyDiscountValue ?? 10,
      restrictionEnabled: data.restrictionEnabled ?? existing?.restrictionEnabled ?? false,
      restrictionNoShowThreshold:
        data.restrictionNoShowThreshold ?? existing?.restrictionNoShowThreshold ?? 2,
      restrictionDurationDays: data.restrictionDurationDays ?? existing?.restrictionDurationDays ?? 14,
      createdAt: existing?.createdAt ?? NOW,
      updatedAt: NOW,
    };
    this.settings.set(key, row);
    return row;
  }

  async findStandingById(id: number): Promise<CustomerNoShowStandingRow | null> {
    return this.standings.get(id) ?? null;
  }

  async findStandingByCustomer(
    scope: NoShowScope,
    identity: CustomerIdentity
  ): Promise<CustomerNoShowStandingRow | null> {
    for (const row of this.standings.values()) {
      const sameScope =
        scope.type === "team"
          ? row.teamId === scope.teamId
          : row.ownerUserId === scope.userId && row.teamId === null;
      if (!sameScope) continue;
      if (
        row.customerKey === identity.customerKey ||
        (identity.phone && row.customerPhone === identity.phone) ||
        (identity.email && row.customerEmail === identity.email)
      ) {
        return row;
      }
    }
    return null;
  }

  async upsertStanding(
    scope: NoShowScope,
    data: Omit<
      CustomerNoShowStandingRow,
      | "id"
      | "ownerUserId"
      | "teamId"
      | "restrictionLiftedAt"
      | "restrictionLiftedByUserId"
      | "restrictionLiftReason"
      | "createdAt"
      | "updatedAt"
    >
  ): Promise<CustomerNoShowStandingRow> {
    const existing = await this.findStandingByCustomer(scope, {
      customerKey: data.customerKey,
      phone: data.customerPhone,
      email: data.customerEmail,
    });
    const id = existing?.id ?? this.nextId++;
    const row: CustomerNoShowStandingRow = {
      id,
      ownerUserId: scope.type === "user" ? scope.userId : null,
      teamId: scope.type === "team" ? scope.teamId : null,
      customerKey: data.customerKey,
      customerPhone: data.customerPhone,
      customerEmail: data.customerEmail,
      customerName: data.customerName ?? existing?.customerName ?? null,
      consecutiveAttendedCount: data.consecutiveAttendedCount,
      noShowCount: data.noShowCount,
      totalNoShowCount: data.totalNoShowCount,
      loyaltyEligible: data.loyaltyEligible,
      restrictedUntil: data.restrictedUntil,
      restrictionTriggeredAt: data.restrictionTriggeredAt,
      restrictionLiftedAt: existing?.restrictionLiftedAt ?? null,
      restrictionLiftedByUserId: existing?.restrictionLiftedByUserId ?? null,
      restrictionLiftReason: existing?.restrictionLiftReason ?? null,
      lastNoShowAt: data.lastNoShowAt,
      createdAt: existing?.createdAt ?? NOW,
      updatedAt: NOW,
    };
    this.standings.set(id, row);
    return row;
  }

  async listStandings(
    scope: NoShowScope,
    options: { includeLiftedOrExpired: boolean; now: Date }
  ): Promise<CustomerNoShowStandingRow[]> {
    const results: CustomerNoShowStandingRow[] = [];
    for (const row of this.standings.values()) {
      const sameScope =
        scope.type === "team"
          ? row.teamId === scope.teamId
          : row.ownerUserId === scope.userId && row.teamId === null;
      if (!sameScope) continue;
      if (
        options.includeLiftedOrExpired ||
        (row.restrictedUntil && row.restrictedUntil.getTime() > options.now.getTime())
      ) {
        results.push(row);
      }
    }
    return results;
  }

  async liftStandingRestriction(
    id: number,
    data: { liftedAt: Date; liftedByUserId: number; reason: string | null }
  ): Promise<CustomerNoShowStandingRow> {
    const existing = this.standings.get(id)!;
    const updated: CustomerNoShowStandingRow = {
      ...existing,
      restrictedUntil: null,
      restrictionTriggeredAt: null,
      noShowCount: 0,
      restrictionLiftedAt: data.liftedAt,
      restrictionLiftedByUserId: data.liftedByUserId,
      restrictionLiftReason: data.reason,
      updatedAt: data.liftedAt,
    };
    this.standings.set(id, updated);
    return updated;
  }

  async findEventTypeScopeAndPrice(eventTypeId: number): Promise<EventTypeScopeAndPrice | null> {
    return this.eventTypes.get(eventTypeId) ?? null;
  }

  async findBookingForNoShowSync(bookingUid: string): Promise<BookingForNoShowSync | null> {
    return this.bookingsByUid.get(bookingUid) ?? null;
  }

  async findCustomerBookingsInScope(
    scope: NoShowScope,
    _identity: CustomerIdentity
  ): Promise<BookingForPolicyRow[]> {
    return this.bookingsByScope.get(scopeKey(scope)) ?? [];
  }
}

function makePastBooking(
  id: number,
  daysAgo: number,
  attendee: { email: string; phoneNumber?: string | null; name?: string; noShow?: boolean }
): BookingForPolicyRow {
  const endTime = new Date(NOW.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  const startTime = new Date(endTime.getTime() - 30 * 60 * 1000);
  return {
    id,
    status: BookingStatus.ACCEPTED,
    rescheduled: false,
    startTime,
    endTime,
    updatedAt: endTime,
    metadata: null,
    smsReminderNumber: attendee.phoneNumber ?? null,
    attendees: [
      {
        id: id * 10,
        email: attendee.email,
        phoneNumber: attendee.phoneNumber ?? null,
        name: attendee.name ?? "Müşteri",
        noShow: attendee.noShow ?? false,
      },
    ],
  };
}

describe("NoShowPolicyService — Multi-Business Isolation, Booking Guards & Sync", () => {
  it("isolates streaks, discounts, and restrictions strictly per business (User A vs User B vs Team)", async () => {
    const repo = new InMemoryNoShowPolicyRepo();
    const service = new NoShowPolicyService({
      repository: repo as unknown as NoShowPolicyRepository,
      now: () => NOW,
    });

    // Business A (user 1): loyalty + restriction enabled
    await service.updateSettings(1, null, {
      loyaltyEnabled: true,
      loyaltyRequiredStreak: 5,
      loyaltyDiscountType: NoShowDiscountType.PERCENT,
      loyaltyDiscountValue: 25,
      restrictionEnabled: true,
      restrictionNoShowThreshold: 2,
      restrictionDurationDays: 10,
    });

    // Business B (user 2): loyalty + restriction enabled
    await service.updateSettings(2, null, {
      loyaltyEnabled: true,
      loyaltyRequiredStreak: 5,
      loyaltyDiscountType: NoShowDiscountType.FIXED,
      loyaltyDiscountValue: 100,
      restrictionEnabled: true,
      restrictionNoShowThreshold: 2,
      restrictionDurationDays: 10,
    });

    repo.eventTypes.set(101, {
      eventTypeId: 101,
      scope: { type: "user", userId: 1 },
      timeZone: "Europe/Istanbul",
      eventTypeMetadata: { displayPrice: { amount: 800, currency: "TRY" } },
    });
    repo.eventTypes.set(202, {
      eventTypeId: 202,
      scope: { type: "user", userId: 2 },
      timeZone: "Europe/Istanbul",
      eventTypeMetadata: { displayPrice: { amount: 800, currency: "TRY" } },
    });

    // Customer has 2 no-shows at Business A (restricted), but 5 clean visits at Business B (eligible for discount!)
    repo.bookingsByScope.set("user:1", [
      makePastBooking(1, 10, {
        email: "905551112233@sms.rondevu.org",
        phoneNumber: "+905551112233",
        noShow: true,
      }),
      makePastBooking(2, 3, { email: "ali@example.com", phoneNumber: "05551112233", noShow: true }),
    ]);
    repo.bookingsByScope.set("user:2", [
      makePastBooking(11, 25, { email: "ali@example.com", phoneNumber: "+905551112233" }),
      makePastBooking(12, 20, { email: "ali@example.com", phoneNumber: "+905551112233" }),
      makePastBooking(13, 15, { email: "ali@example.com", phoneNumber: "+905551112233" }),
      makePastBooking(14, 10, { email: "ali@example.com", phoneNumber: "+905551112233" }),
      makePastBooking(15, 5, { email: "ali@example.com", phoneNumber: "+905551112233" }),
    ]);

    // Blocked at Business A with natural Turkish message
    await expect(
      service.assertCustomerNotRestrictedForEventType({
        eventTypeId: 101,
        attendeePhone: "5551112233",
      })
    ).rejects.toThrowError(ErrorWithCode);

    const checkA = await service.checkCustomerEligibilityForEventType({
      eventTypeId: 101,
      attendeePhone: "0555 111 22 33",
    });
    expect(checkA.restricted).toBe(true);
    expect(checkA.restrictionMessage).toContain("1 Ocak 2027");
    expect(checkA.loyalty.eligible).toBe(false);

    // Completely unaffected at Business B -> allowed AND gets 100 TL loyalty discount!
    await expect(
      service.assertCustomerNotRestrictedForEventType({
        eventTypeId: 202,
        attendeePhone: "5551112233",
      })
    ).resolves.toBeUndefined();

    const discountB = await service.resolveLoyaltyDiscountForBooking({
      eventTypeId: 202,
      attendeePhone: "+905551112233",
    });
    expect(discountB).toEqual({
      requiredStreak: 5,
      achievedStreak: 5,
      discountType: NoShowDiscountType.FIXED,
      discountValue: 100,
      originalAmount: 800,
      discountAmount: 100,
      netAmount: 700,
    });
  });

  it("syncs standing after handleMarkNoShow, lists restricted customers, and allows manual lift by owner only", async () => {
    const repo = new InMemoryNoShowPolicyRepo();
    const service = new NoShowPolicyService({
      repository: repo as unknown as NoShowPolicyRepository,
      now: () => NOW,
    });

    await service.updateSettings(1, null, {
      restrictionEnabled: true,
      restrictionNoShowThreshold: 2,
      restrictionDurationDays: 7,
    });

    repo.eventTypes.set(101, {
      eventTypeId: 101,
      scope: { type: "user", userId: 1 },
      timeZone: "Europe/Istanbul",
      eventTypeMetadata: null,
    });

    const b1 = makePastBooking(1, 5, {
      email: "zeynep@example.com",
      phoneNumber: "+905559998877",
      name: "Zeynep Yılmaz",
      noShow: true,
    });
    const b2 = makePastBooking(2, 1, {
      email: "zeynep@example.com",
      phoneNumber: "+905559998877",
      name: "Zeynep Yılmaz",
      noShow: true,
    });
    repo.bookingsByScope.set("user:1", [b1, b2]);
    repo.bookingsByUid.set("booking-uid-2", {
      id: 2,
      uid: "booking-uid-2",
      scope: { type: "user", userId: 1 },
      timeZone: "Europe/Istanbul",
      smsReminderNumber: "+905559998877",
      attendees: b2.attendees,
    });

    await service.syncAfterNoShowUpdate({
      bookingUid: "booking-uid-2",
      attendees: [{ email: "zeynep@example.com", noShow: true }],
    });

    const restricted = await service.listRestrictedCustomers(1, null);
    expect(restricted).toHaveLength(1);
    expect(restricted[0].isRestricted).toBe(true);
    expect(restricted[0].customerName).toBe("Zeynep Yılmaz");
    expect(restricted[0].noShowCount).toBe(2);

    // Another business cannot lift Business 1's restriction
    await expect(service.liftRestriction(2, null, { standingId: restricted[0].id })).rejects.toMatchObject({
      code: ErrorCode.Forbidden,
    });

    // Owner lifts restriction
    const lifted = await service.liftRestriction(1, null, {
      standingId: restricted[0].id,
      reason: "Müşteri telefonla ulaştı",
    });
    expect(lifted.isRestricted).toBe(false);
    expect(lifted.restrictedUntil).toBeNull();
    expect(lifted.restrictionLiftReason).toBe("Müşteri telefonla ulaştı");

    // Customer can immediately book again!
    await expect(
      service.assertCustomerNotRestrictedForEventType({
        eventTypeId: 101,
        attendeeEmail: "zeynep@example.com",
      })
    ).resolves.toBeUndefined();
  });

  it("validates settings inputs and enforces team admin authorization", async () => {
    const repo = new InMemoryNoShowPolicyRepo();
    const service = new NoShowPolicyService({
      repository: repo as unknown as NoShowPolicyRepository,
      now: () => NOW,
    });

    await expect(
      service.updateSettings(1, null, {
        loyaltyDiscountType: NoShowDiscountType.PERCENT,
        loyaltyDiscountValue: 120,
      })
    ).rejects.toMatchObject({ code: ErrorCode.BadRequest });

    await expect(service.updateSettings(1, null, { loyaltyRequiredStreak: 0 })).rejects.toMatchObject({
      code: ErrorCode.BadRequest,
    });

    await expect(service.updateSettings(1, null, { restrictionDurationDays: 400 })).rejects.toMatchObject({
      code: ErrorCode.BadRequest,
    });

    // Non-admin user cannot manage team settings
    await expect(service.getSettings(99, 500)).rejects.toMatchObject({
      code: ErrorCode.Forbidden,
    });

    // Team admin can manage team settings
    repo.teamAdmins.add("99:500");
    const teamSettings = await service.updateSettings(99, 500, {
      loyaltyEnabled: true,
      loyaltyRequiredStreak: 3,
      loyaltyDiscountType: NoShowDiscountType.PERCENT,
      loyaltyDiscountValue: 15,
    });
    expect(teamSettings.teamId).toBe(500);
    expect(teamSettings.loyaltyRequiredStreak).toBe(3);
  });

  it("runs vitest spy cleanly when no-show is undone via syncAfterNoShowUpdate", async () => {
    const repo = new InMemoryNoShowPolicyRepo();
    const upsertSpy = vi.spyOn(repo, "upsertStanding");
    const service = new NoShowPolicyService({
      repository: repo as unknown as NoShowPolicyRepository,
      now: () => NOW,
    });

    await service.updateSettings(1, null, {
      restrictionEnabled: true,
      restrictionNoShowThreshold: 2,
      restrictionDurationDays: 14,
    });

    const b1 = makePastBooking(1, 5, { email: "can@example.com", noShow: true });
    const b2 = makePastBooking(2, 1, { email: "can@example.com", noShow: true });
    repo.bookingsByScope.set("user:1", [b1, b2]);
    repo.bookingsByUid.set("uid-2", {
      id: 2,
      uid: "uid-2",
      scope: { type: "user", userId: 1 },
      timeZone: "Europe/Istanbul",
      smsReminderNumber: null,
      attendees: b2.attendees,
    });

    await service.syncAfterNoShowUpdate({
      bookingUid: "uid-2",
      attendees: [{ email: "can@example.com", noShow: true }],
    });
    expect(upsertSpy).toHaveBeenLastCalledWith(
      { type: "user", userId: 1 },
      expect.objectContaining({
        noShowCount: 2,
        restrictedUntil: expect.any(Date),
      })
    );

    // Undo no-show on b2
    b2.attendees[0].noShow = false;
    await service.syncAfterNoShowUpdate({
      bookingUid: "uid-2",
      attendees: [{ email: "can@example.com", noShow: false }],
    });
    expect(upsertSpy).toHaveBeenLastCalledWith(
      { type: "user", userId: 1 },
      expect.objectContaining({
        noShowCount: 1,
        restrictedUntil: null,
        consecutiveAttendedCount: 1,
      })
    );
  });
});
