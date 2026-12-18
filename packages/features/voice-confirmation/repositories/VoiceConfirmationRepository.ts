import type { PrismaClient } from "@rondevu/prisma";
import type { Prisma } from "@rondevu/prisma/client";
import { BookingStatus, MembershipRole, type VoiceConfirmationStatus } from "@rondevu/prisma/enums";

const settingsSelect = {
  id: true,
  ownerUserId: true,
  teamId: true,
  enabled: true,
  scheduleMode: true,
  hoursBefore: true,
  fixedTimeHHMM: true,
  skipTrustedPhones: true,
  maxRetries: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.VoiceConfirmationSettingsSelect;

const trustedPhoneSelect = {
  id: true,
  userId: true,
  teamId: true,
  phone: true,
  label: true,
  note: true,
  createdAt: true,
} satisfies Prisma.TrustedPhoneSelect;

const voiceCallSelect = {
  id: true,
  bookingId: true,
  phone: true,
  status: true,
  twilioCallSid: true,
  digitPressed: true,
  attempts: true,
  scheduledFor: true,
  calledAt: true,
  respondedAt: true,
  lastError: true,
  createdAt: true,
} satisfies Prisma.VoiceConfirmationCallSelect;

export type VoiceSettingsRow = Prisma.VoiceConfirmationSettingsGetPayload<{
  select: typeof settingsSelect;
}>;
export type TrustedPhoneRow = Prisma.TrustedPhoneGetPayload<{ select: typeof trustedPhoneSelect }>;
export type VoiceCallRow = Prisma.VoiceConfirmationCallGetPayload<{ select: typeof voiceCallSelect }>;

export type VoiceScope = { type: "team"; teamId: number } | { type: "user"; userId: number };

export class VoiceConfirmationRepository {
  constructor(private readonly prismaClient: PrismaClient) {}

  async findSettings(scope: VoiceScope): Promise<VoiceSettingsRow | null> {
    return this.prismaClient.voiceConfirmationSettings.findUnique({
      where: scope.type === "team" ? { teamId: scope.teamId } : { ownerUserId: scope.userId },
      select: settingsSelect,
    });
  }

  async upsertSettings(
    scope: VoiceScope,
    data: {
      enabled?: boolean;
      scheduleMode?: "HOURS_BEFORE" | "FIXED_TIME_ON_DAY";
      hoursBefore?: number;
      fixedTimeHHMM?: string;
      skipTrustedPhones?: boolean;
      maxRetries?: number;
    }
  ): Promise<VoiceSettingsRow> {
    if (scope.type === "team") {
      return this.prismaClient.voiceConfirmationSettings.upsert({
        where: { teamId: scope.teamId },
        create: {
          teamId: scope.teamId,
          enabled: data.enabled ?? false,
          scheduleMode: data.scheduleMode ?? "HOURS_BEFORE",
          hoursBefore: data.hoursBefore ?? 3,
          fixedTimeHHMM: data.fixedTimeHHMM ?? "09:00",
          skipTrustedPhones: data.skipTrustedPhones ?? true,
          maxRetries: data.maxRetries ?? 2,
        },
        update: data,
        select: settingsSelect,
      });
    }

    return this.prismaClient.voiceConfirmationSettings.upsert({
      where: { ownerUserId: scope.userId },
      create: {
        ownerUserId: scope.userId,
        enabled: data.enabled ?? false,
        scheduleMode: data.scheduleMode ?? "HOURS_BEFORE",
        hoursBefore: data.hoursBefore ?? 3,
        fixedTimeHHMM: data.fixedTimeHHMM ?? "09:00",
        skipTrustedPhones: data.skipTrustedPhones ?? true,
        maxRetries: data.maxRetries ?? 2,
      },
      update: data,
      select: settingsSelect,
    });
  }

  async findEnabledSettings() {
    return this.prismaClient.voiceConfirmationSettings.findMany({
      where: { enabled: true },
      select: {
        ...settingsSelect,
        ownerUser: {
          select: { id: true, name: true, username: true, timeZone: true },
        },
        team: {
          select: {
            id: true,
            name: true,
            timeZone: true,
            eventTypes: { select: { id: true } },
            members: {
              where: { accepted: true },
              select: { userId: true },
            },
          },
        },
      },
    });
  }

  async listTrustedPhones(scope: VoiceScope): Promise<TrustedPhoneRow[]> {
    return this.prismaClient.trustedPhone.findMany({
      where: scope.type === "team" ? { teamId: scope.teamId } : { userId: scope.userId },
      select: trustedPhoneSelect,
      orderBy: { createdAt: "desc" },
    });
  }

  async findTrustedPhoneSet(scope: VoiceScope): Promise<Set<string>> {
    const rows = await this.prismaClient.trustedPhone.findMany({
      where: scope.type === "team" ? { teamId: scope.teamId } : { userId: scope.userId },
      select: { phone: true },
    });
    return new Set(rows.map((r) => r.phone));
  }

  async upsertTrustedPhone(
    scope: VoiceScope,
    input: { phone: string; label?: string | null; note?: string | null }
  ): Promise<TrustedPhoneRow> {
    if (scope.type === "team") {
      return this.prismaClient.trustedPhone.upsert({
        where: { teamId_phone: { teamId: scope.teamId, phone: input.phone } },
        create: {
          teamId: scope.teamId,
          phone: input.phone,
          label: input.label ?? null,
          note: input.note ?? null,
        },
        update: {
          ...(input.label !== undefined ? { label: input.label } : {}),
          ...(input.note !== undefined ? { note: input.note } : {}),
        },
        select: trustedPhoneSelect,
      });
    }

    return this.prismaClient.trustedPhone.upsert({
      where: { userId_phone: { userId: scope.userId, phone: input.phone } },
      create: {
        userId: scope.userId,
        phone: input.phone,
        label: input.label ?? null,
        note: input.note ?? null,
      },
      update: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
      select: trustedPhoneSelect,
    });
  }

  async deleteTrustedPhone(scope: VoiceScope, identifier: { id?: number; phone?: string }): Promise<number> {
    const where: Prisma.TrustedPhoneWhereInput = {
      ...(scope.type === "team" ? { teamId: scope.teamId } : { userId: scope.userId }),
      ...(identifier.id !== undefined ? { id: identifier.id } : {}),
      ...(identifier.phone !== undefined ? { phone: identifier.phone } : {}),
    };
    const res = await this.prismaClient.trustedPhone.deleteMany({ where });
    return res.count;
  }

  async findUpcomingBookingsForUser(userId: number, from: Date, to: Date) {
    return this.prismaClient.booking.findMany({
      where: {
        userId,
        startTime: { gte: from, lte: to },
        status: { in: [BookingStatus.ACCEPTED, BookingStatus.PENDING] },
      },
      select: {
        id: true,
        uid: true,
        title: true,
        startTime: true,
        endTime: true,
        status: true,
        userId: true,
        smsReminderNumber: true,
        eventType: { select: { id: true, title: true, teamId: true } },
        user: { select: { id: true, name: true, username: true, timeZone: true } },
        attendees: {
          select: { name: true, email: true, phoneNumber: true },
          orderBy: { id: "asc" },
          take: 1,
        },
        voiceConfirmationCalls: {
          select: voiceCallSelect,
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
  }

  async findUpcomingBookingsForTeam(
    teamEventTypeIds: number[],
    memberUserIds: number[],
    from: Date,
    to: Date
  ) {
    const orFilters: Prisma.BookingWhereInput[] = [];
    if (teamEventTypeIds.length > 0) {
      orFilters.push({ eventTypeId: { in: teamEventTypeIds } });
    }
    if (memberUserIds.length > 0) {
      orFilters.push({ userId: { in: memberUserIds } });
    }
    if (orFilters.length === 0) return [];

    return this.prismaClient.booking.findMany({
      where: {
        OR: orFilters,
        startTime: { gte: from, lte: to },
        status: { in: [BookingStatus.ACCEPTED, BookingStatus.PENDING] },
      },
      select: {
        id: true,
        uid: true,
        title: true,
        startTime: true,
        endTime: true,
        status: true,
        userId: true,
        smsReminderNumber: true,
        eventType: { select: { id: true, title: true, teamId: true } },
        user: { select: { id: true, name: true, username: true, timeZone: true } },
        attendees: {
          select: { name: true, email: true, phoneNumber: true },
          orderBy: { id: "asc" },
          take: 1,
        },
        voiceConfirmationCalls: {
          select: voiceCallSelect,
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
  }

  async findBookingForVoiceAction(bookingId: number) {
    return this.prismaClient.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        uid: true,
        title: true,
        startTime: true,
        endTime: true,
        status: true,
        userId: true,
        smsReminderNumber: true,
        eventType: {
          select: {
            id: true,
            title: true,
            teamId: true,
            team: { select: { id: true, name: true, timeZone: true } },
          },
        },
        user: {
          select: { id: true, name: true, username: true, timeZone: true },
        },
        attendees: {
          select: { name: true, email: true, phoneNumber: true },
          orderBy: { id: "asc" },
          take: 1,
        },
        voiceConfirmationCalls: {
          select: voiceCallSelect,
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
  }

  async findVoiceCallById(callId: number) {
    return this.prismaClient.voiceConfirmationCall.findUnique({
      where: { id: callId },
      select: {
        ...voiceCallSelect,
        booking: {
          select: {
            id: true,
            uid: true,
            title: true,
            startTime: true,
            status: true,
            userId: true,
            eventType: {
              select: {
                title: true,
                team: { select: { name: true, timeZone: true } },
              },
            },
            user: {
              select: { id: true, name: true, username: true, timeZone: true },
            },
            attendees: {
              select: { name: true, phoneNumber: true },
              orderBy: { id: "asc" },
              take: 1,
            },
          },
        },
      },
    });
  }

  async findVoiceCallBySid(twilioCallSid: string) {
    return this.prismaClient.voiceConfirmationCall.findUnique({
      where: { twilioCallSid },
      select: {
        ...voiceCallSelect,
        booking: {
          select: {
            id: true,
            uid: true,
            title: true,
            startTime: true,
            status: true,
            userId: true,
            eventType: {
              select: {
                title: true,
                team: { select: { name: true, timeZone: true } },
              },
            },
            user: {
              select: { id: true, name: true, username: true, timeZone: true },
            },
            attendees: {
              select: { name: true, phoneNumber: true },
              orderBy: { id: "asc" },
              take: 1,
            },
          },
        },
      },
    });
  }

  async createVoiceCall(data: {
    bookingId: number;
    phone: string;
    status: VoiceConfirmationStatus;
    twilioCallSid?: string | null;
    attempts: number;
    scheduledFor: Date;
    calledAt?: Date | null;
    respondedAt?: Date | null;
    lastError?: string | null;
  }): Promise<VoiceCallRow> {
    return this.prismaClient.voiceConfirmationCall.create({
      data: {
        bookingId: data.bookingId,
        phone: data.phone,
        status: data.status,
        twilioCallSid: data.twilioCallSid ?? null,
        attempts: data.attempts,
        scheduledFor: data.scheduledFor,
        calledAt: data.calledAt ?? null,
        respondedAt: data.respondedAt ?? null,
        lastError: data.lastError ?? null,
      },
      select: voiceCallSelect,
    });
  }

  async updateVoiceCall(
    id: number,
    data: {
      status?: VoiceConfirmationStatus;
      twilioCallSid?: string | null;
      digitPressed?: string | null;
      attempts?: number;
      calledAt?: Date | null;
      respondedAt?: Date | null;
      lastError?: string | null;
    }
  ): Promise<VoiceCallRow> {
    return this.prismaClient.voiceConfirmationCall.update({
      where: { id },
      data,
      select: voiceCallSelect,
    });
  }

  async markBookingAccepted(bookingId: number): Promise<void> {
    await this.prismaClient.booking.update({
      where: { id: bookingId },
      data: { status: BookingStatus.ACCEPTED },
      select: { id: true },
    });
  }

  async findTeamWithMembersForOwner(userId: number, teamId?: number) {
    const membership = await this.prismaClient.membership.findFirst({
      where: {
        userId,
        ...(teamId ? { teamId } : {}),
        accepted: true,
        role: { in: [MembershipRole.OWNER, MembershipRole.ADMIN] },
        team: { isOrganization: false },
      },
      orderBy: { teamId: "asc" },
      select: {
        teamId: true,
        role: true,
        team: {
          select: {
            id: true,
            name: true,
            timeZone: true,
            eventTypes: { select: { id: true } },
            members: {
              where: { accepted: true },
              orderBy: { id: "asc" },
              select: {
                role: true,
                user: {
                  select: {
                    id: true,
                    name: true,
                    username: true,
                    email: true,
                    avatarUrl: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    return membership;
  }

  async findTeamBookingsForDay(teamEventTypeIds: number[], memberUserIds: number[], from: Date, to: Date) {
    const orFilters: Prisma.BookingWhereInput[] = [];
    if (teamEventTypeIds.length > 0) {
      orFilters.push({ eventTypeId: { in: teamEventTypeIds } });
    }
    if (memberUserIds.length > 0) {
      orFilters.push({ userId: { in: memberUserIds } });
    }
    if (orFilters.length === 0) return [];

    return this.prismaClient.booking.findMany({
      where: {
        OR: orFilters,
        startTime: { gte: from, lt: to },
      },
      orderBy: { startTime: "asc" },
      select: {
        id: true,
        uid: true,
        title: true,
        startTime: true,
        endTime: true,
        status: true,
        userId: true,
        smsReminderNumber: true,
        eventType: { select: { id: true, title: true } },
        attendees: {
          select: { name: true, email: true, phoneNumber: true },
          orderBy: { id: "asc" },
          take: 1,
        },
        voiceConfirmationCalls: {
          select: voiceCallSelect,
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });
  }

  async findUserTeamMembershipRole(userId: number, teamId: number) {
    return this.prismaClient.membership.findFirst({
      where: { userId, teamId, accepted: true, team: { isOrganization: false } },
      select: { role: true, teamId: true },
    });
  }

  async aggregateVoiceCallsByBookingIds(bookingIds: number[]): Promise<VoiceCallRow[]> {
    if (bookingIds.length === 0) return [];
    return this.prismaClient.voiceConfirmationCall.findMany({
      where: { bookingId: { in: bookingIds } },
      select: voiceCallSelect,
      orderBy: { createdAt: "desc" },
    });
  }

  async aggregateVoiceCallsForScope(params: {
    userId: number;
    eventTypeIds: number[];
    from: Date;
    to: Date;
  }): Promise<{ bookingId: number; status: VoiceConfirmationStatus; createdAt: Date }[]> {
    const bookingWhere: Prisma.BookingWhereInput =
      params.eventTypeIds.length === 0
        ? { userId: params.userId, startTime: { gte: params.from, lt: params.to } }
        : {
            OR: [{ userId: params.userId }, { eventTypeId: { in: params.eventTypeIds } }],
            startTime: { gte: params.from, lt: params.to },
          };

    return this.prismaClient.voiceConfirmationCall.findMany({
      where: { booking: bookingWhere },
      select: { bookingId: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
    });
  }

  async findAcceptedMembershipsEventTypeIds(userId: number) {
    return this.prismaClient.membership.findMany({
      where: { userId, accepted: true },
      select: {
        role: true,
        team: { select: { id: true, eventTypes: { select: { id: true } } } },
      },
    });
  }

  async findBookingsForRevenueEnrichment(params: {
    userId: number;
    eventTypeIds: number[];
    from: Date;
    to: Date;
  }) {
    const where: Prisma.BookingWhereInput =
      params.eventTypeIds.length === 0
        ? {
            userId: params.userId,
            startTime: { gte: params.from, lt: params.to },
            status: { notIn: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
          }
        : {
            OR: [{ userId: params.userId }, { eventTypeId: { in: params.eventTypeIds } }],
            startTime: { gte: params.from, lt: params.to },
            status: { notIn: [BookingStatus.CANCELLED, BookingStatus.REJECTED] },
          };

    return this.prismaClient.booking.findMany({
      where,
      select: {
        id: true,
        userId: true,
        status: true,
        endTime: true,
        noShowHost: true,
        eventType: { select: { metadata: true } },
        attendees: { select: { noShow: true }, take: 1 },
        user: { select: { id: true, name: true, username: true } },
      },
    });
  }
}
