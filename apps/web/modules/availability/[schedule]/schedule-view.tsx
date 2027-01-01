"use client";

import { Button } from "@coss/ui/components/button";
import { Switch } from "@coss/ui/components/switch";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CopyIcon,
  GlobeIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { SaveBar } from "@rondevu/features/settings/SaveBar";
import { withErrorFromUnknown } from "@rondevu/lib/getClientErrorFromUnknown";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { HttpError } from "@rondevu/lib/http-error";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import type { TimeRange } from "@rondevu/types/schedule";
import {
  CountUp,
  OriginPopover,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { revalidateAvailabilityList } from "app/(use-page-wrapper)/(main-nav)/availability/actions";
import { revalidateSchedulePage } from "app/(use-page-wrapper)/availability/[schedule]/actions";
import { AnimatePresence, m } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { BookingLimitsCard } from "../components/BookingLimitsCard";
import { LunchBreakQuickCard } from "../components/LunchBreakQuickCard";

type PageProps = {
  scheduleData: RouterOutputs["viewer"]["availability"]["schedule"]["get"];
  travelSchedulesData: RouterOutputs["viewer"]["travelSchedules"]["get"];
};

const DAY_KEYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"] as const;

const WORKDAY_INDICES = [1, 2, 3, 4, 5] as const;

function utcDateToHHMM(d: Date | string): string {
  const date = new Date(d);
  const h = String(date.getUTCHours()).padStart(2, "0");
  const m = String(date.getUTCMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function hhmmToUtcDate(hhmm: string): Date {
  const [hStr, mStr] = hhmm.split(":");
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const m = Math.max(0, Math.min(59, Number(mStr) || 0));
  return new Date(Date.UTC(1970, 0, 1, h, m, 0));
}

function cloneAvailability(avail: TimeRange[][]): TimeRange[][] {
  return Array.from({ length: 7 }, (_, i) =>
    (avail[i] ?? []).map((r) => ({
      start: new Date(r.start),
      end: new Date(r.end),
    }))
  );
}

function formatDateKey(date: Date | string, locale: string): string {
  return new Date(date).toLocaleDateString(locale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function CopyDayPopover({
  sourceDay,
  orderedDays,
  onCopy,
}: {
  sourceDay: number;
  orderedDays: number[];
  onCopy: (targetDays: number[]) => void;
}) {
  const { t } = useLocale();
  const [selectedDays, setSelectedDays] = useState<number[]>([]);

  const toggleDay = (dayIdx: number) => {
    triggerHaptic("selection");
    setSelectedDays((prev) => (prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx]));
  };

  return (
    <OriginPopover
      align="end"
      sideOffset={6}
      className="w-60 p-3 font-sans antialiased"
      trigger={
        <button
          type="button"
          title={t("avail_copy_to_other_days")}
          aria-label={t("avail_copy_to_other_days")}
          data-testid={`copy-day-${sourceDay}`}
          className="tactile inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          <CopyIcon className="size-3.5" aria-hidden="true" />
        </button>
      }>
      {(close) => (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-medium text-[12px] text-foreground">{t("avail_copy_to_other_days")}</span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                setSelectedDays(WORKDAY_INDICES.filter((d) => d !== sourceDay));
              }}
              className="flex-1 rounded-md border border-border bg-background px-2 py-1 font-medium text-[11px] text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground">
              {t("avail_copy_weekdays")}
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                setSelectedDays(orderedDays.filter((d) => d !== sourceDay));
              }}
              className="flex-1 rounded-md border border-border bg-background px-2 py-1 font-medium text-[11px] text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground">
              {t("avail_copy_all_days")}
            </button>
          </div>

          <div className="space-y-1">
            {orderedDays.map((dayIdx) => {
              const isSelf = dayIdx === sourceDay;
              const checked = isSelf || selectedDays.includes(dayIdx);
              return (
                <label
                  key={dayIdx}
                  className={cn(
                    "flex items-center gap-2 rounded-md px-2 py-1 text-[13px]",
                    isSelf ? "cursor-default opacity-50" : "cursor-pointer hover:bg-muted/60"
                  )}>
                  <input
                    type="checkbox"
                    disabled={isSelf}
                    checked={checked}
                    onChange={() => toggleDay(dayIdx)}
                    className="size-3.5 rounded border-border accent-foreground"
                  />
                  <span className="text-foreground">{t(DAY_KEYS[dayIdx])}</span>
                </label>
              );
            })}
          </div>

          <Button
            type="button"
            size="sm"
            disabled={selectedDays.length === 0}
            className="w-full"
            onClick={() => {
              onCopy(selectedDays);
              setSelectedDays([]);
              close();
            }}>
            {t("apply")}
          </Button>
        </div>
      )}
    </OriginPopover>
  );
}

