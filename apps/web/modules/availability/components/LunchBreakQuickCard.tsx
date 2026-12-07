"use client";

import { Button } from "@coss/ui/components/button";
import { ClockIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { TimeRange } from "@rondevu/types/schedule";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { useState } from "react";

interface LunchBreakQuickCardProps {
  availability: TimeRange[][];
  isSaving: boolean;
  onApplyBreak: (nextAvailability: TimeRange[][]) => void;
  className?: string;
}

const BREAK_PRESETS = [
  { start: "12:00", end: "13:00", label: "12:00 – 13:00" },
  { start: "12:30", end: "13:30", label: "12:30 – 13:30" },
] as const;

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

export function LunchBreakQuickCard({
  availability,
  isSaving,
  onApplyBreak,
  className,
}: LunchBreakQuickCardProps) {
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
      className={cn("rounded-2xl border border-border bg-card p-4 font-sans antialiased", className)}
      data-testid="lunch-break-quick-card">
      <div className="space-y-3">
        <div>
          <div className="flex items-center gap-2">
            <ClockIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <h3 className="font-semibold text-[14px] text-foreground leading-tight">
              {t("avail_break_title")}
            </h3>
          </div>
          <p className="mt-1 text-[12px] text-muted-foreground leading-[1.4]">{t("avail_break_desc")}</p>
        </div>

        {/* Quick presets */}
        <div className="grid grid-cols-2 gap-1.5">
          {BREAK_PRESETS.map((preset) => {
            const active = breakStart === preset.start && breakEnd === preset.end;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setBreakStart(preset.start);
                  setBreakEnd(preset.end);
                }}
                className={cn(
                  "tactile h-8 rounded-lg border px-2 font-medium text-[12px] tabular-nums transition-colors",
                  active
                    ? "border-foreground/50 bg-foreground/[0.06] text-foreground"
                    : "border-border bg-background text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                )}>
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Compact 2-column time inputs (never overflows 320px rail) */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          <input
            type="time"
            value={breakStart}
            onChange={(e) => setBreakStart(e.target.value)}
            aria-label={t("avail_break_start")}
            className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
          />
          <span className="text-[12px] text-muted-foreground" aria-hidden="true">
            –
          </span>
          <input
            type="time"
            value={breakEnd}
            onChange={(e) => setBreakEnd(e.target.value)}
            aria-label={t("avail_break_end")}
            className="h-9 w-full min-w-0 rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
          />
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isSaving}
          onClick={handleApply}
          className="w-full">
          {t("avail_break_apply")}
        </Button>
      </div>
    </section>
  );
}
