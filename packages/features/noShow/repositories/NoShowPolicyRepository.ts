import type { PrismaClient } from "@rondevu/prisma";
import type { Prisma } from "@rondevu/prisma/client";
import { MembershipRole, NoShowDiscountType } from "@rondevu/prisma/enums";
import type { CustomerIdentity, NoShowScope } from "../types";

const settingsSelect = {
  id: true,
  ownerUserId: true,
  teamId: true,
  loyaltyEnabled: true,
  loyaltyRequiredStreak: true,
  loyaltyDiscountType: true,
  loyaltyDiscountValue: true,
  restrictionEnabled: true,
  restrictionNoShowThreshold: true,
  restrictionDurationDays: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.NoShowPolicySettingsSelect;

const standingSelect = {
  id: true,
  ownerUserId: true,
  teamId: true,
  customerKey: true,
  customerPhone: true,
  customerEmail: true,
  customerName: true,
  consecutiveAttendedCount: true,
  noShowCount: true,
  totalNoShowCount: true,
  loyaltyEligible: true,
  restrictedUntil: true,
  restrictionTriggeredAt: true,
  restrictionLiftedAt: true,
  restrictionLiftedByUserId: true,
  restrictionLiftReason: true,
  lastNoShowAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CustomerNoShowStandingSelect;

const bookingForPolicySelect = {
  id: true,
  status: true,
  rescheduled: true,
  startTime: true,
  endTime: true,
  updatedAt: true,
  metadata: true,
  smsReminderNumber: true,
  attendees: {
    select: {
      id: true,
      email: true,
      phoneNumber: true,
      name: true,
      noShow: true,
    },
  },
} satisfies Prisma.BookingSelect;

export type NoShowSettingsRow = Prisma.NoShowPolicySettingsGetPayload<{
  select: typeof settingsSelect;
}>;

export type CustomerNoShowStandingRow = Prisma.CustomerNoShowStandingGetPayload<{
  select: typeof standingSelect;
}>;

export type BookingForPolicyRow = Prisma.BookingGetPayload<{
  select: typeof bookingForPolicySelect;
}>;

export interface EventTypeScopeAndPrice {
  eventTypeId: number;
  scope: NoShowScope;
  timeZone: string;
  eventTypeMetadata: unknown;
}

export interface BookingForNoShowSync {
  id: number;
  uid: string;
  scope: NoShowScope;
  timeZone: string;
  smsReminderNumber: string | null;
  attendees: Array<{
    id: number;
    email: string;
    phoneNumber: string | null;
    name: string;
    noShow: boolean | null;
  }>;
}

function scopeWhere(scope: NoShowScope): Prisma.CustomerNoShowStandingWhereInput {
  return scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId };
}

function phoneTailDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export class NoShowPolicyRepository {
  constructor(private readonly prismaClient: PrismaClient) {}

  async isTeamAdminOrOwner(userId: number, teamId: number): Promise<boolean> {
    const membership = await this.prismaClient.membership.findUnique({
      where: {
        userId_teamId: { userId, teamId },
      },
      select: {
        accepted: true,
        role: true,
      },
    });
    if (!membership || !membership.accepted) return false;
    return membership.role === MembershipRole.OWNER || membership.role === MembershipRole.ADMIN;
  }

  async findSettings(scope: NoShowScope): Promise<NoShowSettingsRow | null> {
    return this.prismaClient.noShowPolicySettings.findUnique({
      where: scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId },
      select: settingsSelect,
    });
  }

  async upsertSettings(
    scope: NoShowScope,
    data: {
      loyaltyEnabled?: boolean;
      loyaltyRequiredStreak?: number;
      loyaltyDiscountType?: NoShowDiscountType;
      loyaltyDiscountValue?: number;
      restrictionEnabled?: boolean;
      restrictionNoShowThreshold?: number;
      restrictionDurationDays?: number;
    }
  ): Promise<NoShowSettingsRow> {
    const baseDefaults = {
      loyaltyEnabled: data.loyaltyEnabled ?? false,
      loyaltyRequiredStreak: data.loyaltyRequiredStreak ?? 5,
      loyaltyDiscountType: data.loyaltyDiscountType ?? NoShowDiscountType.PERCENT,
      loyaltyDiscountValue: data.loyaltyDiscountValue ?? 10,
      restrictionEnabled: data.restrictionEnabled ?? false,
      restrictionNoShowThreshold: data.restrictionNoShowThreshold ?? 2,
      restrictionDurationDays: data.restrictionDurationDays ?? 14,
    };

    if (scope.type === "team") {
      return this.prismaClient.noShowPolicySettings.upsert({
        where: { teamId: scope.teamId },
        create: {
          teamId: scope.teamId,
          ...baseDefaults,
        },
        update: data,
        select: settingsSelect,
      });
    }

    return this.prismaClient.noShowPolicySettings.upsert({
      where: { ownerUserId: scope.userId },
      create: {
        ownerUserId: scope.userId,
        ...baseDefaults,
      },
      update: data,
      select: settingsSelect,
    });
  }

  async findStandingById(id: number): Promise<CustomerNoShowStandingRow | null> {
    return this.prismaClient.customerNoShowStanding.findUnique({
      where: { id },
      select: standingSelect,
    });
  }

  async findStandingByCustomer(
    scope: NoShowScope,
    identity: CustomerIdentity
  ): Promise<CustomerNoShowStandingRow | null> {
    const orConditions: Prisma.CustomerNoShowStandingWhereInput[] = [{ customerKey: identity.customerKey }];
    if (identity.phone) {
      orConditions.push({ customerPhone: identity.phone });
    }
    if (identity.email) {
      orConditions.push({ customerEmail: identity.email });
    }

    return this.prismaClient.customerNoShowStanding.findFirst({
      where: {
        ...scopeWhere(scope),
        OR: orConditions,
      },
      orderBy: { updatedAt: "desc" },
      select: standingSelect,
    });
  }

  async upsertStanding(
    scope: NoShowScope,
    data: {
      customerKey: string;
      customerPhone: string | null;
      customerEmail: string | null;
      customerName: string | null;
      consecutiveAttendedCount: number;
      noShowCount: number;
      totalNoShowCount: number;
      loyaltyEligible: boolean;
      restrictedUntil: Date | null;
      restrictionTriggeredAt: Date | null;
      lastNoShowAt: Date | null;
    }
  ): Promise<CustomerNoShowStandingRow> {
    if (scope.type === "team") {
      return this.prismaClient.customerNoShowStanding.upsert({
        where: {
          teamId_customerKey: {
            teamId: scope.teamId,
            customerKey: data.customerKey,
          },
        },
        create: {
          teamId: scope.teamId,
          ...data,
        },
        update: {
          customerPhone: data.customerPhone,
          customerEmail: data.customerEmail,
          ...(data.customerName ? { customerName: data.customerName } : {}),
          consecutiveAttendedCount: data.consecutiveAttendedCount,
          noShowCount: data.noShowCount,
          totalNoShowCount: data.totalNoShowCount,
          loyaltyEligible: data.loyaltyEligible,
          restrictedUntil: data.restrictedUntil,
          restrictionTriggeredAt: data.restrictionTriggeredAt,
          lastNoShowAt: data.lastNoShowAt,
        },
        select: standingSelect,
      });
    }

    return this.prismaClient.customerNoShowStanding.upsert({
      where: {
        ownerUserId_customerKey: {
          ownerUserId: scope.userId,
          customerKey: data.customerKey,
        },
      },
      create: {
        ownerUserId: scope.userId,
        ...data,
      },
      update: {
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail,
        ...(data.customerName ? { customerName: data.customerName } : {}),
        consecutiveAttendedCount: data.consecutiveAttendedCount,
        noShowCount: data.noShowCount,
        totalNoShowCount: data.totalNoShowCount,
        loyaltyEligible: data.loyaltyEligible,
        restrictedUntil: data.restrictedUntil,
        restrictionTriggeredAt: data.restrictionTriggeredAt,
        lastNoShowAt: data.lastNoShowAt,
      },
      select: standingSelect,
    });
  }

  async listStandings(
    scope: NoShowScope,
    options: { includeLiftedOrExpired: boolean; now: Date }
  ): Promise<CustomerNoShowStandingRow[]> {
    const where: Prisma.CustomerNoShowStandingWhereInput = {
      ...scopeWhere(scope),
      ...(options.includeLiftedOrExpired
        ? {
            OR: [
              { restrictedUntil: { not: null } },
              { restrictionLiftedAt: { not: null } },
              { totalNoShowCount: { gt: 0 } },
            ],
          }
        : {
            restrictedUntil: { gt: options.now },
          }),
    };

    return this.prismaClient.customerNoShowStanding.findMany({
      where,
      orderBy: [{ restrictedUntil: "desc" }, { updatedAt: "desc" }],
      take: 200,
      select: standingSelect,
    });
  }

  async liftStandingRestriction(
    id: number,
    data: {
      liftedAt: Date;
      liftedByUserId: number;
      reason: string | null;
    }
  ): Promise<CustomerNoShowStandingRow> {
    return this.prismaClient.customerNoShowStanding.update({
      where: { id },
      data: {
        restrictedUntil: null,
        restrictionTriggeredAt: null,
        noShowCount: 0,
        restrictionLiftedAt: data.liftedAt,
        restrictionLiftedByUserId: data.liftedByUserId,
        restrictionLiftReason: data.reason,
      },
      select: standingSelect,
    });
  }

  async findEventTypeScopeAndPrice(eventTypeId: number): Promise<EventTypeScopeAndPrice | null> {
    const eventType = await this.prismaClient.eventType.findUnique({
      where: { id: eventTypeId },
      select: {
        id: true,
        userId: true,
        teamId: true,
        metadata: true,
        owner: {
          select: { id: true, timeZone: true },
        },
        team: {
          select: {
            id: true,
            members: {
              where: { role: MembershipRole.OWNER, accepted: true },
              select: { user: { select: { timeZone: true } } },
              take: 1,
            },
          },
        },
      },
    });

    if (!eventType) return null;

    if (eventType.teamId) {
      return {
        eventTypeId: eventType.id,
        scope: { type: "team", teamId: eventType.teamId },
        timeZone: eventType.team?.members[0]?.user.timeZone || "Europe/Istanbul",
        eventTypeMetadata: eventType.metadata,
      };
    }

    const ownerUserId = eventType.userId ?? eventType.owner?.id ?? null;
    if (!ownerUserId) return null;

    return {
      eventTypeId: eventType.id,
      scope: { type: "user", userId: ownerUserId },
      timeZone: eventType.owner?.timeZone || "Europe/Istanbul",
      eventTypeMetadata: eventType.metadata,
    };
  }

  async findBookingForNoShowSync(bookingUid: string): Promise<BookingForNoShowSync | null> {
    const booking = await this.prismaClient.booking.findUnique({
      where: { uid: bookingUid },
      select: {
        id: true,
        uid: true,
        userId: true,
        smsReminderNumber: true,
        user: { select: { timeZone: true } },
        eventType: {
          select: {
            userId: true,
            teamId: true,
            owner: { select: { timeZone: true } },
            team: {
              select: {
                members: {
                  where: { role: MembershipRole.OWNER, accepted: true },
                  select: { user: { select: { timeZone: true } } },
                  take: 1,
                },
              },
            },
          },
        },
        attendees: {
          select: {
            id: true,
            email: true,
            phoneNumber: true,
            name: true,
            noShow: true,
          },
        },
      },
    });

    if (!booking) return null;

    if (booking.eventType?.teamId) {
      return {
        id: booking.id,
        uid: booking.uid,
        scope: { type: "team", teamId: booking.eventType.teamId },
        timeZone:
          booking.eventType.team?.members[0]?.user.timeZone || booking.user?.timeZone || "Europe/Istanbul",
        smsReminderNumber: booking.smsReminderNumber,
        attendees: booking.attendees,
      };
    }

    const ownerUserId = booking.eventType?.userId ?? booking.userId ?? null;
    if (!ownerUserId) return null;

    return {
      id: booking.id,
      uid: booking.uid,
      scope: { type: "user", userId: ownerUserId },
      timeZone: booking.eventType?.owner?.timeZone || booking.user?.timeZone || "Europe/Istanbul",
      smsReminderNumber: booking.smsReminderNumber,
      attendees: booking.attendees,
    };
  }

  async findCustomerBookingsInScope(
    scope: NoShowScope,
    identity: CustomerIdentity
  ): Promise<BookingForPolicyRow[]> {
    const scopeFilter: Prisma.BookingWhereInput =
      scope.type === "team"
        ? { eventType: { teamId: scope.teamId } }
        : {
            OR: [
              { userId: scope.userId, eventTypeId: null },
              { userId: scope.userId, eventType: { teamId: null } },
              { eventType: { userId: scope.userId, teamId: null } },
            ],
          };

    const contactFilters: Prisma.BookingWhereInput[] = [];
    if (identity.email) {
      contactFilters.push({
        attendees: {
          some: { email: { equals: identity.email, mode: "insensitive" } },
        },
      });
    }
    if (identity.phone) {
      const tail = phoneTailDigits(identity.phone);
      if (tail) {
        contactFilters.push(
          { attendees: { some: { phoneNumber: { contains: tail } } } },
          { attendees: { some: { email: { contains: tail } } } },
          { smsReminderNumber: { contains: tail } }
        );
      }
    }

    if (contactFilters.length === 0) return [];

    return this.prismaClient.booking.findMany({
      where: {
        AND: [scopeFilter, { OR: contactFilters }],
      },
      orderBy: [{ endTime: "asc" }, { id: "asc" }],
      take: 1000,
      select: bookingForPolicySelect,
    });
  }
}
