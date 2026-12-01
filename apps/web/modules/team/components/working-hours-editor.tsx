"use client";

import { Button } from "@coss/ui/components/button";
import { Input } from "@coss/ui/components/input";
import { cn } from "@coss/ui/lib/utils";
import type { WorkingHours } from "@rondevu/features/teams/lib/workingHours";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { triggerHaptic } from "@rondevu/ui/components/fluid";

const ORDERED_DAYS = [1, 2, 3, 4, 5, 6, 0] as const;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

type DayNumber = (typeof ORDERED_DAYS)[number];

type DayEntry = {
  enabled: boolean;
  startTime: string;
  endTime: string;
};

const DAY_LABEL_KEY: Record<DayNumber, string> = {
  1: "team_day_mon",
  2: "team_day_tue",
  3: "team_day_wed",
  4: "team_day_thu",
  5: "team_day_fri",
  6: "team_day_sat",
  0: "team_day_sun",
};

function toDayMap(hours: WorkingHours): Record<DayNumber, DayEntry> {
  const result = {} as Record<DayNumber, DayEntry>;
  for (const day of ORDERED_DAYS) {
    const match = hours.find((range) => range.days.includes(day));
    result[day] = match
      ? { enabled: true, startTime: match.startTime, endTime: match.endTime }
      : { enabled: false, startTime: "09:00", endTime: "18:00" };
  }
  return result;
}

function fromDayMap(map: Record<DayNumber, DayEntry>): WorkingHours {
  const grouped = new Map<string, { days: number[]; startTime: string; endTime: string }>();
  for (const day of ORDERED_DAYS) {
    const entry = map[day];
    if (!entry.enabled) continue;
    const key = `${entry.startTime}-${entry.endTime}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.days.push(day);
    } else {
      grouped.set(key, {
        days: [day],
        startTime: entry.startTime,
        endTime: entry.endTime,
      });
    }
  }
  return Array.from(grouped.values()).map((item) => ({
    ...item,
    days: [...item.days].sort((a, b) => a - b),
  }));
}

export function validateWorkingHours(hours: WorkingHours): "empty" | "order" | null {
  if (hours.length === 0) return "empty";
  for (const range of hours) {
    if (!TIME_RE.test(range.startTime) || !TIME_RE.test(range.endTime) || range.startTime >= range.endTime) {
      return "order";
    }
  }
  return null;
}

export function WorkingHoursEditor({
  value,
  onChange,
}: {
  value: WorkingHours;
  onChange: (next: WorkingHours) => void;
}) {
  const { t } = useLocale();
  const dayMap = toDayMap(value);
  const openDays = ORDERED_DAYS.filter((d) => dayMap[d].enabled);
  const firstOpenDay = openDays[0];

  const updateDay = (day: DayNumber, patch: Partial<DayEntry>) => {
    const nextMap: Record<DayNumber, DayEntry> = {
      ...dayMap,
      [day]: { ...dayMap[day], ...patch },
    };
    onChange(fromDayMap(nextMap));
  };

  const applyFirstToAll = () => {
    if (firstOpenDay === undefined) return;
    const ref = dayMap[firstOpenDay];
    const nextMap = { ...dayMap };
    for (const day of ORDERED_DAYS) {
      if (nextMap[day].enabled) {
        nextMap[day] = { ...nextMap[day], startTime: ref.startTime, endTime: ref.endTime };
      }
    }
    onChange(fromDayMap(nextMap));
  };

  return (
    <div className="grid gap-2">
      <div className="grid gap-1.5 rounded-lg border bg-background p-2.5">
        {ORDERED_DAYS.map((day) => {
          const entry = dayMap[day];
          const invalidOrder = entry.enabled && entry.startTime >= entry.endTime;
          return (
            <div key={day} className="flex items-center justify-between gap-2 py-0.5">
              <button
                type="button"
                aria-pressed={entry.enabled}
                onClick={() => {
                  triggerHaptic("selection");
                  updateDay(day, { enabled: !entry.enabled });
                }}
                className={cn(
                  "tactile inline-flex h-7 w-14 shrink-0 items-center justify-center rounded-md border font-medium text-xs transition-colors",
                  entry.enabled
                    ? "border-foreground bg-foreground text-background"
                    : "border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                )}>
                {t(DAY_LABEL_KEY[day])}
              </button>

              {entry.enabled ? (
                <div className="flex items-center gap-1.5">
                  <Input
                    type="time"
                    size="sm"
                    value={entry.startTime}
                    onChange={(e) => updateDay(day, { startTime: e.target.value })}
                    aria-label={`${t(DAY_LABEL_KEY[day])} ${t("team_hours_start")}`}
                    aria-invalid={invalidOrder || undefined}
                    className="w-26 font-mono text-xs tabular-nums"
                  />
                  <span className="font-mono text-muted-foreground text-xs">–</span>
                  <Input
                    type="time"
                    size="sm"
                    value={entry.endTime}
                    onChange={(e) => updateDay(day, { endTime: e.target.value })}
                    aria-label={`${t(DAY_LABEL_KEY[day])} ${t("team_hours_end")}`}
                    aria-invalid={invalidOrder || undefined}
                    className="w-26 font-mono text-xs tabular-nums"
                  />
                </div>
              ) : (
                <span className="pr-1 text-muted-foreground text-xs">{t("team_day_closed")}</span>
              )}
            </div>
          );
        })}
      </div>

      {openDays.length > 1 && (
        <div className="flex justify-end">
          <Button variant="ghost" size="xs" onClick={applyFirstToAll}>
            {t("team_hours_apply_all")}
          </Button>
        </div>
      )}
    </div>
  );
}
