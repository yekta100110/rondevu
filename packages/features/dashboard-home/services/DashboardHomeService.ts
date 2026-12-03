import crypto from "node:crypto";
import dayjs from "@rondevu/dayjs";
import {
  type AvailabilityRule,
  bookingDisplayStatus,
  cappedPercent,
  priceFromMetadata,
  workingIntervalsFor,
} from "@rondevu/features/dashboard/lib/dashboardMath";
import { localMinuteOfDay } from "@rondevu/features/dashboard/lib/viewUtils";
import type { DashboardScope } from "@rondevu/features/dashboard/types";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { computeHomeFinance, resolveHomePeriodWindow } from "../lib/financeMath";
import type { DashboardHomeRepository, HomeBookingRow } from "../repositories/DashboardHomeRepository";
import type {
  DashboardHomeDto,
  DashboardPeriod,
  HomeBookingDto,
  HomeMonthCellDto,
  LedgerEntryDto,
  LedgerEntryKind,
} from "../types";

export interface DashboardHomeViewer {
  id: number;
  timeZone: string;
  username: string | null;
  defaultScheduleId: number | null;
}

const DEFAULT_WINDOW = { start: 9 * 60, end: 18 * 60 };
const PERIOD_BOOKING_LIMIT = 500;

function minuteOfDay(time: Date): number {
  return time.getUTCHours() * 60 + time.getUTCMinutes();
}

