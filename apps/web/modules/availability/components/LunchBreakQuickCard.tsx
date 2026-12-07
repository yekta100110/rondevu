"use client";

import { Button } from "@coss/ui/components/button";
import { ClockIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { TimeRange } from "@rondevu/types/schedule";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { useState } from "react";

interface LunchBreakQuickCardProps {
  availability: TimeRange[][];
  isSaving: boolean;
  onApplyBreak: (nextAvailability: TimeRange[][]) => void;
}

function parseHHMM(hhmm: string): { h: number; m: number } {
  const [hStr, mStr] = hhmm.split(":");
  return {
    h: Math.max(0, Math.min(23, Number(hStr) || 0)),
    m: Math.max(0, Math.min(59, Number(mStr) || 0)),
  };
}

function minutesOfUtcDay(d: Date): number {
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

function withUtcMinutes(base: Date, totalMinutes: number): Date {
  const next = new Date(base);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  next.setUTCHours(h, m, 0, 0);
  return next;
}

export function splitAvailabilityWithBreak(
  availability: TimeRange[][],
  breakStartHHMM: string,
  breakEndHHMM: string
): TimeRange[][] {
  const bStart = parseHHMM(breakStartHHMM);
  const bEnd = parseHHMM(breakEndHHMM);
  const bStartMin = bStart.h * 60 + bStart.m;
  const bEndMin = bEnd.h * 60 + bEnd.m;
  if (bEndMin <= bStartMin) return availability;

  return availability.map((dayRanges) => {
    const nextRanges: TimeRange[] = [];
    for (const range of dayRanges) {
      const startDate = new Date(range.start);
      const endDate = new Date(range.end);
      const rStart = minutesOfUtcDay(startDate);
      const rEnd = minutesOfUtcDay(endDate);

      if (bEndMin <= rStart || bStartMin >= rEnd) {
        nextRanges.push({ start: startDate, end: endDate });
        continue;
      }
      if (bStartMin > rStart) {
        nextRanges.push({ start: startDate, end: withUtcMinutes(startDate, bStartMin) });
      }
      if (bEndMin < rEnd) {
        nextRanges.push({ start: withUtcMinutes(startDate, bEndMin), end: endDate });
      }
    }
    return nextRanges;
  });
}

export function LunchBreakQuickCard({ availability, isSaving, onApplyBreak }: LunchBreakQuickCardProps) {
  const { t } = useLocale();
  const [breakStart, setBreakStart] = useState("12:00");
  const [breakEnd, setBreakEnd] = useState("13:00");

  const handleApply = () => {
    const bStart = parseHHMM(breakStart);
    const bEnd = parseHHMM(breakEnd);
    if (bEnd.h * 60 + bEnd.m <= bStart.h * 60 + bStart.m) return;
    triggerHaptic("selection");
    const next = splitAvailabilityWithBreak(availability, breakStart, breakEnd);
    onApplyBreak(next);
  };

  return (
    <section
      className="rounded-2xl border border-border bg-card p-5 shadow-[inset_0_1px_0_var(--glass-specular)] sm:p-6"
      data-testid="lunch-break-quick-card">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <ClockIcon className="size-4 text-muted-foreground" />
            <h3 className="font-semibold text-foreground text-sm">{t("avail_break_title")}</h3>
          </div>
          <p className="mt-1 text-muted-foreground text-xs">{t("avail_break_desc")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="time"
            value={breakStart}
            onChange={(e) => setBreakStart(e.target.value)}
            aria-label={t("avail_break_start")}
            className="h-9 rounded-lg border border-border bg-background px-2.5 font-mono text-foreground text-xs outline-none focus:ring-2 focus:ring-ring"
          />
          <span className="text-muted-foreground text-xs">–</span>
          <input
            type="time"
            value={breakEnd}
            onChange={(e) => setBreakEnd(e.target.value)}
            aria-label={t("avail_break_end")}
            className="h-9 rounded-lg border border-border bg-background px-2.5 font-mono text-foreground text-xs outline-none focus:ring-2 focus:ring-ring"
          />
          <Button size="sm" variant="outline" disabled={isSaving} onClick={handleApply}>
            {t("avail_break_apply")}
          </Button>
        </div>
      </div>
    </section>
  );
}
