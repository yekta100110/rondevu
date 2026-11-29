import { MembershipRole } from "@rondevu/prisma/enums";

import {
  type AvailabilityRule,
  bookingDisplayStatus,
  buildHeatmap,
  cappedPercent,
  priceFromMetadata,
  rateOneDecimal,
  resolveDayWindow,
  resolveStatsWindow,
  summarizeBuckets,
  workingIntervalsFor,
} from "../lib/dashboardMath";
import { localMinuteOfDay } from "../lib/viewUtils";
import type { DashboardBookingRow, DashboardRepository } from "../repositories/DashboardRepository";
import type {
  DashboardBookingDto,
  DashboardScope,
  DashboardStatsDto,
  DashboardTodayDto,
  StatsRange,
  WeekDayOccupancyDto,
} from "../types";

export interface IDashboardServiceDeps {
  dashboardRepository: DashboardRepository;
}

export type DashboardViewer = {
  id: number;
  timeZone: string;
  username: string | null;
  defaultScheduleId: number | null;
};

const DEFAULT_WINDOW = { start: 9 * 60, end: 18 * 60 };
const UPCOMING_LIMIT = 8;
const TODAY_LIMIT = 200;

function minuteOfDay(time: Date): number {
  return time.getUTCHours() * 60 + time.getUTCMinutes();
}

