"use client";

import { Button } from "@coss/ui/components/button";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type {
  TeamDailyScheduleDto,
  TeamDailyScheduleStaffDto,
} from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { OriginPopover, triggerHaptic } from "@rondevu/ui/components/fluid";
import { useMemo, useState } from "react";
import {
  type ConfirmationActionHandlers,
  ConfirmationActionMenu,
  ConfirmationQuickButtons,
} from "../confirmation-actions";
import { ConfirmationBadge, confirmationAccentBarClass } from "../confirmation-badge";
import { fmtClock, Segmented, useFormatDuration } from "../primitives";
import {
  type ConfirmationFilter,
  type EmptySlotSelection,
  formatCalledTime,
  formatShortDateLabel,
  shiftDateKey,
  type TeamBookingWithStaff,
} from "./types";

interface StaffMobileAgendaProps {
  schedule: TeamDailyScheduleDto;
  allEntries: TeamBookingWithStaff[];
  filteredEntries: TeamBookingWithStaff[];
  counts: Record<ConfirmationFilter, number>;
  filter: ConfirmationFilter;
  onFilterChange: (next: ConfirmationFilter) => void;
  mode: "schedule" | "list";
  onModeChange: (next: "schedule" | "list") => void;
  dateKey: string;
  todayDateKey: string;
  isToday: boolean;
  onDateChange: (nextDateKey: string) => void;
  selectedBookingId: number | null;
  onSelectBooking: (entry: TeamBookingWithStaff) => void;
  onSelectEmptySlot: (slot: EmptySlotSelection) => void;
  handlers: ConfirmationActionHandlers;
  startHour: number;
  endHour: number;
  onOpenManualBooking: () => void;
}

type AgendaRow =
  | { kind: "booking"; entry: TeamBookingWithStaff }
  | {
      kind: "gap";
      key: string;
      startMinute: number;
      endMinute: number;
      durationMinutes: number;
      staff: TeamDailyScheduleStaffDto;
    };

