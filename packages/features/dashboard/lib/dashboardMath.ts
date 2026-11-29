import dayjs from "@rondevu/dayjs";
import { finalAmount } from "@rondevu/lib/displayPrice";
import { displayPriceSchema } from "@rondevu/prisma/zod-utils";

import type {
  BookingDisplayStatus,
  BucketUnit,
  OutcomeTotals,
  StatsRange,
  TrendPoint,
} from "../types";

export const STATS_RANGES: readonly StatsRange[] = ["7", "30", "90", "365"];

export type Interval = { start: number; end: number };

export interface PeriodWindow {
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
  unit: BucketUnit;
  bucketKeys: string[];
}

const KEY_FORMAT = "YYYY-MM-DD";

function mondayOf(d: dayjs.Dayjs): dayjs.Dayjs {
  return d.subtract((d.day() + 6) % 7, "day").startOf("day");
}

/** The current window ends with today (or this month for 12 months); the previous one has the same length. */
export function resolveStatsWindow(range: StatsRange, now: Date, timeZone: string): PeriodWindow {
  const localNow = dayjs(now).tz(timeZone);

  if (range === "365") {
    const end = localNow.startOf("month").add(1, "month");
    const start = end.subtract(12, "month");
    const bucketKeys = Array.from({ length: 12 }, (_, i) => start.add(i, "month").format(KEY_FORMAT));
    return {
      from: start.toDate(),
      to: end.toDate(),
      prevFrom: start.subtract(12, "month").toDate(),
      prevTo: start.toDate(),
      unit: "month",
      bucketKeys,
    };
  }

  const days = Number(range);
  const end = localNow.startOf("day").add(1, "day");
  const start = end.subtract(days, "day");
  const unit: BucketUnit = range === "90" ? "week" : "day";
  const bucketKeys: string[] = [];
  if (unit === "day") {
    for (let i = 0; i < days; i++) bucketKeys.push(start.add(i, "day").format(KEY_FORMAT));
  } else {
    for (let w = mondayOf(start); w.isBefore(end); w = w.add(7, "day")) bucketKeys.push(w.format(KEY_FORMAT));
  }
  return {
    from: start.toDate(),
    to: end.toDate(),
    prevFrom: start.subtract(days, "day").toDate(),
    prevTo: start.toDate(),
    unit,
    bucketKeys,
  };
}

export interface DayWindow {
  dayStart: Date;
  dayEnd: Date;
  dateKey: string;
  weekday: number;
  monthStart: Date;
  monthEnd: Date;
  /** Monday-first keys of the current week. */
  weekKeys: string[];
  weekStart: Date;
  weekEnd: Date;
  prevWeekStart: Date;
  nowMinute: number;
}

export function resolveDayWindow(now: Date, timeZone: string): DayWindow {
  const local = dayjs(now).tz(timeZone);
  const day = local.startOf("day");
  const monday = mondayOf(day);
  return {
    dayStart: day.toDate(),
    dayEnd: day.add(1, "day").toDate(),
    dateKey: day.format(KEY_FORMAT),
    weekday: day.day(),
    monthStart: local.startOf("month").toDate(),
    monthEnd: local.startOf("month").add(1, "month").toDate(),
    weekKeys: Array.from({ length: 7 }, (_, i) => monday.add(i, "day").format(KEY_FORMAT)),
    weekStart: monday.toDate(),
    weekEnd: monday.add(7, "day").toDate(),
    prevWeekStart: monday.subtract(7, "day").toDate(),
    nowMinute: local.hour() * 60 + local.minute(),
  };
}

export function weekdayOfKey(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}

export function mergeIntervals(intervals: Interval[]): Interval[] {
  const sorted = intervals.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const cur of sorted) {
    const last = merged[merged.length - 1];
    if (last && cur.start <= last.end) last.end = Math.max(last.end, cur.end);
    else merged.push({ ...cur });
  }
  return merged;
}

export function sumIntervals(intervals: Interval[]): number {
  return intervals.reduce((acc, i) => acc + (i.end - i.start), 0);
}

export type AvailabilityRule = { days: number[]; startMinute: number; endMinute: number; dateKey: string | null };