function dateKeyOf(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

export class DashboardService {
  constructor(private readonly deps: IDashboardServiceDeps) {}

  /** Own bookings plus bookings of team event types the viewer owns. Staff breakdown uses every accepted team. */
  private async resolveScopes(userId: number) {
    const memberships = await this.deps.dashboardRepository.findAcceptedMembershipsIncludeTeamEventTypes(userId);
    const ownedEventTypeIds: number[] = [];
    const teamEventTypeIds: number[] = [];
    for (const m of memberships) {
      const ids = m.team.eventTypes.map((e) => e.id);
      teamEventTypeIds.push(...ids);
      if (m.role === MembershipRole.OWNER) ownedEventTypeIds.push(...ids);
    }
    return {
      scope: { userId, eventTypeIds: ownedEventTypeIds } satisfies DashboardScope,
      ownScope: { userId, eventTypeIds: [] } satisfies DashboardScope,
      teamEventTypeIds,
      hasTeam: memberships.length > 0,
    };
  }

  private async loadAvailabilityRules(viewer: DashboardViewer): Promise<AvailabilityRule[]> {
    const schedule = await this.deps.dashboardRepository.findScheduleAvailability({
      userId: viewer.id,
      scheduleId: viewer.defaultScheduleId,
    });
    if (!schedule) return [];
    return schedule.availability.map((a) => ({
      days: a.days,
      startMinute: minuteOfDay(a.startTime),
      endMinute: minuteOfDay(a.endTime),
      dateKey: dateKeyOf(a.date),
    }));
  }

  private toBookingDto(
    row: DashboardBookingRow,
    ctx: { now: Date; viewerId: number; visits: Map<string, number>; timeZone: string }
  ): DashboardBookingDto {
    const attendee = row.attendees[0];
    const noShow = row.noShowHost === true || attendee?.noShow === true;
    return {
      id: row.id,
      uid: row.uid,
      start: row.startTime.toISOString(),
      end: row.endTime.toISOString(),
      startMinute: localMinuteOfDay(row.startTime, ctx.timeZone),
      durationMinutes: Math.max(0, Math.round((row.endTime.getTime() - row.startTime.getTime()) / 60000)),
      status: row.status,
      displayStatus: bookingDisplayStatus({ status: row.status, endTime: row.endTime, noShow }, ctx.now),
      clientName: attendee?.name ?? null,
      clientEmail: attendee?.email ?? null,
      clientPhone: attendee?.phoneNumber ?? null,
      service: row.eventType?.title ?? row.title,
      price: row.eventType ? priceFromMetadata(row.eventType.metadata, ctx.now) : null,
      visits: attendee ? (ctx.visits.get(attendee.email) ?? 1) : 1,
      note: row.description,
      isOwn: row.userId === ctx.viewerId,
    };
  }

  async getToday(viewer: DashboardViewer, now: Date = new Date()): Promise<DashboardTodayDto> {
    const repo = this.deps.dashboardRepository;
    const tz = viewer.timeZone;
    const day = resolveDayWindow(now, tz);
    const { scope, ownScope } = await this.resolveScopes(viewer.id);

    const [rules, todayRows, upcomingRows, weekMinutes, monthCounts, hasAnyBooking] = await Promise.all([
      this.loadAvailabilityRules(viewer),
      repo.findActiveInScope({ scope, from: day.dayStart, to: day.dayEnd, take: TODAY_LIMIT }),
      repo.findActiveInScope({ scope, from: now, take: UPCOMING_LIMIT }),
      repo.sumActiveMinutesByLocalDay({ scope: ownScope, from: day.prevWeekStart, to: day.weekEnd, timeZone: tz }),
      repo.countActiveByEventTypeExcludingNoShow({ scope, from: day.monthStart, to: day.monthEnd }),
      repo.existsInScope(scope),
    ]);

    const emails = Array.from(
      new Set([...todayRows, ...upcomingRows].flatMap((r) => r.attendees.map((a) => a.email)))
    );
    const eventTypeIds = Array.from(
      new Set(monthCounts.flatMap((m) => (m.eventTypeId === null ? [] : [m.eventTypeId])))
    );
    const [visits, monthEventTypes] = await Promise.all([
      repo.countActiveByAttendeeEmail({ scope, emails, before: day.dayEnd }),
      repo.findEventTypesByIds(eventTypeIds),
    ]);

    const dtoCtx = { now, viewerId: viewer.id, visits, timeZone: tz };
    const bookings = todayRows.map((r) => this.toBookingDto(r, dtoCtx));
    const upcoming = upcomingRows.map((r) => this.toBookingDto(r, dtoCtx));

    const workingIntervals = workingIntervalsFor(rules, day.dateKey);
    const workingMinutes = workingIntervals.reduce((acc, i) => acc + (i.end - i.start), 0);

    const minutesByDay = new Map(weekMinutes.map((w) => [w.day, w.minutes]));
    const days: WeekDayOccupancyDto[] = day.weekKeys.map((dateKey) => {
      const working = workingIntervalsFor(rules, dateKey).reduce((acc, i) => acc + (i.end - i.start), 0);
      const booked = Math.round(minutesByDay.get(dateKey) ?? 0);
      return { dateKey, bookedMinutes: booked, workingMinutes: working, percent: cappedPercent(booked, working) };
    });
    const prevWeekKeys = day.weekKeys.map((k) => shiftKey(k, -7));
    const prevWorking = prevWeekKeys.reduce(
      (acc, k) => acc + workingIntervalsFor(rules, k).reduce((s, i) => s + (i.end - i.start), 0),
      0
    );
    const prevBooked = prevWeekKeys.reduce((acc, k) => acc + (minutesByDay.get(k) ?? 0), 0);

    const bookedMinutesToday = Math.round(minutesByDay.get(day.dateKey) ?? 0);

    const priceById = new Map(monthEventTypes.map((e) => [e.id, priceFromMetadata(e.metadata, now)]));
    const month = monthCounts.reduce(
      (acc, m) => ({
        count: acc.count + m.count,
        revenue: acc.revenue + (m.eventTypeId !== null ? (priceById.get(m.eventTypeId) ?? 0) : 0) * m.count,
      }),
      { count: 0, revenue: 0 }
    );

    return {
      timeZone: tz,
      username: viewer.username,
      hasAnyBooking,
      now: now.toISOString(),
      nowMinute: day.nowMinute,
      dateKey: day.dateKey,
      window: timelineWindow(workingIntervals, bookings),
      workingIntervals,
      today: {
        count: bookings.length,
        completed: bookings.filter((b) => b.displayStatus === "completed").length,
        bookedMinutes: bookedMinutesToday,
        workingMinutes,
        percentOfDay: cappedPercent(bookedMinutesToday, workingMinutes),
      },
      week: {
        days,
        percent: cappedPercent(
          days.reduce((a, d) => a + d.bookedMinutes, 0),
          days.reduce((a, d) => a + d.workingMinutes, 0)
        ),
        previousPercent: cappedPercent(prevBooked, prevWorking),
      },
      month,
      bookings,
      upcoming,
    };
  }

  async getStats(viewer: DashboardViewer, range: StatsRange, now: Date = new Date()): Promise<DashboardStatsDto> {
    const repo = this.deps.dashboardRepository;
    const tz = viewer.timeZone;
    const w = resolveStatsWindow(range, now, tz);
    const { scope, teamEventTypeIds, hasTeam } = await this.resolveScopes(viewer.id);

    const [rows, prevRows, heatRows, clients, prevClients, staffRows] = await Promise.all([
      repo.aggregateByBucketAndEventType({ scope, from: w.from, to: w.to, unit: w.unit, timeZone: tz, now }),
      repo.aggregateByBucketAndEventType({ scope, from: w.prevFrom, to: w.prevTo, unit: w.unit, timeZone: tz, now }),
      repo.countActiveByLocalWeekdayHour({ scope, from: w.from, to: w.to, timeZone: tz }),
      repo.countClientsWithRepeat({ scope, from: w.from, to: w.to }),
      repo.countClientsWithRepeat({ scope, from: w.prevFrom, to: w.prevTo }),
      hasTeam ? repo.countActiveByHost({ eventTypeIds: teamEventTypeIds, from: w.from, to: w.to }) : Promise.resolve(null),
    ]);

    const eventTypeIds = Array.from(
      new Set([...rows, ...prevRows].flatMap((r) => (r.eventTypeId === null ? [] : [r.eventTypeId])))
    );
    const [eventTypes, staffUsers] = await Promise.all([
      repo.findEventTypesByIds(eventTypeIds),
      staffRows ? repo.findUserNamesByIds(staffRows.map((s) => s.userId)) : Promise.resolve([]),
    ]);

    const priceById = new Map(eventTypes.map((e) => [e.id, priceFromMetadata(e.metadata, now)]));
    const titleById = new Map(eventTypes.map((e) => [e.id, e.title]));
    const current = summarizeBuckets(rows, w.bucketKeys, priceById);
    const previous = summarizeBuckets(prevRows, [], priceById);

    const services = Array.from(current.byEventType.entries())
      .filter(([, v]) => v.booked > 0)
      .map(([eventTypeId, v]) => ({
        eventTypeId,
        title: eventTypeId !== null ? (titleById.get(eventTypeId) ?? null) : null,
        booked: v.booked,
        revenue: v.revenue,
        price: eventTypeId !== null ? (priceById.get(eventTypeId) ?? null) : null,
      }))
      .sort((a, b) => b.booked - a.booked);

    const nameById = new Map(staffUsers.map((u) => [u.id, u.name || u.username || `#${u.id}`]));
    const staff = staffRows
      ? staffRows
          .map((s) => ({ userId: s.userId, name: nameById.get(s.userId) ?? `#${s.userId}`, booked: s.count }))
          .sort((a, b) => b.booked - a.booked)
      : null;

    const t = current.totals;
    const p = previous.totals;
    return {
      range,
      unit: w.unit,
      from: w.from.toISOString(),
      to: w.to.toISOString(),
      timeZone: tz,
      kpis: {
        bookings: { value: t.booked, previous: p.booked },
        revenue: { value: t.revenue, previous: p.revenue },
        noShowRate: {
          value: rateOneDecimal(t.noShow, t.noShow + t.completed),
          previous: rateOneDecimal(p.noShow, p.noShow + p.completed),
        },
        repeatClientRate: {
          value: rateOneDecimal(clients.repeat, clients.clients),
          previous: rateOneDecimal(prevClients.repeat, prevClients.clients),
        },
      },
      trend: current.trend,
      outcome: { completed: t.completed, noShow: t.noShow, cancelled: t.cancelled },
      heatmap: buildHeatmap(heatRows),
      services,
      staff,
    };
  }
}

function shiftKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function timelineWindow(
  working: { start: number; end: number }[],
  bookings: DashboardBookingDto[]
): { start: number; end: number } {
  const starts = working.map((w) => w.start);
  const ends = working.map((w) => w.end);
  for (const b of bookings) {
    starts.push(b.startMinute);
    ends.push(Math.min(24 * 60, b.startMinute + b.durationMinutes));
  }
  if (starts.length === 0) return DEFAULT_WINDOW;
  const start = Math.floor(Math.min(...starts) / 60) * 60;
  const end = Math.ceil(Math.max(...ends) / 60) * 60;
  return end > start ? { start, end } : DEFAULT_WINDOW;
}
