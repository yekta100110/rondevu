"use client";

import { cn } from "@coss/ui/lib/utils";
import { assignLanes } from "@rondevu/features/dashboard/lib/viewUtils";
import type { DashboardHomeDto, HomeBookingDto, HomeMonthCellDto } from "@rondevu/features/dashboard-home/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { useMemo } from "react";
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

function getHourStep(spanHours: number): number {
  if (spanHours <= 8) return 1;
  if (spanHours <= 14) return 2;
  return 3;
}

export function NoScrollDayTimeline({
  data,
  selectedId,
  onSelectBooking,
}: {
  data: DashboardHomeDto;
  selectedId: number | null;
  onSelectBooking: (booking: HomeBookingDto) => void;
}) {
  const { t } = useLocale();
  const now = useNowMinute(data.timeZone, data.nowMinute);
  const { start, end } = data.window;
  const spanMinutes = Math.max(60, end - start);
  const spanHours = Math.max(1, Math.round(spanMinutes / 60));
  const step = getHourStep(spanHours);

  const topPct = (m: number) => Math.max(0, Math.min(100, ((m - start) / spanMinutes) * 100));
  const heightPct = (dur: number) => Math.max(0, Math.min(100, (dur / spanMinutes) * 100));

  const hours = useMemo(() => {
    const list: { minute: number; showLabel: boolean }[] = [];
    for (let m = start; m <= end; m += 60) {
      const hourOffset = Math.round((m - start) / 60);
      list.push({
        minute: m,
        showLabel: hourOffset % step === 0 || m === end,
      });
    }
    return list;
  }, [start, end, step]);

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
    const overflowByStart = new Map<number, { start: number; end: number; count: number; first: HomeBookingDto }>();

    for (const block of positioned) {
      if (block.lanes <= 3 || block.lane < 2) {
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

  const inWorking = data.workingIntervals.some((w) => now >= w.start && now <= w.end);

  return (
    <div
      data-testid="no-scroll-day-timeline"
      className="relative h-[clamp(264px,38svh,340px)] w-full overflow-hidden select-none lg:h-[clamp(300px,42vh,396px)]">
      <div className="relative h-full w-full py-2 pr-3 pl-14">
        {/* Hour gridlines */}
        {hours.map((h) => {
          const pct = topPct(h.minute);
          return (
            <div
              key={h.minute}
              className={cn(
                "pointer-events-none absolute right-3 left-14 border-t",
                h.showLabel ? "border-border/60 dark:border-white/[0.06]" : "border-border/25 dark:border-white/[0.025]"
              )}
              style={{ top: `${pct}%` }}>
              {h.showLabel && (
                <span className="-top-2 -left-12 absolute font-mono text-[10px] text-muted-foreground tabular-nums">
                  {fmtClock(h.minute)}
                </span>
              )}
            </div>
          );
        })}

        {/* Break stripes */}
        {breaks.map((br) => {
          const pctH = heightPct(br.end - br.start);
          return (
            <div
              key={`break-${br.start}`}
              className="pointer-events-none absolute right-3 left-14 flex items-center rounded-md border border-dashed border-border/50 bg-[repeating-linear-gradient(-45deg,var(--muted)_0_5px,transparent_5px_10px)] px-3 text-[11px] text-muted-foreground"
              style={{
                top: `calc(${topPct(br.start)}% + 1px)`,
                height: `calc(${pctH}% - 2px)`,
              }}>
              {pctH >= 6 && <span className="truncate">{t("dash_break")}</span>}
            </div>
          );
        })}

        {/* Appointment blocks */}
        {visibleBlocks.map((block) => {
          const b = block.booking;
          const isSelected = b.id === selectedId;
          const effectiveLanes = Math.min(3, block.lanes);
          const widthPct = 100 / effectiveLanes;
          const pctH = heightPct(b.durationMinutes);
          const isWideBlock = pctH >= 13;
          const isTightBlock = pctH < 8;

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
                "tactile group/ev absolute z-[1] flex flex-col justify-center overflow-hidden rounded-[8px] border bg-card/95 pr-2.5 pl-3.5 text-left transition-colors duration-150",
                "border-border/70 hover:border-foreground/30 hover:bg-accent dark:border-white/[0.08] dark:bg-[#1A1A1E] dark:hover:bg-[#222227]",
                isSelected && "border-foreground bg-accent ring-1 ring-foreground/20 dark:border-white/30 dark:bg-[#242429]",
                b.displayStatus === "cancelled" && "opacity-40 line-through"
              )}
              style={{
                top: `calc(${topPct(b.startMinute)}% + 1px)`,
                height: `max(22px, calc(${pctH}% - 2px))`,
                left: `calc(56px + (100% - 56px - 12px) * ${(block.lane * widthPct) / 100})`,
                width: `calc((100% - 56px - 12px) * ${widthPct / 100} - ${effectiveLanes > 1 ? 3 : 0}px)`,
              }}>
              <span
                className={cn("absolute inset-y-1.5 left-1 w-[3px] rounded-full", statusBarClass(b))}
                aria-hidden="true"
              />
              {isWideBlock ? (
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-[12.5px] leading-tight text-foreground">
                      {b.clientName ?? t("dash_unknown_client")}
                    </span>
                    <span className="hidden shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums sm:inline">
                      {fmtClock(b.startMinute)}–{fmtClock(b.startMinute + b.durationMinutes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[11px] leading-tight text-muted-foreground">{b.service}</span>
                    {b.creditStatus === "open" && (
                      <span className="shrink-0 rounded bg-[#F59E0B]/15 px-1 py-px font-mono text-[10px] text-[#F59E0B]">
                        {t("dash_credit_badge")}
                      </span>
                    )}
                    {b.displayStatus === "no_show" && (
                      <span className="shrink-0 rounded bg-[#F59E0B]/15 px-1 py-px font-mono text-[10px] text-[#F59E0B]">
                        {t("dash_status_no_show")}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex min-w-0 items-center justify-between gap-2">
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate leading-none",
                      isTightBlock ? "text-[11px]" : "text-[12.5px]"
                    )}>
                    {isTightBlock && (
                      <span className="mr-1.5 font-mono text-[10px] text-muted-foreground tabular-nums">
                        {fmtClock(b.startMinute)}
                      </span>
                    )}
                    <span className="font-medium text-foreground">{b.clientName ?? t("dash_unknown_client")}</span>
                    {!isTightBlock && <span className="text-muted-foreground"> · {b.service}</span>}
                  </span>
                  {!isTightBlock && effectiveLanes === 1 && (
                    <span className="hidden shrink-0 font-mono text-[10.5px] text-muted-foreground tabular-nums sm:inline">
                      {fmtClock(b.startMinute)}–{fmtClock(b.startMinute + b.durationMinutes)}
                    </span>
                  )}
                </div>
              )}
            </button>
          );
        })}

        {/* Overflow (+N) pills when > 3 overlapping bookings */}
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
              top: `calc(${topPct(ov.start)}% + 1px)`,
              height: `max(22px, calc(${heightPct(ov.end - ov.start)}% - 2px))`,
              left: `calc(56px + (100% - 56px - 12px) * ${2 / 3})`,
              width: `calc((100% - 56px - 12px) / 3 - 3px)`,
            }}>
            +{ov.count}
          </button>
        ))}

        {/* Empty day state */}
        {positioned.length === 0 && (
          <div className="pointer-events-none absolute inset-y-0 right-3 left-14 flex items-center justify-center">
            <span className="rounded-full border border-border/60 bg-background/80 px-3 py-1 text-xs text-muted-foreground">
              {t("dash_no_bookings_today")}
            </span>
          </div>
        )}

        {/* Current time indicator */}
        {inWorking && now >= start && now <= end && (
          <div
            className="pointer-events-none absolute right-3 left-14 z-[3] h-0 border-t border-foreground dark:border-[#F4F4F2]"
            style={{ top: `${topPct(now)}%` }}>
            <span className="-top-[3.5px] -left-[3px] absolute size-1.5 rounded-full bg-foreground dark:bg-[#F4F4F2]" />
            <span className="-top-2 -left-[52px] absolute rounded bg-background px-1 font-medium font-mono text-[10px] text-foreground tabular-nums dark:bg-[#141414]">
              {fmtClock(now)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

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
  const { start, end } = data.window;
  const spanMinutes = Math.max(60, end - start);
  const spanHours = Math.max(1, Math.round(spanMinutes / 60));
  const step = spanHours <= 10 ? 2 : 3;

  const topPct = (m: number) => Math.max(0, Math.min(100, ((m - start) / spanMinutes) * 100));
  const heightPct = (dur: number) => Math.max(0, Math.min(100, (dur / spanMinutes) * 100));

  const weekdayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { weekday: "short", timeZone: "UTC" }),
    [i18n.language]
  );

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let m = start; m <= end; m += step * 60) {
      list.push(m);
    }
    return list;
  }, [start, end, step]);

  const bookingsByDay = useMemo(() => {
    const map = new Map<string, HomeBookingDto[]>();
    for (const key of data.weekKeys) map.set(key, []);
    for (const b of data.bookings) {
      const arr = map.get(b.dateKey);
      if (arr) arr.push(b);
    }
    return map;
  }, [data.bookings, data.weekKeys]);

  return (
    <div
      data-testid="no-scroll-week-timeline"
      className="flex h-[clamp(264px,38svh,340px)] w-full flex-col overflow-hidden select-none lg:h-[clamp(300px,42vh,396px)]">
      {/* Header row: 44px time gutter + 7 equal columns */}
      <div className="grid h-8 shrink-0 grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-1 border-b border-border/60 pr-2 dark:border-white/[0.07]">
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
                isToday ? "bg-foreground/[0.04] font-medium text-foreground dark:bg-white/[0.04]" : "text-muted-foreground"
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

      {/* Body grid: zero vertical or horizontal scroll */}
      <div className="relative grid min-h-0 flex-1 grid-cols-[44px_repeat(7,minmax(0,1fr))] gap-1 py-1.5 pr-2">
        {/* Time axis column */}
        <div className="relative h-full">
          {hours.map((m) => (
            <span
              key={m}
              className="-translate-y-1/2 absolute right-1.5 font-mono text-[10px] text-muted-foreground tabular-nums"
              style={{ top: `${topPct(m)}%` }}>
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
                  className="pointer-events-none absolute inset-x-0 border-t border-border/30 dark:border-white/[0.04]"
                  style={{ top: `${topPct(m)}%` }}
                />
              ))}

              {dayBookings.map((b) => {
                const isSelected = b.id === selectedId;
                const pctH = heightPct(Math.max(20, b.durationMinutes));
                const shortName = (b.clientName ?? t("dash_unknown_client")).split(/\s+/)[0] ?? "";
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
                      "tactile absolute inset-x-0.5 z-[1] flex items-center overflow-hidden rounded-[6px] border px-1 text-left transition-colors",
                      b.displayStatus === "no_show" || b.creditStatus === "open"
                        ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-foreground"
                        : isSelected
                          ? "border-foreground bg-foreground text-background dark:border-[#F4F4F2] dark:bg-[#F4F4F2] dark:text-[#121214]"
                          : "border-border/70 bg-card text-foreground hover:border-foreground/40 dark:border-white/[0.1] dark:bg-[#222226]"
                    )}
                    style={{
                      top: `calc(${topPct(b.startMinute)}% + 1px)`,
                      height: `max(14px, calc(${pctH}% - 2px))`,
                    }}>
                    {pctH >= 8 && (
                      <span className="hidden truncate font-medium text-[10.5px] leading-none lg:inline">
                        {shortName}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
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
      className="flex h-[clamp(280px,38vh,360px)] w-full flex-col gap-1.5 overflow-hidden select-none">
      <div className="grid shrink-0 grid-cols-7 gap-1 text-center font-mono text-[10px] text-muted-foreground">
        {weekdayLabels.map((label, idx) => (
          <span key={WEEKDAY_ANCHORS[idx]}>{label}</span>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 grid-cols-7 gap-1"
        style={{ gridTemplateRows: `repeat(${rowsCount}, minmax(0, 1fr))` }}>
        {data.monthCells.map((cell) => {
          const isToday = cell.dateKey === data.todayDateKey;
          const isSelected = cell.dateKey === selectedDateKey;
          const fillPct = cell.occupancyPercent ?? (cell.bookingCount > 0 ? Math.min(100, cell.bookingCount * 20) : 0);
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
