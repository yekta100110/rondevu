import type { PrismaClient } from "@rondevu/prisma";
import { Prisma } from "@rondevu/prisma/client";
import { BookingStatus } from "@rondevu/prisma/enums";

import type { BucketUnit, DashboardScope } from "../types";

const INACTIVE_STATUSES = [BookingStatus.CANCELLED, BookingStatus.REJECTED];

const bookingListSelect = {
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
    select: { name: true, email: true, phoneNumber: true, noShow: true },
    orderBy: { id: "asc" },
    take: 1,
  },
} satisfies Prisma.BookingSelect;

export type DashboardBookingRow = Prisma.BookingGetPayload<{ select: typeof bookingListSelect }>;

function scopeWhere(scope: DashboardScope): Prisma.BookingWhereInput {
  if (scope.eventTypeIds.length === 0) return { userId: scope.userId };
  return { OR: [{ userId: scope.userId }, { eventTypeId: { in: scope.eventTypeIds } }] };
}

function scopeSql(scope: DashboardScope): Prisma.Sql {
  if (scope.eventTypeIds.length === 0) return Prisma.sql`b."userId" = ${scope.userId}`;
  return Prisma.sql`(b."userId" = ${scope.userId} OR b."eventTypeId" IN (${Prisma.join(scope.eventTypeIds)}))`;
}

function localTime(timeZone: string): Prisma.Sql {
  return Prisma.sql`((b."startTime" AT TIME ZONE 'UTC') AT TIME ZONE ${timeZone})`;
}

const noShowSql = Prisma.sql`(b."noShowHost" IS TRUE OR EXISTS (
  SELECT 1 FROM "Attendee" a WHERE a."bookingId" = b."id" AND a."noShow" IS TRUE
))`;

const inactiveSql = Prisma.sql`b."status" IN ('cancelled', 'rejected')`;

export class DashboardRepository {
  constructor(private readonly prismaClient: PrismaClient) {}

  async findAcceptedMembershipsIncludeTeamEventTypes(userId: number) {
    return this.prismaClient.membership.findMany({
      where: { userId, accepted: true },
      select: {
        role: true,
        team: { select: { id: true, name: true, eventTypes: { select: { id: true } } } },
      },
    });
  }

  async existsInScope(scope: DashboardScope): Promise<boolean> {
    const row = await this.prismaClient.booking.findFirst({ where: scopeWhere(scope), select: { id: true } });
    return row !== null;
  }

  async findActiveInScope({
    scope,
    from,
    to,
    take,
  }: {
    scope: DashboardScope;
    from: Date;
    to?: Date;
    take: number;
  }): Promise<DashboardBookingRow[]> {
    return this.prismaClient.booking.findMany({
      where: {
        ...scopeWhere(scope),
        startTime: { gte: from, ...(to ? { lt: to } : {}) },
        status: { notIn: INACTIVE_STATUSES },
      },
      select: bookingListSelect,
      orderBy: { startTime: "asc" },
      take,
    });
  }

