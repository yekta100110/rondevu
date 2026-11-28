import { describe, expect, it } from "vitest";

import {
  bookingDisplayStatus,
  buildHeatmap,
  cappedPercent,
  mergeIntervals,
  percentOf,
  priceFromMetadata,
  rateOneDecimal,
  relativeChange,
  resolveDayWindow,
  resolveStatsWindow,
  summarizeBuckets,
  workingIntervalsFor,
} from "./dashboardMath";
import { assignLanes, localMinuteOfDay, toCsv } from "./viewUtils";

const TZ = "Europe/Istanbul";
// Friday 20 Nov 2026, 13:30 in Istanbul (UTC+3).
const NOW = new Date("2026-11-20T10:30:00Z");

describe("resolveStatsWindow", () => {
  it("covers the last 7 local days ending tonight, with daily buckets", () => {
    const w = resolveStatsWindow("7", NOW, TZ);
    expect(w.unit).toBe("day");
    expect(w.from.toISOString()).toBe("2026-11-13T21:00:00.000Z");
    expect(w.to.toISOString()).toBe("2026-11-20T21:00:00.000Z");
    expect(w.prevTo.toISOString()).toBe(w.from.toISOString());
    expect(w.prevFrom.toISOString()).toBe("2026-11-06T21:00:00.000Z");
    expect(w.bucketKeys).toEqual([
      "2026-11-14",
      "2026-11-15",
      "2026-11-16",
      "2026-11-17",
      "2026-11-18",
      "2026-11-19",
      "2026-11-20",
    ]);
  });

  it("uses Monday-first weekly buckets for 90 days", () => {
    const w = resolveStatsWindow("90", NOW, TZ);
    expect(w.unit).toBe("week");
    expect(w.bucketKeys[0]).toBe("2026-08-17");
    expect(w.bucketKeys.at(-1)).toBe("2026-11-16");
    for (const k of w.bucketKeys) expect(new Date(`${k}T00:00:00Z`).getUTCDay()).toBe(1);
  });

  it("uses 12 monthly buckets ending with the current month", () => {
    const w = resolveStatsWindow("365", NOW, TZ);
    expect(w.unit).toBe("month");
    expect(w.bucketKeys).toHaveLength(12);
    expect(w.bucketKeys[0]).toBe("2025-12-01");
    expect(w.bucketKeys.at(-1)).toBe("2026-11-01");
    expect(w.to.toISOString()).toBe("2026-11-30T21:00:00.000Z");
    expect(w.prevFrom.toISOString()).toBe("2024-11-30T21:00:00.000Z");
  });
});

describe("resolveDayWindow", () => {
  it("returns local day, Monday-first week and month bounds", () => {
    const d = resolveDayWindow(NOW, TZ);
    expect(d.dateKey).toBe("2026-11-20");
    expect(d.dayStart.toISOString()).toBe("2026-11-19T21:00:00.000Z");
    expect(d.weekKeys[0]).toBe("2026-11-16");
    expect(d.weekKeys[6]).toBe("2026-11-22");
    expect(d.monthStart.toISOString()).toBe("2026-10-31T21:00:00.000Z");
    expect(d.nowMinute).toBe(13 * 60 + 30);
  });
});

describe("localMinuteOfDay", () => {
  it("converts to the viewer's time zone", () => {
    expect(localMinuteOfDay(new Date("2026-11-20T06:15:00Z"), TZ)).toBe(9 * 60 + 15);
    expect(localMinuteOfDay(new Date("2026-11-20T21:00:00Z"), TZ)).toBe(0);
  });
});

describe("intervals and working hours", () => {
  it("merges overlapping intervals", () => {
    expect(
      mergeIntervals([
        { start: 600, end: 700 },
        { start: 540, end: 620 },
        { start: 800, end: 800 },
        { start: 700, end: 720 },
      ])
    ).toEqual([{ start: 540, end: 720 }]);
  });

  const rules = [
    { days: [1, 2, 3, 4, 5], startMinute: 540, endMinute: 720, dateKey: null },
    { days: [1, 2, 3, 4, 5], startMinute: 780, endMinute: 1080, dateKey: null },
    { days: [], startMinute: 600, endMinute: 660, dateKey: "2026-11-18" },
    { days: [], startMinute: 0, endMinute: 0, dateKey: "2026-11-19" },
  ];

  it("uses weekly rules on a normal weekday", () => {
    expect(workingIntervalsFor(rules, "2026-11-20")).toEqual([
      { start: 540, end: 720 },
      { start: 780, end: 1080 },
    ]);
  });

  it("returns nothing on a day without rules", () => {
    expect(workingIntervalsFor(rules, "2026-11-22")).toEqual([]);
  });

  it("lets a date override replace the weekly rule, including a day off", () => {
    expect(workingIntervalsFor(rules, "2026-11-18")).toEqual([{ start: 600, end: 660 }]);
    expect(workingIntervalsFor(rules, "2026-11-19")).toEqual([]);
  });

  it("treats 23:59 as the end of the day", () => {
    expect(workingIntervalsFor([{ days: [5], startMinute: 0, endMinute: 1439, dateKey: null }], "2026-11-20")).toEqual([
      { start: 0, end: 1440 },
    ]);
  });
});