export const AvailabilitySettingsWebWrapper = ({ scheduleData: schedule }: PageProps) => {
  const searchParams = useSearchParams();
  const { t, i18n } = useLocale();
  const router = useRouter();
  const utils = trpc.useUtils();
  const me = useMeQuery();
  const { reducedMotion } = useAccessibilityPrefs();
  const fromEventType = searchParams?.get("fromEventType");
  const scheduleId = schedule.id;

  const [name, setName] = useState(schedule.name);
  const [isDefault, setIsDefault] = useState(schedule.isDefault);
  const [availability, setAvailability] = useState<TimeRange[][]>(() =>
    cloneAvailability(schedule.availability)
  );
  const [previousAvailability, setPreviousAvailability] = useState<TimeRange[][] | null>(null);
  const [dateOverrides, setDateOverrides] = useState<Array<{ ranges: TimeRange[] }>>(
    () => schedule.dateOverrides ?? []
  );
  const [isDirty, setIsDirty] = useState(false);
  const [pulsedDays, setPulsedDays] = useState<number[]>([]);

  const weeklyOpenHours = useMemo(() => {
    let totalMinutes = 0;
    for (const dayRanges of availability) {
      for (const r of dayRanges ?? []) {
        const start = new Date(r.start);
        const end = new Date(r.end);
        const startMin = start.getUTCHours() * 60 + start.getUTCMinutes();
        const endMin = end.getUTCHours() * 60 + end.getUTCMinutes();
        if (endMin > startMin) {
          totalMinutes += endMin - startMin;
        }
      }
    }
    return Math.round(totalMinutes / 60);
  }, [availability]);

  const triggerDayPulse = (days: number[]) => {
    setPulsedDays(days);
    window.setTimeout(() => {
      setPulsedDays((curr) => curr.filter((d) => !days.includes(d)));
    }, 700);
  };

  // Date override inline form state
  const [showOverrideForm, setShowOverrideForm] = useState(false);
  const [overrideDate, setOverrideDate] = useState("");
  const [overrideClosed, setOverrideClosed] = useState(true);
  const [overrideStart, setOverrideStart] = useState("09:00");
  const [overrideEnd, setOverrideEnd] = useState("17:00");

  useEffect(() => {
    setName(schedule.name);
    setIsDefault(schedule.isDefault);
    setAvailability(cloneAvailability(schedule.availability));
    setDateOverrides(schedule.dateOverrides ?? []);
    setIsDirty(false);
  }, [schedule.id, schedule.name, schedule.isDefault, schedule.availability, schedule.dateOverrides]);

  const orderedDays = useMemo(() => {
    return me.data?.weekStart === "Sunday" ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 0];
  }, [me.data?.weekStart]);

  const updateMutation = trpc.viewer.availability.schedule.update.useMutation({
    onSuccess: async ({ prevDefaultId, currentDefaultId, ...data }) => {
      if (prevDefaultId && currentDefaultId && prevDefaultId !== currentDefaultId) {
        utils.viewer.availability.schedule.get.invalidate({ scheduleId: prevDefaultId });
        utils.viewer.availability.schedule.get.refetch({ scheduleId: prevDefaultId });
      }
      utils.viewer.availability.schedule.get.invalidate({ scheduleId: data.schedule.id });
      revalidateSchedulePage(scheduleId);
      utils.viewer.availability.list.invalidate();
      revalidateAvailabilityList();
      setIsDirty(false);
      setPreviousAvailability(null);
      triggerHaptic("success");
      showToast(
        t("availability_updated_successfully", {
          scheduleName: data.schedule.name,
        }),
        "success"
      );
    },
    onError: (err) => {
      const message =
        err instanceof HttpError
          ? `${err.statusCode}: ${err.message}`
          : err.message || t("something_went_wrong");
      showToast(message, "error");
    },
  });

  const deleteMutation = trpc.viewer.availability.schedule.delete.useMutation({
    onError: withErrorFromUnknown((err) => {
      showToast(err.message, "error");
    }),
    onSettled: () => {
      utils.viewer.availability.list.invalidate();
    },
    onSuccess: () => {
      showToast(t("schedule_deleted_successfully"), "success");
      revalidateAvailabilityList();
      router.push("/availability");
    },
  });

  const handleSave = () => {
    if (!name.trim()) {
      showToast(t("schedule_name_cannot_be_empty"), "error");
      return;
    }
    if (!scheduleId) return;
    updateMutation.mutate({
      scheduleId,
      name: name.trim(),
      timeZone: schedule.timeZone,
      isDefault,
      schedule: availability,
      dateOverrides: dateOverrides.flatMap((o) => o.ranges),
    });
  };

  const handleDiscard = () => {
    triggerHaptic("selection");
    setName(schedule.name);
    setIsDefault(schedule.isDefault);
    setAvailability(cloneAvailability(schedule.availability));
    setDateOverrides(schedule.dateOverrides ?? []);
    setPreviousAvailability(null);
    setIsDirty(false);
  };

  const toggleDayEnabled = (dayIdx: number, enabled: boolean) => {
    triggerHaptic("selection");
    setAvailability((prev) => {
      const next = cloneAvailability(prev);
      next[dayIdx] = enabled ? [{ start: hhmmToUtcDate("09:00"), end: hhmmToUtcDate("18:00") }] : [];
      return next;
    });
    setIsDirty(true);
  };

  const updateRangeTime = (dayIdx: number, rangeIdx: number, edge: "start" | "end", hhmm: string) => {
    setAvailability((prev) => {
      const next = cloneAvailability(prev);
      const target = next[dayIdx]?.[rangeIdx];
      if (!target) return prev;
      target[edge] = hhmmToUtcDate(hhmm);
      return next;
    });
    setIsDirty(true);
  };

  const addRangeToDay = (dayIdx: number) => {
    triggerHaptic("selection");
    setAvailability((prev) => {
      const next = cloneAvailability(prev);
      const existing = next[dayIdx] ?? [];
      const lastEnd = existing.length > 0 ? new Date(existing[existing.length - 1].end) : null;
      const startHour = lastEnd ? Math.min(22, lastEnd.getUTCHours() + 1) : 9;
      const endHour = Math.min(23, startHour + 2);
      next[dayIdx] = [
        ...existing,
        {
          start: new Date(Date.UTC(1970, 0, 1, startHour, 0, 0)),
          end: new Date(Date.UTC(1970, 0, 1, endHour, 0, 0)),
        },
      ];
      return next;
    });
    setIsDirty(true);
  };

  const removeRangeFromDay = (dayIdx: number, rangeIdx: number) => {
    triggerHaptic("selection");
    setAvailability((prev) => {
      const next = cloneAvailability(prev);
      next[dayIdx] = (next[dayIdx] ?? []).filter((_, idx) => idx !== rangeIdx);
      return next;
    });
    setIsDirty(true);
  };

  const copyDayToTargets = (sourceDay: number, targetDays: number[]) => {
    triggerHaptic("selection");
    setPreviousAvailability(cloneAvailability(availability));
    setAvailability((prev) => {
      const next = cloneAvailability(prev);
      const sourceRanges = next[sourceDay] ?? [];
      for (const target of targetDays) {
        next[target] = sourceRanges.map((r) => ({
          start: new Date(r.start),
          end: new Date(r.end),
        }));
      }
      return next;
    });
    triggerDayPulse(targetDays);
    setIsDirty(true);
    showToast(t("avail_copied_to_days_toast"), "success");
  };

  const applyMondayToWeekdays = () => {
    const mondayRanges = availability[1] ?? [];
    if (mondayRanges.length === 0) {
      showToast(t("avail_monday_empty_toast"), "error");
      return;
    }
    triggerHaptic("selection");
    setPreviousAvailability(cloneAvailability(availability));
    setAvailability((prev) => {
      const next = cloneAvailability(prev);
      for (const dayIdx of [2, 3, 4, 5]) {
        next[dayIdx] = mondayRanges.map((r) => ({
          start: new Date(r.start),
          end: new Date(r.end),
        }));
      }
      return next;
    });
    triggerDayPulse([2, 3, 4, 5]);
    setIsDirty(true);
    showToast(t("avail_applied_weekdays_toast"), "success");
  };

  const handleAddOverride = () => {
    if (!overrideDate) return;
    const [y, m, d] = overrideDate.split("-").map(Number);
    if (!y || !m || !d) return;
    const start = overrideClosed
      ? new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
      : (() => {
          const [h, min] = overrideStart.split(":").map(Number);
          return new Date(Date.UTC(y, m - 1, d, h || 0, min || 0, 0));
        })();
    const end = overrideClosed
      ? new Date(Date.UTC(y, m - 1, d, 0, 0, 0))
      : (() => {
          const [h, min] = overrideEnd.split(":").map(Number);
          return new Date(Date.UTC(y, m - 1, d, h || 0, min || 0, 0));
        })();

    triggerHaptic("selection");
    setDateOverrides((prev) => [...prev, { ranges: [{ start, end }] }]);
    setShowOverrideForm(false);
    setOverrideDate("");
    setIsDirty(true);
  };

  const removeOverride = (index: number) => {
    triggerHaptic("selection");
    setDateOverrides((prev) => prev.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  return (
    <div className="mx-auto max-w-[1080px] space-y-6 pb-24 font-sans antialiased">
      {/* Clean Page Header */}
      <header className="flex flex-col gap-4 border-border/60 border-b pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => (fromEventType ? router.back() : router.push("/availability"))}
            aria-label={t("back")}>
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
          </Button>
          <div className="min-w-0 flex-1">
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setIsDirty(true);
              }}
              aria-label={t("schedule_name")}
              className="w-full max-w-[360px] truncate rounded-lg border border-transparent bg-transparent px-1.5 py-0.5 font-semibold text-[20px] text-foreground tracking-[-0.015em] outline-none transition-colors hover:border-border focus:border-foreground focus:bg-card"
            />
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1.5 text-[12px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <GlobeIcon className="size-3.5" aria-hidden="true" />
                {schedule.timeZone || "Europe/Istanbul"}
              </span>
              <span aria-hidden="true" className="text-muted-foreground/45">
                ·
              </span>
              <span data-testid="weekly-capacity-summary" className="tabular-nums">
                Haftalık{" "}
                <CountUp to={weeklyOpenHours} className="font-semibold text-foreground tabular-nums" /> saat
                açık ·{" "}
                <CountUp
                  to={dateOverrides.length}
                  className="font-semibold text-foreground tabular-nums"
                />{" "}
                özel izin günü
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-muted-foreground">
            <span>{t("set_to_default")}</span>
            <Switch
              checked={isDefault}
              disabled={schedule.isDefault}
              onCheckedChange={(checked) => {
                triggerHaptic("selection");
                setIsDefault(Boolean(checked));
                setIsDirty(true);
              }}
            />
          </label>

          {!schedule.isDefault && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={deleteMutation.isPending}
              onClick={() => scheduleId && deleteMutation.mutate({ scheduleId })}
              aria-label={t("delete")}
              className="text-muted-foreground hover:text-destructive">
              <Trash2Icon className="size-4" aria-hidden="true" />
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            disabled={updateMutation.isPending || !isDirty}
            data-testid="save-schedule-btn"
            onClick={handleSave}>
            {updateMutation.isPending ? t("saving") : t("save")}
          </Button>
        </div>
      </header>

      {/* 2-Column Clean Architecture */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Left Main Column: Weekly Working Hours */}
        <section
          className="overflow-hidden rounded-2xl border border-border bg-card"
          data-testid="weekly-hours-card">
          {/* Card top bar with bulk action */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-border/60 border-b px-5 py-3.5">
            <div>
              <h2 className="font-semibold text-[15px] text-foreground">{t("avail_weekly_hours_title")}</h2>
              <p className="text-[12px] text-muted-foreground">{t("avail_weekly_hours_subtitle")}</p>
            </div>

            <div className="flex items-center gap-2">
              {previousAvailability && (
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => {
                    triggerHaptic("selection");
                    setAvailability(previousAvailability);
                    setPreviousAvailability(null);
                  }}>
                  {t("undo")}
                </Button>
              )}
              <Button
                type="button"
                size="xs"
                variant="outline"
                data-testid="apply-weekdays-btn"
                onClick={applyMondayToWeekdays}>
                <CopyIcon className="size-3.5" aria-hidden="true" />
                {t("avail_apply_all_weekdays")}
              </Button>
            </div>
          </div>

          {/* 7 Day Rows — flat divide-y, zero nested clutter */}
          <div className="divide-y divide-border/60">
            {orderedDays.map((dayIdx) => {
              const ranges = availability[dayIdx] ?? [];
              const isOpen = ranges.length > 0;
              const isPulsed = pulsedDays.includes(dayIdx);
              return (
                <m.div
                  key={dayIdx}
                  layout={!reducedMotion}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  data-testid={`availability-day-${dayIdx}`}
                  className="relative flex min-h-[56px] flex-col gap-3 overflow-hidden px-5 py-3 sm:flex-row sm:items-start sm:gap-4">
                  <AnimatePresence>
                    {isPulsed && !reducedMotion && (
                      <m.div
                        key="copy-pulse"
                        aria-hidden="true"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: [0, 0.9, 0] }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.65, ease: "easeOut" }}
                        className="pointer-events-none absolute inset-0 bg-foreground/[0.06]"
                      />
                    )}
                  </AnimatePresence>
                  {/* Switch + Fixed-width day name */}
                  <div className="flex shrink-0 items-center gap-3 sm:w-[144px] sm:pt-1.5">
                    <Switch
                      checked={isOpen}
                      onCheckedChange={(checked) => toggleDayEnabled(dayIdx, Boolean(checked))}
                      aria-label={t(DAY_KEYS[dayIdx])}
                    />
                    <span
                      className={cn(
                        "font-medium text-[13px]",
                        isOpen ? "text-foreground" : "text-muted-foreground"
                      )}>
                      {t(DAY_KEYS[dayIdx])}
                    </span>
                  </div>

                  {/* Time ranges or "Kapalı" */}
                  <m.div
                    layout={!reducedMotion}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                    className="min-w-0 flex-1">
                    <AnimatePresence mode="wait" initial={false}>
                      {!isOpen ? (
                        <m.p
                          key="closed"
                          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 3 }}
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                          className="pt-1.5 text-[13px] text-muted-foreground">
                          {t("unavailable")}
                        </m.p>
                      ) : (
                        <m.div
                          key="open"
                          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                          className="space-y-2">
                          {ranges.map((range, rangeIdx) => (
                            <div key={rangeIdx} className="flex flex-wrap items-center gap-2">
                              <input
                                type="time"
                                value={utcDateToHHMM(range.start)}
                                onChange={(e) => updateRangeTime(dayIdx, rangeIdx, "start", e.target.value)}
                                aria-label={`${t(DAY_KEYS[dayIdx])} ${t("avail_start_time")}`}
                                className="h-9 w-[112px] rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                              />
                              <span className="text-[12px] text-muted-foreground" aria-hidden="true">
                                –
                              </span>
                              <input
                                type="time"
                                value={utcDateToHHMM(range.end)}
                                onChange={(e) => updateRangeTime(dayIdx, rangeIdx, "end", e.target.value)}
                                aria-label={`${t(DAY_KEYS[dayIdx])} ${t("avail_end_time")}`}
                                className="h-9 w-[112px] rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                              />

                              {rangeIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => removeRangeFromDay(dayIdx, rangeIdx)}
                                  aria-label={t("remove")}
                                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-destructive">
                                  <XIcon className="size-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          ))}
                        </m.div>
                      )}
                    </AnimatePresence>
                  </m.div>

                  {/* Row Actions: + Add range & Copy to other days */}
                  {isOpen && (
                    <div className="flex shrink-0 items-center gap-1 sm:pt-0.5">
                      <button
                        type="button"
                        onClick={() => addRangeToDay(dayIdx)}
                        title={t("avail_add_interval")}
                        aria-label={t("avail_add_interval")}
                        className="tactile inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                        <PlusIcon className="size-3.5" aria-hidden="true" />
                      </button>
                      <CopyDayPopover
                        sourceDay={dayIdx}
                        orderedDays={orderedDays}
                        onCopy={(targets) => copyDayToTargets(dayIdx, targets)}
                      />
                    </div>
                  )}
                </m.div>
              );
            })}
          </div>
        </section>

        {/* Right Sticky Utility Rail (320px): Lunch Break, Date Overrides, Booking Limits */}
        <aside className="space-y-4 lg:sticky lg:top-20">
          {/* 1. Lunch Break Quick Card (moved into right utility rail) */}
          <LunchBreakQuickCard
            availability={availability}
            isSaving={updateMutation.isPending}
            onApplyBreak={(nextAvailability) => {
              setPreviousAvailability(cloneAvailability(availability));
              setAvailability(nextAvailability);
              setIsDirty(true);
              if (!scheduleId) return;
              updateMutation.mutate({
                scheduleId,
                name: name.trim() || schedule.name,
                timeZone: schedule.timeZone,
                isDefault,
                schedule: nextAvailability,
                dateOverrides: dateOverrides.flatMap((o) => o.ranges),
              });
            }}
          />

          {/* 2. Date Overrides Card */}
          <section className="rounded-2xl border border-border bg-card p-4" data-testid="date-overrides-card">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-[14px] text-foreground leading-tight">
                  {t("date_overrides")}
                </h3>
                <p className="mt-1 text-[12px] text-muted-foreground leading-[1.4]">
                  {t("avail_overrides_short_desc")}
                </p>
              </div>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setShowOverrideForm((prev) => !prev)}>
                <PlusIcon className="size-3.5" aria-hidden="true" />
                {t("add")}
              </Button>
            </div>

            {showOverrideForm && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-border/70 bg-background/70 p-3">
                <input
                  type="date"
                  value={overrideDate}
                  onChange={(e) => setOverrideDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-2.5 text-[13px] text-foreground tabular-nums outline-none focus:border-foreground"
                />
                <label className="flex cursor-pointer items-center justify-between gap-2 text-[12px] text-foreground">
                  <span>{t("mark_unavailable")}</span>
                  <Switch checked={overrideClosed} onCheckedChange={(v) => setOverrideClosed(Boolean(v))} />
                </label>
                {!overrideClosed && (
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    <input
                      type="time"
                      value={overrideStart}
                      onChange={(e) => setOverrideStart(e.target.value)}
                      className="h-8 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-[12px] tabular-nums outline-none focus:border-foreground"
                    />
                    <span className="text-[12px] text-muted-foreground">–</span>
                    <input
                      type="time"
                      value={overrideEnd}
                      onChange={(e) => setOverrideEnd(e.target.value)}
                      className="h-8 w-full min-w-0 rounded-lg border border-border bg-background px-2 text-[12px] tabular-nums outline-none focus:border-foreground"
                    />
                  </div>
                )}
                <div className="flex justify-end gap-1.5 pt-1">
                  <Button type="button" size="xs" variant="ghost" onClick={() => setShowOverrideForm(false)}>
                    {t("cancel")}
                  </Button>
                  <Button type="button" size="xs" disabled={!overrideDate} onClick={handleAddOverride}>
                    {t("apply")}
                  </Button>
                </div>
              </div>
            )}

            {dateOverrides.length > 0 ? (
              <ul className="mt-3 divide-y divide-border/60">
                {dateOverrides.map((override, idx) => {
                  const first = override.ranges[0];
                  if (!first) return null;
                  const isClosed =
                    utcDateToHHMM(first.start) === "00:00" && utcDateToHHMM(first.end) === "00:00";
                  return (
                    <li key={idx} className="flex items-center justify-between gap-2 py-2 text-[12px]">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground tabular-nums">
                          {formatDateKey(first.start, i18n.language)}
                        </p>
                        <p className="text-muted-foreground tabular-nums">
                          {isClosed
                            ? t("unavailable")
                            : override.ranges
                                .map((r) => `${utcDateToHHMM(r.start)} – ${utcDateToHHMM(r.end)}`)
                                .join(", ")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeOverride(idx)}
                        aria-label={t("remove")}
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive">
                        <Trash2Icon className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              !showOverrideForm && (
                <div className="mt-3 flex items-center gap-2 rounded-xl border border-border/60 border-dashed px-3 py-2.5 text-[12px] text-muted-foreground">
                  <CalendarIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{t("avail_overrides_empty")}</span>
                </div>
              )
            )}
          </section>

          {/* 3. Booking Limits Card (Compact collapsible summary in rail) */}
          <BookingLimitsCard compact />
        </aside>
      </div>

      {/* Shared .material-regular sticky SaveBar */}
      <SaveBar
        position="fixed"
        isDirty={isDirty}
        isSaving={updateMutation.isPending}
        onSave={handleSave}
        onDiscard={handleDiscard}
        dirtyLabel={t("avail_unsaved_changes")}
        discardLabel={t("discard")}
        saveLabel={t("save")}
        savingLabel={t("saving")}
      />
    </div>
  );
};