export function StaffMobileAgenda({
  schedule,
  filteredEntries,
  counts,
  filter,
  onFilterChange,
  mode,
  onModeChange,
  dateKey,
  todayDateKey,
  isToday,
  onDateChange,
  selectedBookingId,
  onSelectBooking,
  onSelectEmptySlot,
  handlers,
  startHour,
  endHour,
  onOpenManualBooking,
}: StaffMobileAgendaProps) {
  const { t, i18n } = useLocale();
  const formatDuration = useFormatDuration();
  const [mobileStaffId, setMobileStaffId] = useState<number | "all">("all");

  const shortDate = useMemo(() => formatShortDateLabel(dateKey, i18n.language), [dateKey, i18n.language]);

  const modeOptions = useMemo(
    () => [
      { value: "schedule" as const, label: t("dash_cal_view_calendar") },
      { value: "list" as const, label: t("dash_cal_view_list") },
    ],
    [t]
  );

  const filterLabels: Record<ConfirmationFilter, string> = {
    all: t("confirm_status_all"),
    pending: t("confirm_status_pending"),
    called: t("confirm_status_called"),
    confirmed: t("confirm_status_confirmed"),
    trusted: t("confirm_status_trusted"),
    cancelled: t("confirm_status_cancelled"),
  };

  const selectedStaffObj = useMemo(
    () => (mobileStaffId === "all" ? null : (schedule.staff.find((s) => s.userId === mobileStaffId) ?? null)),
    [mobileStaffId, schedule.staff]
  );

  const staffEntries = useMemo(
    () =>
      mobileStaffId === "all"
        ? filteredEntries
        : filteredEntries.filter((e) => e.staff.userId === mobileStaffId),
    [filteredEntries, mobileStaffId]
  );

  // Gap-aware agenda rows: insert >= 30 min touchable gaps when a single staff is selected & filter === "all"
  const agendaRows = useMemo<AgendaRow[]>(() => {
    const rows: AgendaRow[] = [];
    const showGaps = Boolean(selectedStaffObj && filter === "all" && mode === "schedule");
    const windowStart = startHour * 60;
    const windowEnd = endHour * 60;

    if (!showGaps || !selectedStaffObj) {
      for (const entry of staffEntries) {
        rows.push({ kind: "booking", entry });
      }
      return rows;
    }

    if (staffEntries.length === 0) {
      rows.push({
        kind: "gap",
        key: `gap-full-${selectedStaffObj.userId}`,
        startMinute: windowStart,
        endMinute: windowEnd,
        durationMinutes: Math.max(30, windowEnd - windowStart),
        staff: selectedStaffObj,
      });
      return rows;
    }

    let cursor = windowStart;
    for (const entry of staffEntries) {
      const bStart = entry.booking.startMinute;
      const bEnd = bStart + Math.max(15, entry.booking.durationMinutes);
      if (bStart - cursor >= 30) {
        rows.push({
          kind: "gap",
          key: `gap-${cursor}-${bStart}`,
          startMinute: cursor,
          endMinute: bStart,
          durationMinutes: bStart - cursor,
          staff: selectedStaffObj,
        });
      }
      rows.push({ kind: "booking", entry });
      if (bEnd > cursor) cursor = bEnd;
    }

    if (windowEnd - cursor >= 30) {
      rows.push({
        kind: "gap",
        key: `gap-${cursor}-${windowEnd}`,
        startMinute: cursor,
        endMinute: windowEnd,
        durationMinutes: windowEnd - cursor,
        staff: selectedStaffObj,
      });
    }

    return rows;
  }, [endHour, filter, mode, selectedStaffObj, staffEntries, startHour]);

  const filterMenuItems: Array<{ value: ConfirmationFilter; dotClass?: string }> = [
    { value: "all" },
    { value: "pending", dotClass: "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset" },
    { value: "called", dotClass: "bg-[var(--signal-warn)]" },
    { value: "confirmed", dotClass: "bg-emerald-500/90" },
    { value: "trusted", dotClass: "bg-emerald-500/90" },
    { value: "cancelled", dotClass: "bg-muted-foreground/40" },
  ];

  return (
    <div data-testid="staff-mobile-agenda" className="grid gap-3 p-3 md:hidden">
      {/* Row 1: Single-line Date Navigation + Today + Quick Add */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1">
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            aria-label={t("dash_date_prev")}
            onClick={() => {
              triggerHaptic("selection");
              onDateChange(shiftDateKey(dateKey, -1));
            }}
            className="size-8 rounded-lg">
            <ChevronLeftIcon className="size-4" />
          </Button>
          <span className="tnum px-1.5 font-medium text-foreground text-xs">{shortDate}</span>
          <Button
            type="button"
            size="icon-xs"
            variant="outline"
            aria-label={t("dash_date_next")}
            onClick={() => {
              triggerHaptic("selection");
              onDateChange(shiftDateKey(dateKey, 1));
            }}
            className="size-8 rounded-lg">
            <ChevronRightIcon className="size-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          {!isToday && (
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                triggerHaptic("selection");
                onDateChange(todayDateKey);
              }}
              className="h-8 rounded-lg px-2.5 text-xs">
              {t("dash_period_today")}
            </Button>
          )}
          <Button
            type="button"
            size="icon-xs"
            aria-label={t("dash_new_booking")}
            onClick={() => {
              triggerHaptic("light");
              if (selectedStaffObj) {
                onSelectEmptySlot({
                  staffUserId: selectedStaffObj.userId,
                  staffName: selectedStaffObj.name,
                  startMinute: startHour * 60,
                  startTimeHHMM: fmtClock(startHour * 60),
                });
              } else {
                onOpenManualBooking();
              }
            }}
            className="size-8 rounded-lg">
            <PlusIcon className="size-4" />
          </Button>
        </div>
      </div>

      {/* Row 2: Single Horizontal Scroll Strip — Staff Selector ONLY */}
      {schedule.staff.length > 1 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setMobileStaffId("all");
            }}
            className={cn(
              "tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 font-medium text-xs transition-colors",
              mobileStaffId === "all"
                ? "border-foreground bg-foreground text-background dark:bg-[#F4F4F2] dark:text-[#121214]"
                : "border-border bg-card text-muted-foreground"
            )}>
            <span>{t("dash_staff_all")}</span>
            <span className="tnum font-mono text-[11px] opacity-80">{filteredEntries.length}</span>
          </button>
          {schedule.staff.map((member) => {
            const count = filteredEntries.filter((e) => e.staff.userId === member.userId).length;
            const active = mobileStaffId === member.userId;
            return (
              <button
                key={member.userId}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setMobileStaffId(member.userId);
                }}
                className={cn(
                  "tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 font-medium text-xs transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background dark:bg-[#F4F4F2] dark:text-[#121214]"
                    : "border-border bg-card text-muted-foreground"
                )}>
                <span className="max-w-[116px] truncate">{member.name}</span>
                <span className="tnum font-mono text-[11px] opacity-80">{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Row 3: Compact Status Filter Popover + Calendar/List Switch */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <OriginPopover
            align="start"
            sideOffset={6}
            className="w-52 p-1.5"
            trigger={
              <button
                type="button"
                className={cn(
                  "tactile inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs transition-colors",
                  filter !== "all"
                    ? "border-foreground/40 bg-foreground/[0.08] font-medium text-foreground"
                    : "border-border bg-card text-muted-foreground"
                )}>
                <span>
                  {t("dash_cal_filter_label")}: {filterLabels[filter]}
                </span>
                <span className="tnum font-mono text-[11px] opacity-75">{counts[filter]}</span>
                <ChevronDownIcon className="size-3.5 opacity-70" />
              </button>
            }>
            {(close) => (
              <div className="flex flex-col gap-0.5" role="menu">
                {filterMenuItems.map((opt) => {
                  const active = filter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      onClick={() => {
                        triggerHaptic("selection");
                        onFilterChange(opt.value);
                        close();
                      }}
                      className={cn(
                        "tactile flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]",
                        active ? "font-medium text-foreground" : "text-muted-foreground"
                      )}>
                      <span className="inline-flex items-center gap-2">
                        <CheckIcon className={cn("size-3", active ? "opacity-100" : "opacity-0")} />
                        {opt.dotClass && (
                          <span className={cn("size-1.5 rounded-full", opt.dotClass)} aria-hidden="true" />
                        )}
                        <span>{filterLabels[opt.value]}</span>
                      </span>
                      <span className="tnum font-mono text-[11px] text-muted-foreground">
                        {counts[opt.value]}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </OriginPopover>

          {filter !== "all" && (
            <button
              type="button"
              aria-label={t("dash_filter_clear")}
              onClick={() => {
                triggerHaptic("selection");
                onFilterChange("all");
              }}
              className="tactile inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground">
              <XIcon className="size-3.5" />
            </button>
          )}
        </div>

        <Segmented
          value={mode}
          options={modeOptions}
          onChange={onModeChange}
          label={t("dash_view_label")}
          layoutId="staff-mobile-mode"
          className="inline-flex h-8"
        />
      </div>

      {/* Agenda Content */}
      {agendaRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-border/70 border-dashed bg-muted/15 px-4 py-8 text-center">
          <p className="type-footnote text-muted-foreground">
            {filter !== "all" ? t("dash_filter_empty") : t("dash_cal_empty_day_hint")}
          </p>
          {filter !== "all" ? (
            <Button size="sm" variant="outline" onClick={() => onFilterChange("all")}>
              {t("dash_filter_clear")}
            </Button>
          ) : (
            <Button size="sm" onClick={onOpenManualBooking}>
              <PlusIcon className="size-3.5" />
              {t("dash_manual_booking_btn")}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          {agendaRows.map((row) => {
            if (row.kind === "gap") {
              return (
                <button
                  key={row.key}
                  type="button"
                  data-testid="mobile-free-gap"
                  onClick={() => {
                    triggerHaptic("selection");
                    onSelectEmptySlot({
                      staffUserId: row.staff.userId,
                      staffName: row.staff.name,
                      startMinute: row.startMinute,
                      startTimeHHMM: fmtClock(row.startMinute),
                      suggestedDurationMinutes: Math.min(60, row.durationMinutes),
                    });
                  }}
                  className="tactile flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-border/80 border-dashed bg-muted/20 px-3.5 py-2 text-left transition-colors hover:border-foreground/35 hover:bg-muted/35">
                  <span className="tnum truncate text-muted-foreground text-xs">
                    <span className="font-mono text-foreground/80">
                      {fmtClock(row.startMinute)} – {fmtClock(row.endMinute)}
                    </span>
                    {" · "}
                    {t("dash_cal_free_gap", { duration: formatDuration(row.durationMinutes) })}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground text-xs">
                    <PlusIcon className="size-3.5" />
                    {t("dash_cal_slot_add_hint")}
                  </span>
                </button>
              );
            }

            const { booking, staff, status } = row.entry;
            const isSelected = booking.bookingId === selectedBookingId;
            const calledTime = formatCalledTime(
              booking.voiceCall?.calledAt,
              schedule.timeZone,
              i18n.language
            );

            return (
              <div
                key={booking.bookingId}
                onClick={() => onSelectBooking(row.entry)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectBooking(row.entry);
                  }
                }}
                role="button"
                tabIndex={0}
                className={cn(
                  "tactile relative overflow-hidden rounded-xl border bg-card p-3 pl-4 text-left transition-colors",
                  isSelected ? "border-foreground bg-accent/50" : "border-border hover:border-foreground/25"
                )}>
                <span
                  aria-hidden="true"
                  className={cn(
                    "pointer-events-none absolute inset-y-0 left-0 w-[3px]",
                    confirmationAccentBarClass(status)
                  )}
                />
                <div className="flex items-start gap-3">
                  {/* Left time + duration column */}
                  <div className="w-12 shrink-0 pt-0.5">
                    <p className="tnum font-medium font-mono text-foreground text-xs leading-tight">
                      {fmtClock(booking.startMinute)}
                    </p>
                    <p className="tnum mt-0.5 text-[10.5px] text-muted-foreground leading-tight">
                      {formatDuration(booking.durationMinutes)}
                    </p>
                  </div>

                  {/* Right booking content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          "truncate font-medium text-foreground text-sm leading-snug",
                          status === "cancelled" && "line-through opacity-70"
                        )}>
                        {booking.customerName ?? t("dash_unknown_client")}
                      </p>
                      <ConfirmationBadge status={status} compact />
                    </div>
                    <p className="mt-0.5 truncate text-muted-foreground text-xs">
                      {booking.serviceTitle}
                      {mobileStaffId === "all" && schedule.staff.length > 1 ? ` · ${staff.name}` : ""}
                      {calledTime ? ` · ${t("confirm_called_at", { time: calledTime })}` : ""}
                    </p>
                  </div>
                </div>

                <div
                  className="mt-2.5 flex items-center justify-between gap-2 border-border/60 border-t pt-2"
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => e.stopPropagation()}>
                  <ConfirmationQuickButtons booking={booking} handlers={handlers} />
                  <ConfirmationActionMenu booking={booking} handlers={handlers} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