function dateKeyOfUtc(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

function localDateKey(date: Date, timeZone: string): string {
  return dayjs(date).tz(timeZone).format("YYYY-MM-DD");
}

function timelineWindow(
  working: { start: number; end: number }[],
  bookings: HomeBookingDto[]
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

export class DashboardHomeService {
  constructor(private readonly repo: DashboardHomeRepository) {}

  private async resolveScope(userId: number): Promise<DashboardScope> {
    const eventTypeIds = await this.repo.findOwnedTeamEventTypeIds(userId);
    return { userId, eventTypeIds };
  }

  private async loadAvailabilityRules(viewer: DashboardHomeViewer): Promise<AvailabilityRule[]> {
    const schedule = await this.repo.findScheduleAvailability({
      userId: viewer.id,
      scheduleId: viewer.defaultScheduleId,
    });
    if (!schedule) return [];
    return schedule.availability.map((a) => ({
      days: a.days,
      startMinute: minuteOfDay(a.startTime),
      endMinute: minuteOfDay(a.endTime),
      dateKey: dateKeyOfUtc(a.date),
    }));
  }

  private toHomeBookingDto(
    row: HomeBookingRow,
    ctx: {
      now: Date;
      viewerId: number;
      visits: Map<string, number>;
      timeZone: string;
      creditByBookingId: Map<number, LedgerEntryDto>;
    }
  ): HomeBookingDto {
    const attendee = row.attendees[0];
    const noShow = row.noShowHost === true || attendee?.noShow === true;
    const credit = ctx.creditByBookingId.get(row.id) ?? null;
    const creditStatus: HomeBookingDto["creditStatus"] = credit
      ? credit.status === "open"
        ? "open"
        : "settled"
      : "none";

    return {
      id: row.id,
      uid: row.uid,
      start: row.startTime.toISOString(),
      end: row.endTime.toISOString(),
      dateKey: localDateKey(row.startTime, ctx.timeZone),
      startMinute: localMinuteOfDay(row.startTime, ctx.timeZone),
      durationMinutes: Math.max(0, Math.round((row.endTime.getTime() - row.startTime.getTime()) / 60000)),
      status: row.status,
      displayStatus: bookingDisplayStatus({ status: row.status, endTime: row.endTime, noShow }, ctx.now),
      noShow,
      creditStatus,
      creditEntryId: credit?.id ?? null,
      creditAmount: credit?.amount ?? null,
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

  async getHome(
    viewer: DashboardHomeViewer,
    period: DashboardPeriod,
    now: Date = new Date()
  ): Promise<DashboardHomeDto> {
    const tz = viewer.timeZone;
    const win = resolveHomePeriodWindow(period, now, tz);
    const scope = await this.resolveScope(viewer.id);

    const [rules, periodRows, prevRows, ledgerEntries, hasAnyBooking] = await Promise.all([
      this.loadAvailabilityRules(viewer),
      this.repo.findBookingsInRange({ scope, from: win.from, to: win.to, take: PERIOD_BOOKING_LIMIT }),
      this.repo.findBookingsInRange({ scope, from: win.prevFrom, to: win.prevTo, take: PERIOD_BOOKING_LIMIT }),
      this.repo.getUserLedger(viewer.id),
      this.repo.existsInScope(scope),
    ]);

    const emails = Array.from(new Set(periodRows.flatMap((r) => r.attendees.map((a) => a.email))));
    const visits = await this.repo.countActiveByAttendeeEmail({ scope, emails, before: win.to });

    const emptyCreditMap = new Map<number, LedgerEntryDto>();
    const rawBookings = periodRows.map((r) =>
      this.toHomeBookingDto(r, { now, viewerId: viewer.id, visits, timeZone: tz, creditByBookingId: emptyCreditMap })
    );
    const rawPrevBookings = prevRows.map((r) =>
      this.toHomeBookingDto(r, {
        now,
        viewerId: viewer.id,
        visits: new Map(),
        timeZone: tz,
        creditByBookingId: emptyCreditMap,
      })
    );

    const { kpis, cashRows, creditByBookingId } = computeHomeFinance({
      bookings: rawBookings,
      prevBookings: rawPrevBookings,
      ledgerEntries,
      periodStartKey: win.periodStartKey,
      periodEndKey: win.periodEndKey,
      prevStartKey: win.prevStartKey,
      prevEndKey: win.prevEndKey,
    });

    const bookings: HomeBookingDto[] = rawBookings.map((b) => {
      const credit = creditByBookingId.get(b.id) ?? null;
      return {
        ...b,
        creditStatus: credit ? (credit.status === "open" ? "open" : "settled") : "none",
        creditEntryId: credit?.id ?? null,
        creditAmount: credit?.amount ?? null,
      };
    });

    const workingIntervals = workingIntervalsFor(rules, win.todayDateKey);
    const weekWorkingIntervals =
      period === "week"
        ? win.weekKeys.flatMap((k) => workingIntervalsFor(rules, k))
        : workingIntervals;

    const bookingsByDate = new Map<string, { count: number; minutes: number }>();
    for (const b of bookings) {
      if (b.displayStatus === "cancelled") continue;
      const cur = bookingsByDate.get(b.dateKey) ?? { count: 0, minutes: 0 };
      cur.count += 1;
      cur.minutes += b.durationMinutes;
      bookingsByDate.set(b.dateKey, cur);
    }

    const monthCells: HomeMonthCellDto[] = win.monthGridKeys.map((cell) => {
      const dayStats = bookingsByDate.get(cell.dateKey) ?? { count: 0, minutes: 0 };
      const workingMinutes = workingIntervalsFor(rules, cell.dateKey).reduce(
        (acc, interval) => acc + (interval.end - interval.start),
        0
      );
      return {
        dateKey: cell.dateKey,
        dayOfMonth: cell.dayOfMonth,
        inCurrentMonth: cell.inCurrentMonth,
        bookingCount: dayStats.count,
        workingMinutes,
        bookedMinutes: dayStats.minutes,
        occupancyPercent: cappedPercent(dayStats.minutes, workingMinutes),
      };
    });

    return {
      period,
      timeZone: tz,
      username: viewer.username,
      hasAnyBooking: hasAnyBooking || ledgerEntries.length > 0,
      now: now.toISOString(),
      nowMinute: win.nowMinute,
      todayDateKey: win.todayDateKey,
      periodStartKey: win.periodStartKey,
      periodEndKey: win.periodEndKey,
      window: timelineWindow(weekWorkingIntervals, bookings),
      workingIntervals,
      weekKeys: win.weekKeys,
      monthCells,
      kpis,
      bookings,
      ledgerEntries,
      cashRows,
    };
  }

  async markBookingNoShow(
    viewer: DashboardHomeViewer,
    input: { bookingId: number; noShow: boolean }
  ): Promise<{ bookingId: number; noShow: boolean; removedCreditEntryId: string | null }> {
    const scope = await this.resolveScope(viewer.id);
    const booking = await this.repo.findBookingInScopeById(scope, input.bookingId);
    if (!booking) {
      throw new ErrorWithCode(ErrorCode.BookingNotFound, "Randevu bulunamadı.");
    }

    const attendeeId = booking.attendees[0]?.id ?? null;
    await this.repo.updateBookingNoShow({
      bookingId: booking.id,
      attendeeId,
      noShow: input.noShow,
    });

    // If marked as no-show, automatically clear any open credit (veresiye) tied to this booking.
    let removedCreditEntryId: string | null = null;
    if (input.noShow) {
      const ledger = await this.repo.getUserLedger(viewer.id);
      const openCredit = ledger.find(
        (e) => e.kind === "credit" && e.status === "open" && e.bookingId === booking.id
      );
      if (openCredit) {
        removedCreditEntryId = openCredit.id;
        await this.repo.saveUserLedger(
          viewer.id,
          ledger.filter((e) => e.id !== openCredit.id)
        );
      }
    }

    return { bookingId: booking.id, noShow: input.noShow, removedCreditEntryId };
  }

  async markBookingCredit(
    viewer: DashboardHomeViewer,
    input: { bookingId: number; amount?: number; note?: string }
  ): Promise<LedgerEntryDto> {
    const scope = await this.resolveScope(viewer.id);
    const booking = await this.repo.findBookingInScopeById(scope, input.bookingId);
    if (!booking) {
      throw new ErrorWithCode(ErrorCode.BookingNotFound, "Randevu bulunamadı.");
    }

    const now = new Date();
    const fallbackPrice = booking.eventType ? priceFromMetadata(booking.eventType.metadata, now) : null;
    const resolvedAmount = input.amount !== undefined ? input.amount : (fallbackPrice ?? 0);
    if (!Number.isFinite(resolvedAmount) || resolvedAmount <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Veresiye tutarı 0'dan büyük olmalıdır.");
    }

    // Clear no-show flag if the booking was previously marked as no-show.
    const attendee = booking.attendees[0] ?? null;
    if (booking.noShowHost || attendee?.noShow) {
      await this.repo.updateBookingNoShow({
        bookingId: booking.id,
        attendeeId: attendee?.id ?? null,
        noShow: false,
      });
    }

    const ledger = await this.repo.getUserLedger(viewer.id);
    const existingIdx = ledger.findIndex((e) => e.kind === "credit" && e.bookingId === booking.id);
    const entry: LedgerEntryDto = {
      id: existingIdx >= 0 ? ledger[existingIdx].id : crypto.randomUUID(),
      kind: "credit",
      status: "open",
      amount: Math.round(resolvedAmount * 100) / 100,
      title: attendee?.name ?? booking.eventType?.title ?? booking.title,
      note: input.note?.trim() || booking.eventType?.title || booking.title,
      dateKey: localDateKey(booking.startTime, viewer.timeZone),
      occurredAt: booking.startTime.toISOString(),
      settledAt: null,
      settledDateKey: null,
      bookingId: booking.id,
      bookingUid: booking.uid,
      clientName: attendee?.name ?? null,
      clientPhone: attendee?.phoneNumber ?? null,
    };

    const nextLedger =
      existingIdx >= 0
        ? ledger.map((item, idx) => (idx === existingIdx ? entry : item))
        : [entry, ...ledger];

    await this.repo.saveUserLedger(viewer.id, nextLedger);
    return entry;
  }

  async removeBookingCredit(
    viewer: DashboardHomeViewer,
    input: { bookingId: number }
  ): Promise<{ removed: boolean }> {
    const ledger = await this.repo.getUserLedger(viewer.id);
    const nextLedger = ledger.filter((e) => !(e.kind === "credit" && e.bookingId === input.bookingId));
    if (nextLedger.length === ledger.length) return { removed: false };
    await this.repo.saveUserLedger(viewer.id, nextLedger);
    return { removed: true };
  }

  async addLedgerEntry(
    viewer: DashboardHomeViewer,
    input: {
      kind: LedgerEntryKind;
      amount: number;
      title: string;
      note?: string;
      dateKey?: string;
    }
  ): Promise<LedgerEntryDto> {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Tutar 0'dan büyük olmalıdır.");
    }
    const now = new Date();
    const dateKey = input.dateKey ?? localDateKey(now, viewer.timeZone);
    const isReceivableOrDebt = input.kind === "credit" || input.kind === "debt";
    const entry: LedgerEntryDto = {
      id: crypto.randomUUID(),
      kind: input.kind,
      status: isReceivableOrDebt ? "open" : "settled",
      amount: Math.round(input.amount * 100) / 100,
      title: input.title.trim(),
      note: input.note?.trim() || null,
      dateKey,
      occurredAt: now.toISOString(),
      settledAt: isReceivableOrDebt ? null : now.toISOString(),
      settledDateKey: isReceivableOrDebt ? null : dateKey,
      bookingId: null,
      bookingUid: null,
      clientName: input.kind === "credit" ? input.title.trim() : null,
      clientPhone: null,
    };

    const ledger = await this.repo.getUserLedger(viewer.id);
    await this.repo.saveUserLedger(viewer.id, [entry, ...ledger]);
    return entry;
  }

  async settleLedgerEntry(
    viewer: DashboardHomeViewer,
    input: { entryId: string; settled: boolean }
  ): Promise<LedgerEntryDto> {
    const ledger = await this.repo.getUserLedger(viewer.id);
    const target = ledger.find((e) => e.id === input.entryId);
    if (!target) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Kayıt bulunamadı.");
    }

    const now = new Date();
    const updated: LedgerEntryDto = {
      ...target,
      status: input.settled ? "settled" : "open",
      settledAt: input.settled ? now.toISOString() : null,
      settledDateKey: input.settled ? localDateKey(now, viewer.timeZone) : null,
    };

    await this.repo.saveUserLedger(
      viewer.id,
      ledger.map((e) => (e.id === input.entryId ? updated : e))
    );
    return updated;
  }

  async deleteLedgerEntry(
    viewer: DashboardHomeViewer,
    input: { entryId: string }
  ): Promise<{ deleted: boolean }> {
    const ledger = await this.repo.getUserLedger(viewer.id);
    const nextLedger = ledger.filter((e) => e.id !== input.entryId);
    if (nextLedger.length === ledger.length) return { deleted: false };
    await this.repo.saveUserLedger(viewer.id, nextLedger);
    return { deleted: true };
  }
}