  /** Counts each attendee email's active bookings that start before `before`. */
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
    const schedule = await this.prismaClient.schedule.findFirst({
      where: scheduleId ? { id: scheduleId, userId } : { userId },
      orderBy: { id: "asc" },
      select: {
        timeZone: true,
        availability: { select: { days: true, startTime: true, endTime: true, date: true } },
      },
    });
    return schedule;
  }

  async sumActiveMinutesByLocalDay({
    scope,
    from,
    to,
    timeZone,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
    timeZone: string;
  }): Promise<{ day: string; minutes: number }[]> {
    const rows = await this.prismaClient.$queryRaw<{ day: string; minutes: number | Prisma.Decimal | null }[]>`
      SELECT to_char(${localTime(timeZone)}, 'YYYY-MM-DD') AS "day",
             SUM(EXTRACT(EPOCH FROM (b."endTime" - b."startTime")) / 60) AS "minutes"
      FROM "Booking" b
      WHERE ${scopeSql(scope)}
        AND b."startTime" >= ${from} AND b."startTime" < ${to}
        AND NOT ${inactiveSql}
      GROUP BY 1
    `;
    // EXTRACT(EPOCH ...) is numeric on PostgreSQL 16+, which Prisma returns as Decimal.
    return rows.map((r) => ({ day: r.day, minutes: Number(r.minutes ?? 0) }));
  }

  async aggregateByBucketAndEventType({
    scope,
    from,
    to,
    unit,
    timeZone,
    now,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
    unit: BucketUnit;
    timeZone: string;
    now: Date;
  }) {
    return this.prismaClient.$queryRaw<
      {
        bucket: string;
        eventTypeId: number | null;
        booked: number;
        cancelled: number;
        noShow: number;
        completed: number;
      }[]
    >`
      SELECT to_char(date_trunc(${unit}, x."local"), 'YYYY-MM-DD') AS "bucket",
             x."eventTypeId" AS "eventTypeId",
             COUNT(*) FILTER (WHERE NOT x."inactive")::int AS "booked",
             COUNT(*) FILTER (WHERE x."inactive")::int AS "cancelled",
             COUNT(*) FILTER (WHERE NOT x."inactive" AND x."noShow")::int AS "noShow",
             COUNT(*) FILTER (WHERE x."status" = 'accepted' AND x."endTime" <= ${now} AND NOT x."noShow")::int AS "completed"
      FROM (
        SELECT b."eventTypeId", b."status", b."endTime",
               ${localTime(timeZone)} AS "local",
               ${inactiveSql} AS "inactive",
               ${noShowSql} AS "noShow"
        FROM "Booking" b
        WHERE ${scopeSql(scope)}
          AND b."startTime" >= ${from} AND b."startTime" < ${to}
      ) x
      GROUP BY 1, 2
    `;
  }

  async countActiveByLocalWeekdayHour({
    scope,
    from,
    to,
    timeZone,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
    timeZone: string;
  }) {
    return this.prismaClient.$queryRaw<{ dow: number; hour: number; n: number }[]>`
      SELECT EXTRACT(ISODOW FROM ${localTime(timeZone)})::int AS "dow",
             EXTRACT(HOUR FROM ${localTime(timeZone)})::int AS "hour",
             COUNT(*)::int AS "n"
      FROM "Booking" b
      WHERE ${scopeSql(scope)}
        AND b."startTime" >= ${from} AND b."startTime" < ${to}
        AND NOT ${inactiveSql}
      GROUP BY 1, 2
    `;
  }

  /** Clients with an active booking in [from, to) and how many of them have two or more active bookings before `to`. */
  async countClientsWithRepeat({
    scope,
    from,
    to,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
  }): Promise<{ clients: number; repeat: number }> {
    const [row] = await this.prismaClient.$queryRaw<{ clients: number; repeat: number }[]>`
      SELECT COUNT(*)::int AS "clients", COUNT(*) FILTER (WHERE t."total" >= 2)::int AS "repeat"
      FROM (
        SELECT lower(a."email") AS "email",
               COUNT(*) AS "total",
               COUNT(*) FILTER (WHERE b."startTime" >= ${from}) AS "inPeriod"
        FROM "Booking" b
        JOIN "Attendee" a ON a."bookingId" = b."id"
        WHERE ${scopeSql(scope)}
          AND b."startTime" < ${to}
          AND NOT ${inactiveSql}
        GROUP BY 1
      ) t
      WHERE t."inPeriod" > 0
    `;
    return { clients: row?.clients ?? 0, repeat: row?.repeat ?? 0 };
  }

  async countActiveByEventTypeExcludingNoShow({
    scope,
    from,
    to,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
  }): Promise<{ eventTypeId: number | null; count: number }[]> {
    const rows = await this.prismaClient.booking.groupBy({
      by: ["eventTypeId"],
      where: {
        ...scopeWhere(scope),
        startTime: { gte: from, lt: to },
        status: { notIn: INACTIVE_STATUSES },
        NOT: [{ noShowHost: true }, { attendees: { some: { noShow: true } } }],
      },
      _count: { _all: true },
    });
    return rows.map((r) => ({ eventTypeId: r.eventTypeId, count: r._count._all }));
  }

  async countActiveByHost({
    eventTypeIds,
    from,
    to,
  }: {
    eventTypeIds: number[];
    from: Date;
    to: Date;
  }): Promise<{ userId: number; count: number }[]> {
    if (eventTypeIds.length === 0) return [];
    const rows = await this.prismaClient.booking.groupBy({
      by: ["userId"],
      where: {
        eventTypeId: { in: eventTypeIds },
        startTime: { gte: from, lt: to },
        status: { notIn: INACTIVE_STATUSES },
      },
      _count: { _all: true },
    });
    return rows.flatMap((r) => (r.userId === null ? [] : [{ userId: r.userId, count: r._count._all }]));
  }

  async findUserNamesByIds(ids: number[]) {
    if (ids.length === 0) return [];
    return this.prismaClient.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true, username: true },
    });
  }

  async findEventTypesByIds(ids: number[]) {
    if (ids.length === 0) return [];
    return this.prismaClient.eventType.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true, metadata: true },
    });
  }
}