/** A date override replaces the weekly rule for that day; an override of 00:00–00:00 means the day is off. */
export function workingIntervalsFor(rules: AvailabilityRule[], dateKey: string): Interval[] {
  const overrides = rules.filter((r) => r.dateKey === dateKey);
  if (overrides.length > 0) {
    return mergeIntervals(overrides.map((r) => ({ start: r.startMinute, end: r.endMinute })));
  }
  const weekday = weekdayOfKey(dateKey);
  return mergeIntervals(
    rules
      .filter((r) => r.dateKey === null && r.days.includes(weekday))
      .map((r) => ({ start: r.startMinute, end: endOfRule(r) }))
  );
}

// Availability stores the end of a full day as 23:59 (or 00:00 of the next day as 0).
function endOfRule(r: AvailabilityRule): number {
  if (r.endMinute === 0 && r.startMinute > 0) return 24 * 60;
  if (r.endMinute === 24 * 60 - 1) return 24 * 60;
  return r.endMinute;
}

export function percentOf(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

export function cappedPercent(part: number, whole: number): number | null {
  const p = percentOf(part, whole);
  return p === null ? null : Math.min(100, p);
}

/** One decimal place, e.g. 6.8 (%). */
export function rateOneDecimal(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

export function relativeChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function priceFromMetadata(metadata: unknown, now: Date): number | null {
  if (!metadata || typeof metadata !== "object" || !("displayPrice" in metadata)) return null;
  const parsed = displayPriceSchema.safeParse((metadata as { displayPrice: unknown }).displayPrice);
  if (!parsed.success) return null;
  return finalAmount(parsed.data, now);
}

export type BucketRow = {
  bucket: string;
  eventTypeId: number | null;
  booked: number;
  cancelled: number;
  noShow: number;
  completed: number;
};

export interface BucketSummary {
  trend: TrendPoint[];
  totals: OutcomeTotals & { booked: number; revenue: number };
  byEventType: Map<number | null, { booked: number; revenue: number }>;
}

/** No-shows are booked but do not count toward the estimated revenue. */
export function summarizeBuckets(
  rows: BucketRow[],
  bucketKeys: string[],
  priceByEventType: Map<number, number | null>
): BucketSummary {
  const trendIndex = new Map<string, TrendPoint>(
    bucketKeys.map((key) => [key, { key, booked: 0, cancelled: 0, noShow: 0, completed: 0, revenue: 0 }])
  );
  const totals = { booked: 0, cancelled: 0, noShow: 0, completed: 0, revenue: 0 };
  const byEventType = new Map<number | null, { booked: number; revenue: number }>();

  for (const row of rows) {
    const price = row.eventTypeId !== null ? (priceByEventType.get(row.eventTypeId) ?? 0) : 0;
    const revenue = Math.max(0, row.booked - row.noShow) * (price ?? 0);
    const point = trendIndex.get(row.bucket);
    if (point) {
      point.booked += row.booked;
      point.cancelled += row.cancelled;
      point.noShow += row.noShow;
      point.completed += row.completed;
      point.revenue += revenue;
    }
    totals.booked += row.booked;
    totals.cancelled += row.cancelled;
    totals.noShow += row.noShow;
    totals.completed += row.completed;
    totals.revenue += revenue;

    const et = byEventType.get(row.eventTypeId) ?? { booked: 0, revenue: 0 };
    et.booked += row.booked;
    et.revenue += revenue;
    byEventType.set(row.eventTypeId, et);
  }

  return { trend: Array.from(trendIndex.values()), totals, byEventType };
}

export type HeatRow = { dow: number; hour: number; n: number };

/** Rows are Monday-first (ISO day 1..7), 24 columns. */
export function buildHeatmap(rows: HeatRow[]): number[][] {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const r of rows) {
    if (r.dow < 1 || r.dow > 7 || r.hour < 0 || r.hour > 23) continue;
    grid[r.dow - 1][r.hour] += r.n;
  }
  return grid;
}

export function bookingDisplayStatus(
  b: { status: string; endTime: Date; noShow: boolean },
  now: Date
): BookingDisplayStatus {
  if (b.status === "CANCELLED" || b.status === "REJECTED") return "cancelled";
  if (b.status === "PENDING" || b.status === "AWAITING_HOST") return "pending";
  if (b.noShow) return "no_show";
  if (b.endTime.getTime() <= now.getTime()) return "completed";
  return "confirmed";
}