describe("rates", () => {
  it("guards against empty denominators", () => {
    expect(percentOf(1, 0)).toBeNull();
    expect(rateOneDecimal(1, 0)).toBeNull();
    expect(relativeChange(5, 0)).toBeNull();
  });

  it("rounds and caps", () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(cappedPercent(600, 480)).toBe(100);
    expect(rateOneDecimal(5, 73)).toBe(6.8);
    expect(relativeChange(110, 100)).toBe(10);
    expect(relativeChange(90, 100)).toBe(-10);
  });
});

describe("priceFromMetadata", () => {
  it("reads the display price and applies an active discount", () => {
    expect(
      priceFromMetadata(
        { displayPrice: { amount: 1000, currency: "TRY", discount: { kind: "percent", value: 20 } } },
        NOW
      )
    ).toBe(800);
  });

  it("returns null when there is no valid price", () => {
    expect(priceFromMetadata(null, NOW)).toBeNull();
    expect(priceFromMetadata({}, NOW)).toBeNull();
    expect(priceFromMetadata({ displayPrice: { amount: -5 } }, NOW)).toBeNull();
  });
});

describe("summarizeBuckets", () => {
  it("fills empty buckets, totals outcomes and leaves no-shows out of revenue", () => {
    const prices = new Map<number, number | null>([
      [1, 500],
      [2, null],
    ]);
    const s = summarizeBuckets(
      [
        { bucket: "2026-11-19", eventTypeId: 1, booked: 4, cancelled: 1, noShow: 1, completed: 3 },
        { bucket: "2026-11-19", eventTypeId: 2, booked: 2, cancelled: 0, noShow: 0, completed: 2 },
        { bucket: "2026-11-20", eventTypeId: 1, booked: 1, cancelled: 2, noShow: 0, completed: 0 },
        { bucket: "2026-11-20", eventTypeId: null, booked: 1, cancelled: 0, noShow: 0, completed: 1 },
        { bucket: "2026-10-01", eventTypeId: 1, booked: 9, cancelled: 0, noShow: 0, completed: 9 },
      ],
      ["2026-11-18", "2026-11-19", "2026-11-20"],
      prices
    );
    expect(s.trend.map((p) => p.booked)).toEqual([0, 6, 2]);
    expect(s.trend[1].revenue).toBe(1500);
    expect(s.totals).toEqual({ booked: 17, cancelled: 3, noShow: 1, completed: 15, revenue: 6500 });
    expect(s.byEventType.get(1)).toEqual({ booked: 14, revenue: 6500 });
    expect(s.byEventType.get(2)).toEqual({ booked: 2, revenue: 0 });
  });
});

describe("buildHeatmap", () => {
  it("builds a Monday-first 7×24 grid and ignores out-of-range rows", () => {
    const g = buildHeatmap([
      { dow: 1, hour: 9, n: 3 },
      { dow: 7, hour: 23, n: 1 },
      { dow: 0, hour: 9, n: 5 },
    ]);
    expect(g).toHaveLength(7);
    expect(g[0][9]).toBe(3);
    expect(g[6][23]).toBe(1);
    expect(g.flat().reduce((a, b) => a + b, 0)).toBe(4);
  });
});

describe("bookingDisplayStatus", () => {
  const past = new Date("2026-11-20T09:00:00Z");
  const future = new Date("2026-11-20T12:00:00Z");
  it("maps booking state to a monochrome status", () => {
    expect(bookingDisplayStatus({ status: "CANCELLED", endTime: past, noShow: false }, NOW)).toBe("cancelled");
    expect(bookingDisplayStatus({ status: "REJECTED", endTime: past, noShow: false }, NOW)).toBe("cancelled");
    expect(bookingDisplayStatus({ status: "PENDING", endTime: future, noShow: false }, NOW)).toBe("pending");
    expect(bookingDisplayStatus({ status: "ACCEPTED", endTime: past, noShow: true }, NOW)).toBe("no_show");
    expect(bookingDisplayStatus({ status: "ACCEPTED", endTime: past, noShow: false }, NOW)).toBe("completed");
    expect(bookingDisplayStatus({ status: "ACCEPTED", endTime: future, noShow: false }, NOW)).toBe("confirmed");
  });
});

describe("assignLanes", () => {
  it("splits only overlapping clusters into lanes", () => {
    const out = assignLanes([
      { id: "a", start: 540, end: 600 },
      { id: "b", start: 570, end: 630 },
      { id: "c", start: 600, end: 660 },
      { id: "d", start: 700, end: 730 },
    ]);
    const byId = Object.fromEntries(out.map((o) => [o.id, o]));
    expect(byId.a).toMatchObject({ lane: 0, lanes: 2 });
    expect(byId.b).toMatchObject({ lane: 1, lanes: 2 });
    expect(byId.c).toMatchObject({ lane: 0, lanes: 2 });
    expect(byId.d).toMatchObject({ lane: 0, lanes: 1 });
  });
});

describe("toCsv", () => {
  it("quotes cells that need it", () => {
    expect(
      toCsv([
        ["a", 1, null],
        ['x,"y"', "line\nbreak", 2],
      ])
    ).toBe('a,1,\r\n"x,""y""","line\nbreak",2');
  });
});
