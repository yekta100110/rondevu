import type { DashboardScope } from "@rondevu/features/dashboard/types";
import type { PrismaClient } from "@rondevu/prisma";
import { Prisma } from "@rondevu/prisma/client";
import { BookingStatus, MembershipRole } from "@rondevu/prisma/enums";
import { dashboardLedgerEntrySchema } from "@rondevu/prisma/zod-utils";
import { z } from "zod";
import type { LedgerEntryDto } from "../types";

const INACTIVE_STATUSES = [BookingStatus.CANCELLED, BookingStatus.REJECTED];

const homeBookingSelect = {
  id: true,
  uid: true,
  title: true,
  description: true,
  startTime: true,
  endTime: true,
  status: true,
  userId: true,
  noShowHost: true,
  eventTypeId: true,
  eventType: { select: { title: true, metadata: true } },
  attendees: {
    select: { id: true, name: true, email: true, phoneNumber: true, noShow: true },
    orderBy: { id: "asc" },
    take: 1,
  },
} satisfies Prisma.BookingSelect;

export type HomeBookingRow = Prisma.BookingGetPayload<{ select: typeof homeBookingSelect }>;

function scopeWhere(scope: DashboardScope): Prisma.BookingWhereInput {
  if (scope.eventTypeIds.length === 0) return { userId: scope.userId };
  return { OR: [{ userId: scope.userId }, { eventTypeId: { in: scope.eventTypeIds } }] };
}

const ledgerArraySchema = z.array(dashboardLedgerEntrySchema);

function normalizeLedgerEntries(raw: unknown): LedgerEntryDto[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const record = raw as Record<string, unknown>;
  const parsed = ledgerArraySchema.safeParse(record.dashboardLedger);
  if (!parsed.success) return [];
  return parsed.data.map((e) => ({
    id: e.id,
    kind: e.kind,
    status: e.status,
    amount: e.amount,
    title: e.title,
    note: e.note ?? null,
    dateKey: e.dateKey,
    occurredAt: e.occurredAt,
    settledAt: e.settledAt ?? null,
    settledDateKey: e.settledDateKey ?? null,
    bookingId: e.bookingId ?? null,
    bookingUid: e.bookingUid ?? null,
    clientName: e.clientName ?? null,
    clientPhone: e.clientPhone ?? null,
  }));
}

export class DashboardHomeRepository {
  constructor(private readonly prismaClient: PrismaClient) {}

  async findOwnedTeamEventTypeIds(userId: number): Promise<number[]> {
    const memberships = await this.prismaClient.membership.findMany({
      where: { userId, accepted: true, role: MembershipRole.OWNER },
      select: {
        team: { select: { eventTypes: { select: { id: true } } } },
      },
    });
    const ids: number[] = [];
    for (const m of memberships) {
      for (const et of m.team.eventTypes) {
        ids.push(et.id);
      }
    }
    return ids;
  }

  async existsInScope(scope: DashboardScope): Promise<boolean> {
    const row = await this.prismaClient.booking.findFirst({
      where: scopeWhere(scope),
      select: { id: true },
    });
    return row !== null;
  }

  async findBookingsInRange({
    scope,
    from,
    to,
    take,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
    take: number;
  }): Promise<HomeBookingRow[]> {
    return this.prismaClient.booking.findMany({
      where: {
        ...scopeWhere(scope),
        startTime: { gte: from, lt: to },
        status: { notIn: INACTIVE_STATUSES },
      },
      select: homeBookingSelect,
      orderBy: { startTime: "asc" },
      take,
    });
  }

  async findBookingInScopeById(scope: DashboardScope, bookingId: number): Promise<HomeBookingRow | null> {
    return this.prismaClient.booking.findFirst({
      where: {
        id: bookingId,
        ...scopeWhere(scope),
      },
      select: homeBookingSelect,
    });
  }

  async countActiveByAttendeeEmail({
    scope,
    emails,
    before,
  }: {
    scope: DashboardScope;
    emails: string[];
    before: Date;
  }): Promise<Map<string, number>> {
    if (emails.length === 0) return new Map();
    const rows = await this.prismaClient.attendee.groupBy({
      by: ["email"],
      where: {
        email: { in: emails },
        booking: { ...scopeWhere(scope), startTime: { lt: before }, status: { notIn: INACTIVE_STATUSES } },
      },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.email, r._count._all]));
  }

  async findScheduleAvailability({ userId, scheduleId }: { userId: number; scheduleId: number | null }) {
    return this.prismaClient.schedule.findFirst({
      where: scheduleId ? { id: scheduleId, userId } : { userId },
      orderBy: { id: "asc" },
      select: {
        timeZone: true,
        availability: { select: { days: true, startTime: true, endTime: true, date: true } },
      },
    });
  }

  async updateBookingNoShow({
    bookingId,
    attendeeId,
    noShow,
  }: {
    bookingId: number;
    attendeeId: number | null;
    noShow: boolean;
  }): Promise<void> {
    if (attendeeId !== null) {
      await this.prismaClient.$transaction([
        this.prismaClient.attendee.update({
          where: { id: attendeeId },
          data: { noShow },
          select: { id: true },
        }),
        this.prismaClient.booking.update({
          where: { id: bookingId },
          data: { noShowHost: noShow ? undefined : false },
          select: { id: true },
        }),
      ]);
      return;
    }

    await this.prismaClient.booking.update({
      where: { id: bookingId },
      data: { noShowHost: noShow },
      select: { id: true },
    });
  }

  async getUserLedger(userId: number): Promise<LedgerEntryDto[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    return normalizeLedgerEntries(user?.metadata);
  }

  async saveUserLedger(userId: number, entries: LedgerEntryDto[]): Promise<LedgerEntryDto[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    const baseMeta =
      user?.metadata && typeof user.metadata === "object" && !Array.isArray(user.metadata)
        ? (user.metadata as Record<string, unknown>)
        : {};

    const nextMeta: Prisma.InputJsonObject = {
      ...baseMeta,
      dashboardLedger: entries.map((e) => ({ ...e })),
    };

    await this.prismaClient.user.update({
      where: { id: userId },
      data: { metadata: nextMeta },
      select: { id: true },
    });

    return entries;
  }
}
