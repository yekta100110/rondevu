"use client";

import { Button } from "@coss/ui/components/button";
import { ClockIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { assignLanes } from "@rondevu/features/dashboard/lib/viewUtils";
import type {
  DashboardHomeDto,
  HomeBookingDto,
  HomeMonthCellDto,
} from "@rondevu/features/dashboard-home/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { fmtClock } from "./primitives";
import { useNowMinute } from "./today-parts";

const WEEKDAY_ANCHORS = [
  "2026-11-16",
  "2026-11-17",
  "2026-11-18",
  "2026-11-19",
  "2026-11-20",
  "2026-11-21",
  "2026-11-22",
];

const DAY_HOUR_HEIGHT = 84;
const WEEK_HOUR_HEIGHT = 56;
const TIMELINE_TOP_PAD = 12;
const TIMELINE_BOTTOM_PAD = 16;
const MAX_VISIBLE_LANES = 2;

function statusBarClass(booking: HomeBookingDto): string {
  if (booking.displayStatus === "no_show" || booking.creditStatus === "open") {
    return "bg-[#F59E0B]";
  }
  if (booking.displayStatus === "completed") {
    return "bg-foreground/30 dark:bg-white/30";
  }
  if (booking.displayStatus === "cancelled") {
    return "bg-muted-foreground/30";
  }
  return "bg-foreground dark:bg-[#F4F4F2]";
}

function formatMinutesUntil(diffMinutes: number, isTr: boolean): string {
  if (diffMinutes < 60) {
    return isTr ? `${diffMinutes} dk sonra` : `in ${diffMinutes}m`;
  }
  const h = Math.floor(diffMinutes / 60);
  const m = diffMinutes % 60;
  if (isTr) {
    return m > 0 ? `${h} sa ${m} dk sonra` : `${h} sa sonra`;
  }
  return m > 0 ? `in ${h}h ${m}m` : `in ${h}h`;
}

export function FullDayTimeline({
  data,
  selectedId,
  onSelectBooking,
  onSelectEmptySlot,
  recentlyConfirmedId,
}: {
  data: DashboardHomeDto;
  selectedId: number | null;
  onSelectBooking: (booking: HomeBookingDto) => void;
  onSelectEmptySlot?: (startTimeHHMM: string) => void;
  recentlyConfirmedId?: number | null;
}) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const { reducedMotion } = useAccessibilityPrefs();
  const scrollRef = useRef<HTMLDivElement>(null);
  const didAutoScrollRef = useRef(false);
  const now = useNowMinute(data.timeZone, data.nowMinute);
  const { start, end } = data.window;
  const spanMinutes = Math.max(60, end - start);
  const totalTrackHeight = (spanMinutes / 60) * DAY_HOUR_HEIGHT;
  const totalCanvasHeight = totalTrackHeight + TIMELINE_TOP_PAD + TIMELINE_BOTTOM_PAD;

  const topPx = useCallback(
    (m: number) => {
      const clamped = Math.max(start, Math.min(end, m));
      return TIMELINE_TOP_PAD + ((clamped - start) / 60) * DAY_HOUR_HEIGHT;
    },
    [start, end]
  );

  const heightPx = useCallback((dur: number) => Math.max(44, (dur / 60) * DAY_HOUR_HEIGHT), []);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let m = start; m <= end; m += 60) {
      list.push(m);
    }
    return list;
  }, [start, end]);

  const breaks = useMemo(() => {
    const gaps: { start: number; end: number }[] = [];
    const sorted = data.workingIntervals;
    for (let i = 1; i < sorted.length; i++) {
      gaps.push({ start: sorted[i - 1].end, end: sorted[i].start });
    }
    return gaps.filter((g) => g.end > start && g.start < end);
  }, [data.workingIntervals, start, end]);

  const positioned = useMemo(() => {
    const todayBookings = data.bookings.filter((b) => b.dateKey === data.todayDateKey);
    return assignLanes(
      todayBookings.map((booking) => ({
        booking,
        start: booking.startMinute,
        end: booking.startMinute + Math.max(15, booking.durationMinutes),
      }))
    );
  }, [data.bookings, data.todayDateKey]);

  const { visibleBlocks, overflowBadges } = useMemo(() => {
    const visible: typeof positioned = [];
    const overflowByStart = new Map<
      number,
      { start: number; end: number; count: number; first: HomeBookingDto }
    >();

    for (const block of positioned) {
      if (block.lanes <= MAX_VISIBLE_LANES || block.lane < MAX_VISIBLE_LANES - 1) {
        visible.push(block);
      } else {
        const key = block.start;
        const existing = overflowByStart.get(key);
        if (existing) {
          existing.count += 1;
          existing.end = Math.max(existing.end, block.end);
        } else {
          overflowByStart.set(key, { start: block.start, end: block.end, count: 1, first: block.booking });
        }
      }
    }

    return {
      visibleBlocks: visible,
      overflowBadges: Array.from(overflowByStart.values()),
    };
  }, [positioned]);

  const nowVisible = now >= start && now <= end;

  const nextUpcomingDiff = useMemo(() => {
    const next = data.bookings
      .filter((b) => b.dateKey === data.todayDateKey && b.displayStatus !== "cancelled" && b.startMinute > now)
      .sort((a, b) => a.startMinute - b.startMinute)[0];
    return next ? next.startMinute - now : null;
  }, [data.bookings, data.todayDateKey, now]);

  const scrollToNow = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      const container = scrollRef.current;
      if (!container) return;
      const clampedNow = Math.max(start, Math.min(end, now));
      const targetTop = Math.max(0, topPx(clampedNow) - container.clientHeight * 0.35);
      container.scrollTo({ top: targetTop, behavior });
    },
    [end, now, start, topPx]
  );

  useEffect(() => {
    if (didAutoScrollRef.current || !nowVisible) return;
    didAutoScrollRef.current = true;
    scrollToNow("auto");
  }, [nowVisible, scrollToNow]);

  return (
    <div className="relative flex flex-col" data-testid="full-day-timeline">
      <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground tabular-nums">
          <span
            className={cn(
              "size-1.5 rounded-full",
              nowVisible ? "bg-foreground dark:bg-[#F4F4F2]" : "bg-muted-foreground/50"
            )}
            aria-hidden="true"
          />
          {t("dash_timeline_now_label", { time: fmtClock(now) })}
        </span>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => {
            triggerHaptic("selection");
            scrollToNow("smooth");
          }}>
          <ClockIcon className="size-3" />
          {t("dash_timeline_jump_now")}
        </Button>
      </div>

      <div
        ref={scrollRef}
        data-testid="no-scroll-day-timeline"
        className="relative max-h-[520px] w-full overflow-y-auto overscroll-contain rounded-xl border border-border/50 bg-background/40 select-none lg:max-h-[600px] dark:border-white/[0.06] dark:bg-[#131315]">
        <div className="relative w-full pr-3 pl-14" style={{ height: `${totalCanvasHeight}px` }}>
          {/* Clickable 30-min empty slot hit targets */}
          {onSelectEmptySlot &&
            hours.slice(0, -1).map((minute) => {
              const y = topPx(minute);
              const firstHalf = fmtClock(minute);
              const secondHalf = fmtClock(minute + 30);
              return (
                <div key={`slot-${minute}`}>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onSelectEmptySlot(firstHalf);
                    }}
                    aria-label={`${t("dash_add_manual_booking")} ${firstHalf}`}
                    className="group/slot absolute right-3 left-14 z-0 flex items-center justify-end rounded-md px-2 text-[11px] font-mono text-transparent transition-colors hover:bg-foreground/[0.04] hover:text-muted-foreground dark:hover:bg-white/[0.04]"
                    style={{ top: `${y}px`, height: `${DAY_HOUR_HEIGHT / 2}px` }}>
                    <span className="opacity-0 transition-opacity group-hover/slot:opacity-100">
                      + {firstHalf}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("light");
                      onSelectEmptySlot(secondHalf);
                    }}
                    aria-label={`${t("dash_add_manual_booking")} ${secondHalf}`}
                    className="group/slot absolute right-3 left-14 z-0 flex items-center justify-end rounded-md px-2 text-[11px] font-mono text-transparent transition-colors hover:bg-foreground/[0.04] hover:text-muted-foreground dark:hover:bg-white/[0.04]"
                    style={{ top: `${y + DAY_HOUR_HEIGHT / 2}px`, height: `${DAY_HOUR_HEIGHT / 2}px` }}>
                    <span className="opacity-0 transition-opacity group-hover/slot:opacity-100">
                      + {secondHalf}
                    </span>
                  </button>
                </div>
              );
            })}

          {/* Hour & half-hour gridlines */}
          {hours.map((minute, idx) => {
            const y = topPx(minute);
            const showHalf = idx < hours.length - 1;
            return (
              <div key={minute}>
                <div
                  className="pointer-events-none absolute right-3 left-14 border-t border-border/60 dark:border-white/[0.07]"
                  style={{ top: `${y}px` }}>
                  <span className="-top-2.5 -left-12 absolute font-mono text-[11px] text-muted-foreground tabular-nums">
                    {fmtClock(minute)}
                  </span>
                </div>
                {showHalf && (
                  <div
                    className="pointer-events-none absolute right-3 left-14 border-t border-dashed border-border/30 dark:border-white/[0.03]"
                    style={{ top: `${y + DAY_HOUR_HEIGHT / 2}px` }}
                  />
                )}
              </div>
            );
          })}

          {/* Break stripes */}
          {breaks.map((br) => {
            const h = Math.max(18, ((br.end - br.start) / 60) * DAY_HOUR_HEIGHT - 2);
            return (
              <div
                key={`break-${br.start}`}
                className="pointer-events-none absolute right-3 left-14 flex items-center rounded-md border border-dashed border-border/50 bg-[repeating-linear-gradient(-45deg,var(--muted)_0_5px,transparent_5px_10px)] px-3 text-[11px] text-muted-foreground"
                style={{
                  top: `${topPx(br.start) + 1}px`,
                  height: `${h}px`,
                }}>
                {h >= 24 && <span className="truncate">{t("dash_break")}</span>}
              </div>
            );
          })}

          {/* Appointment blocks */}
          {visibleBlocks.map((block) => {
            const b = block.booking;
            const isSelected = b.id === selectedId;
            const effectiveLanes = Math.min(MAX_VISIBLE_LANES, block.lanes);
            const widthPct = 100 / effectiveLanes;
            const blockHeight = heightPx(b.durationMinutes) - 2;
            const hasAmberSignal =
              b.historicalNoShowCount > 0 || b.creditStatus === "open" || b.displayStatus === "no_show";

            return (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  onSelectBooking(b);
                }}
                aria-pressed={isSelected}
                title={`${fmtClock(b.startMinute)}–${fmtClock(b.startMinute + b.durationMinutes)} · ${b.clientName ?? t("dash_unknown_client")} · ${b.service}`}
                className={cn(
                  "tactile group/ev absolute z-[1] flex flex-col justify-center overflow-hidden rounded-[9px] border bg-card/95 pr-2.5 pl-3.5 text-left transition-colors duration-150",
                  "border-border/75 hover:border-foreground/35 hover:bg-accent dark:border-white/[0.09] dark:bg-[#1B1B1F] dark:hover:bg-[#232329]",
                  isSelected &&
                    "border-foreground bg-accent ring-1 ring-foreground/25 dark:border-white/35 dark:bg-[#25252C]",
                  b.displayStatus === "cancelled" && "opacity-40 line-through"
                )}
                style={{
                  top: `${topPx(b.startMinute) + 1}px`,
                  height: `${blockHeight}px`,
                  left: `calc(56px + (100% - 56px - 12px) * ${(block.lane * widthPct) / 100})`,
                  width: `calc((100% - 56px - 12px) * ${widthPct / 100} - ${effectiveLanes > 1 ? 4 : 0}px)`,
                }}>
                <m.span
                  initial={false}
                  animate={{
                    scaleY: b.displayStatus === "confirmed" || b.displayStatus === "completed" ? 1 : 0.72,
                    opacity: b.displayStatus === "cancelled" ? 0.35 : 1,
                  }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                  className={cn("absolute inset-y-1.5 left-1 w-[3px] origin-center rounded-full", statusBarClass(b))}
                  aria-hidden="true"
                />

                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="flex min-w-0 flex-1 items-center gap-1.5">
                      {(b.displayStatus === "confirmed" ||
                        b.displayStatus === "completed" ||
                        b.id === recentlyConfirmedId) && (
                        <svg
                          width="7"
                          height="7"
                          viewBox="0 0 8 8"
                          fill="none"
                          aria-hidden="true"
                          className="shrink-0 text-foreground/75">
                          <m.path
                            d="M1.5 4.2L3.2 5.9L6.5 2.2"
                            stroke="currentColor"
                            strokeWidth="1.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            initial={
                              reducedMotion || b.id !== recentlyConfirmedId
                                ? { pathLength: 1 }
                                : { pathLength: 0 }
                            }
                            animate={{ pathLength: 1 }}
                            transition={
                              reducedMotion ? REDUCED_TRANSITION : { duration: 0.22, ease: "easeOut" }
                            }
                          />
                        </svg>
                      )}
                      <span className="min-w-0 flex-1 truncate font-medium text-[13px] leading-[1.25] text-foreground">
                        {b.clientName ?? t("dash_unknown_client")}
                      </span>
                    </span>
                    {effectiveLanes === 1 && (
                      <span className="hidden shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums sm:inline">
                        {fmtClock(b.startMinute)}
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[11.5px] leading-[1.2] text-muted-foreground">
                      {b.service}
                    </span>
                    {hasAmberSignal && (
                      <span
                        data-testid={b.historicalNoShowCount > 0 ? "timeline-no-show-history" : undefined}
                        className="size-1.5 shrink-0 rounded-full bg-[#F59E0B]"
                        aria-hidden="true"
                      />
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {/* Overflow (+N) pills when > 2 overlapping bookings */}
          {overflowBadges.map((ov) => (
            <button
              key={`ov-${ov.start}`}
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onSelectBooking(ov.first);
              }}
              className="tactile absolute z-[2] flex items-center justify-center rounded-[8px] border border-border/70 bg-muted/90 font-mono font-medium text-[11px] text-foreground hover:bg-accent"
              style={{
                top: `${topPx(ov.start) + 1}px`,
                height: `${heightPx(ov.end - ov.start) - 2}px`,
                left: `calc(56px + (100% - 56px - 12px) * ${1 / MAX_VISIBLE_LANES})`,
                width: `calc((100% - 56px - 12px) / ${MAX_VISIBLE_LANES} - 4px)`,
              }}>
              +{ov.count}
            </button>
          ))}

          {/* Empty day state */}
          {positioned.length === 0 && (
            <div className="pointer-events-none sticky top-1/2 flex -translate-y-1/2 items-center justify-center py-6">
              <span className="rounded-full border border-border/60 bg-background/90 px-3.5 py-1.5 text-xs text-muted-foreground shadow-xs">
                {t("dash_no_bookings_today")}
              </span>
            </div>
          )}

          {/* Current time indicator */}
          {nowVisible && (
            <m.div
              data-testid="timeline-now-indicator"
              className="pointer-events-none absolute right-3 left-14 z-[3] h-px bg-foreground/85 dark:bg-[#F4F4F2]/85"
              initial={false}
              animate={{ top: topPx(now) }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}>
              <span className="-top-[2px] -left-[2.5px] absolute size-[5px] rounded-full bg-foreground dark:bg-[#F4F4F2]" />
              <span className="-top-2.5 -left-[52px] absolute rounded bg-foreground px-1 py-px font-medium font-mono text-[10px] text-background tabular-nums dark:bg-[#F4F4F2] dark:text-[#121214]">
                {fmtClock(now)}
              </span>
              {nextUpcomingDiff !== null && (
                <span
                  data-testid="timeline-next-booking-eta"
                  className="-top-2.5 right-0 absolute rounded bg-background/90 px-1.5 py-px font-mono text-[10px] text-muted-foreground tabular-nums dark:bg-[#131315]/90">
                  {formatMinutesUntil(nextUpcomingDiff, isTr)}
                </span>
              )}
            </m.div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Backwards-compatible alias for FullDayTimeline. */
export const NoScrollDayTimeline = FullDayTimeline;

export function NoScrollWeekTimeline({
  data,
  selectedId,
  onSelectBooking,
  onSelectDay,
}: {
  data: DashboardHomeDto;
  selectedId: number | null;
  onSelectBooking: (booking: HomeBookingDto) => void;
  onSelectDay?: (dateKey: string) => void;
}) {
  const { t, i18n } = useLocale();
  const now = useNowMinute(data.timeZone, data.nowMinute);
  const { start, end } = data.window;
  const spanMinutes = Math.max(60, end - start);
  const totalTrackHeight = (spanMinutes / 60) * WEEK_HOUR_HEIGHT;
  const totalCanvasHeight = totalTrackHeight + TIMELINE_TOP_PAD + TIMELINE_BOTTOM_PAD;

  const topPx = (m: number) => {
    const clamped = Math.max(start, Math.min(end, m));
    return TIMELINE_TOP_PAD + ((clamped - start) / 60) * WEEK_HOUR_HEIGHT;
  };
  const heightPx = (dur: number) => Math.max(32, (dur / 60) * WEEK_HOUR_HEIGHT);

  const weekdayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { weekday: "short", timeZone: "UTC" }),
    [i18n.language]
  );

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let m = start; m <= end; m += 60) {
      list.push(m);
    }
    return list;
  }, [start, end]);

  const bookingsByDay = useMemo(() => {
    const map = new Map<string, HomeBookingDto[]>();
    for (const key of data.weekKeys) map.set(key, []);
    for (const b of data.bookings) {
      const arr = map.get(b.dateKey);
      if (arr) arr.push(b);
    }
    return map;
  }, [data.bookings, data.weekKeys]);

  const nowVisible = now >= start && now <= end;

  return (
    <div
      data-testid="no-scroll-week-timeline"
      className="w-full overflow-x-auto rounded-xl border border-border/50 bg-background/40 select-none dark:border-white/[0.06] dark:bg-[#131315]">
      <div className="min-w-[780px]">
        {/* Header row: 48px time gutter + 7 equal columns */}
        <div className="grid h-9 shrink-0 grid-cols-[48px_repeat(7,minmax(0,1fr))] gap-1 border-b border-border/60 pr-2 dark:border-white/[0.07]">
          <div />
          {data.weekKeys.map((key) => {
            const isToday = key === data.todayDateKey;
            const dateObj = new Date(`${key}T12:00:00Z`);
            const dayNum = dateObj.getUTCDate();
            const label = weekdayFmt.format(dateObj);
            const dayBookings = bookingsByDay.get(key) ?? [];
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  if (dayBookings[0]) onSelectBooking(dayBookings[0]);
                  onSelectDay?.(key);
                }}
                className={cn(
                  "relative flex items-center justify-center gap-1 rounded-t-md text-center text-[11px] transition-colors hover:bg-foreground/[0.04]",
                  isToday
                    ? "bg-foreground/[0.05] font-medium text-foreground dark:bg-white/[0.05]"
                    : "text-muted-foreground"
                )}>
                {isToday && (
                  <span
                    className="absolute inset-x-1 top-0 h-[2px] rounded-full bg-foreground dark:bg-[#F4F4F2]"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{label}</span>
                <span className="font-mono text-[10px] tabular-nums">{dayNum}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable full-day body grid */}
        <div className="max-h-[480px] overflow-y-auto overscroll-contain lg:max-h-[540px]">
          <div
            className="relative grid grid-cols-[48px_repeat(7,minmax(0,1fr))] gap-1 pr-2"
            style={{ height: `${totalCanvasHeight}px` }}>
            {/* Time axis column */}
            <div className="relative h-full">
              {hours.map((m) => (
                <span
                  key={m}
                  className="-translate-y-1/2 absolute right-2 font-mono text-[10px] text-muted-foreground tabular-nums"
                  style={{ top: `${topPx(m)}px` }}>
                  {fmtClock(m)}
                </span>
              ))}
            </div>

            {/* 7 day columns */}
            {data.weekKeys.map((key) => {
              const isToday = key === data.todayDateKey;
              const dayBookings = bookingsByDay.get(key) ?? [];
              return (
                <div
                  key={key}
                  onClick={() => {
                    if (dayBookings[0]) {
                      onSelectBooking(dayBookings[0]);
                    }
                    onSelectDay?.(key);
                  }}
                  className={cn(
                    "relative h-full overflow-hidden rounded-md border border-border/30 dark:border-white/[0.04]",
                    isToday && "bg-foreground/[0.03] dark:bg-white/[0.03]"
                  )}>
                  {hours.map((m) => (
                    <span
                      key={m}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 border-t border-border/35 dark:border-white/[0.045]"
                      style={{ top: `${topPx(m)}px` }}
                    />
                  ))}

                  {isToday && nowVisible && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 z-[2] border-t-2 border-foreground dark:border-[#F4F4F2]"
                      style={{ top: `${topPx(now)}px` }}
                    />
                  )}

                  {(() => {
                    const dayPositioned = assignLanes(
                      dayBookings.map((booking) => ({
                        booking,
                        start: booking.startMinute,
                        end: booking.startMinute + Math.max(15, booking.durationMinutes),
                      }))
                    );
                    const visibleDayBlocks: typeof dayPositioned = [];
                    const dayOverflows = new Map<
                      number,
                      { start: number; end: number; count: number; first: HomeBookingDto }
                    >();
                    for (const block of dayPositioned) {
                      if (block.lanes <= MAX_VISIBLE_LANES || block.lane < MAX_VISIBLE_LANES - 1) {
                        visibleDayBlocks.push(block);
                      } else {
                        const existing = dayOverflows.get(block.start);
                        if (existing) {
                          existing.count += 1;
                          existing.end = Math.max(existing.end, block.end);
                        } else {
                          dayOverflows.set(block.start, {
                            start: block.start,
                            end: block.end,
                            count: 1,
                            first: block.booking,
                          });
                        }
                      }
                    }

                    return (
                      <>
                        {visibleDayBlocks.map((block) => {
                          const b = block.booking;
                          const isSelected = b.id === selectedId;
                          const effectiveLanes = Math.min(MAX_VISIBLE_LANES, block.lanes);
                          const widthPct = 100 / effectiveLanes;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                triggerHaptic("selection");
                                onSelectBooking(b);
                              }}
                              title={`${fmtClock(b.startMinute)} · ${b.clientName ?? t("dash_unknown_client")} · ${b.service}`}
                              className={cn(
                                "tactile absolute z-[1] flex items-center gap-1 overflow-hidden rounded-[6px] border px-1.5 text-left transition-colors",
                                b.displayStatus === "no_show" || b.creditStatus === "open"
                                  ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-foreground"
                                  : isSelected
                                    ? "border-foreground bg-foreground text-background dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#121214]"
                                    : "border-border/70 bg-card text-foreground hover:border-foreground/40 dark:border-white/[0.1] dark:bg-[#222226]"
                              )}
                              style={{
                                top: `${topPx(b.startMinute) + 1}px`,
                                height: `${heightPx(b.durationMinutes) - 2}px`,
                                left: `calc(2px + (100% - 4px) * ${(block.lane * widthPct) / 100})`,
                                width: `calc((100% - 4px) * ${widthPct / 100} - ${effectiveLanes > 1 ? 2 : 0}px)`,
                              }}>
                              <span className="shrink-0 font-mono text-[10px] opacity-75 tabular-nums">
                                {fmtClock(b.startMinute)}
                              </span>
                              <span className="min-w-0 flex-1 truncate font-medium text-[11.5px] leading-none">
                                {b.clientName ?? t("dash_unknown_client")}
                              </span>
                              {b.historicalNoShowCount > 0 && (
                                <span
                                  className="size-1.5 shrink-0 rounded-full bg-[#F59E0B]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                        {Array.from(dayOverflows.values()).map((ov) => (
                          <button
                            key={`wk-ov-${key}-${ov.start}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerHaptic("selection");
                              onSelectBooking(ov.first);
                            }}
                            className="tactile absolute z-[2] flex items-center justify-center rounded-[6px] border border-border/70 bg-muted/90 font-mono font-medium text-[10px] text-foreground hover:bg-accent"
                            style={{
                              top: `${topPx(ov.start) + 1}px`,
                              height: `${heightPx(ov.end - ov.start) - 2}px`,
                              left: `calc(2px + (100% - 4px) * ${1 / MAX_VISIBLE_LANES})`,
                              width: `calc((100% - 4px) / ${MAX_VISIBLE_LANES} - 2px)`,
                            }}>
                            +{ov.count}
                          </button>
                        ))}
                      </>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CompactMonthMatrix({
  data,
  selectedDateKey,
  onSelectDay,
}: {
  data: DashboardHomeDto;
  selectedDateKey: string | null;
  onSelectDay: (cell: HomeMonthCellDto) => void;
}) {
  const { i18n } = useLocale();
  const weekdayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { weekday: "short", timeZone: "UTC" }),
    [i18n.language]
  );
  const weekdayLabels = useMemo(
    () => WEEKDAY_ANCHORS.map((d) => weekdayFmt.format(new Date(`${d}T12:00:00Z`))),
    [weekdayFmt]
  );
  const rowsCount = Math.max(5, Math.ceil(data.monthCells.length / 7));

  return (
    <div
      data-testid="compact-month-matrix"
      className="flex min-h-[320px] w-full flex-col gap-1.5 select-none sm:min-h-[380px]">
      <div className="grid shrink-0 grid-cols-7 gap-1 text-center font-mono text-[10px] text-muted-foreground">
        {weekdayLabels.map((label, idx) => (
          <span key={WEEKDAY_ANCHORS[idx]}>{label}</span>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 grid-cols-7 gap-1"
        style={{ gridTemplateRows: `repeat(${rowsCount}, minmax(52px, 1fr))` }}>
        {data.monthCells.map((cell) => {
          const isToday = cell.dateKey === data.todayDateKey;
          const isSelected = cell.dateKey === selectedDateKey;
          const fillPct =
            cell.occupancyPercent ?? (cell.bookingCount > 0 ? Math.min(100, cell.bookingCount * 20) : 0);
          return (
            <button
              key={cell.dateKey}
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onSelectDay(cell);
              }}
              className={cn(
                "tactile flex flex-col justify-between rounded-lg border p-1.5 text-left transition-colors",
                cell.inCurrentMonth
                  ? "border-border/50 bg-card/70 hover:border-foreground/30 dark:border-white/[0.06] dark:bg-[#18181B]"
                  : "border-transparent bg-transparent opacity-35",
                isToday && "ring-1 ring-foreground/40",
                isSelected && "border-foreground bg-accent dark:border-white/40 dark:bg-[#232328]"
              )}>
              <div className="flex items-start justify-between gap-1">
                <span
                  className={cn(
                    "font-mono text-[11px] leading-none tabular-nums",
                    isToday ? "font-semibold text-foreground" : "text-muted-foreground"
                  )}>
                  {cell.dayOfMonth}
                </span>
                {cell.bookingCount > 0 && (
                  <span className="rounded bg-foreground/[0.08] px-1 font-mono text-[10px] leading-tight text-foreground tabular-nums dark:bg-white/[0.08]">
                    {cell.bookingCount}
                  </span>
                )}
              </div>
              <span className="relative h-[3px] w-full overflow-hidden rounded-full bg-foreground/[0.06] dark:bg-white/[0.06]">
                {fillPct > 0 && (
                  <span
                    className="absolute inset-y-0 left-0 rounded-full bg-foreground/80 dark:bg-[#F4F4F2]/80"
                    style={{ width: `${Math.max(12, fillPct)}%` }}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
