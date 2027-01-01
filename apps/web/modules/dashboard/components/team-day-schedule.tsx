"use client";

import { Button } from "@coss/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { ArrowUpRightIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TeamDailyScheduleDto } from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type ConfirmationActionHandlers,
  ConfirmationActionMenu,
  ConfirmationQuickButtons,
} from "./confirmation-actions";
import { ConfirmationBadge, deriveConfirmationStatus } from "./confirmation-badge";
import { fmtClock } from "./primitives";
import { StaffCalendarToolbar } from "./staff-calendar/StaffCalendarToolbar";
import { StaffMobileAgenda } from "./staff-calendar/StaffMobileAgenda";
import { StaffTimelineGrid, type StaffTimelineGridHandle } from "./staff-calendar/StaffTimelineGrid";
import { TeamBookingInspectorContent } from "./staff-calendar/TeamBookingInspector";
import {
  type CalendarDensity,
  type ConfirmationFilter,
  DENSITY_HOUR_HEIGHT,
  DENSITY_STORAGE_KEY,
  type EmptySlotSelection,
  formatCalledTime,
  getInitials,
  shiftDateKey,
  type TeamBookingWithStaff,
  type TeamDayScheduleProps,
} from "./staff-calendar/types";

export type {
  CalendarDensity,
  ConfirmationFilter,
  EmptySlotSelection,
  TeamBookingWithStaff,
  TeamDayScheduleProps,
};
export {
  TeamBookingInspectorContent,
  TeamBookingInspectorDrawer,
} from "./staff-calendar/TeamBookingInspector";

export function computeConfirmationCounts(
  schedule: TeamDailyScheduleDto
): Record<ConfirmationFilter, number> {
  const counts: Record<ConfirmationFilter, number> = {
    all: 0,
    pending: 0,
    called: 0,
    confirmed: 0,
    trusted: 0,
    cancelled: 0,
  };
  for (const member of schedule.staff) {
    for (const booking of member.bookings) {
      const status = deriveConfirmationStatus(booking);
      counts.all += 1;
      counts[status] += 1;
    }
  }
  return counts;
}

export function ConfirmationFilterStrip({
  filter,
  onFilterChange,
  counts,
}: {
  filter: ConfirmationFilter;
  onFilterChange: (next: ConfirmationFilter) => void;
  counts: Record<ConfirmationFilter, number>;
}) {
  const { t } = useLocale();
  const options: { value: ConfirmationFilter; label: string; dotClass?: string }[] = [
    { value: "all", label: t("confirm_status_all") },
    {
      value: "pending",
      label: t("confirm_status_pending"),
      dotClass: "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset",
    },
    { value: "called", label: t("confirm_status_called"), dotClass: "bg-[var(--signal-warn)]" },
    { value: "confirmed", label: t("confirm_status_confirmed"), dotClass: "bg-emerald-500/90" },
    { value: "trusted", label: t("confirm_status_trusted"), dotClass: "bg-emerald-500/90" },
    { value: "cancelled", label: t("confirm_status_cancelled"), dotClass: "bg-muted-foreground/35" },
  ];

  return (
    <div
      className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
      role="tablist"
      aria-label={t("dash_col_confirmation")}>
      {options.map((opt) => {
        const active = filter === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              triggerHaptic("selection");
              onFilterChange(opt.value);
            }}
            className={cn(
              "tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 font-medium text-xs transition-colors",
              active
                ? "border-foreground bg-foreground text-background dark:bg-[#F4F4F2] dark:text-[#121214]"
                : "border-border bg-card text-muted-foreground hover:border-foreground/25 hover:text-foreground"
            )}>
            {opt.dotClass && (
              <span className={cn("size-1.5 shrink-0 rounded-full", opt.dotClass)} aria-hidden="true" />
            )}
            <span>{opt.label}</span>
            <span
              className={cn("tnum font-mono text-[11px]", active ? "opacity-80" : "text-muted-foreground")}>
              {counts[opt.value]}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function readStoredDensity(): CalendarDensity {
  if (typeof window === "undefined") return "comfortable";
  try {
    const raw = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (raw === "compact" || raw === "comfortable" || raw === "spacious") return raw;
  } catch {
    // ignore storage errors
  }
  return "comfortable";
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[role='dialog'], [role='menu'], [role='listbox']"));
}

export function TeamDaySchedule({
  schedule,
  mode,
  onModeChange,
  filter,
  onFilterChange,
  selectedBookingId,
  onSelectBooking,
  onSelectEmptySlot,
  handlers,
  nowMinute,
  isToday,
  dateKey,
  todayDateKey,
  onDateChange,
  windowRange,
  onOpenManualBooking,
}: TeamDayScheduleProps) {
  const { t, i18n } = useLocale();
  const gridRef = useRef<StaffTimelineGridHandle | null>(null);
  const prevDateKeyRef = useRef<string>(dateKey);
  const pendingScrollToNowRef = useRef(false);
  const [dateDirection, setDateDirection] = useState<1 | -1>(1);
  const [density, setDensity] = useState<CalendarDensity>("comfortable");
  const [focusedStaffUserId, setFocusedStaffUserId] = useState<number | null>(null);
  const [hiddenStaffIds, setHiddenStaffIds] = useState<number[]>([]);
  const [nowOutOfView, setNowOutOfView] = useState(false);

  useEffect(() => {
    if (dateKey !== prevDateKeyRef.current) {
      setDateDirection(dateKey > prevDateKeyRef.current ? 1 : -1);
      prevDateKeyRef.current = dateKey;
    }
  }, [dateKey]);

  useEffect(() => {
    if (isToday && pendingScrollToNowRef.current) {
      pendingScrollToNowRef.current = false;
      requestAnimationFrame(() => gridRef.current?.scrollToNow());
    }
  }, [isToday, schedule.dateKey]);

  useEffect(() => {
    setDensity(readStoredDensity());
  }, []);

  const handleDensityChange = useCallback((next: CalendarDensity) => {
    setDensity(next);
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const counts = useMemo(() => computeConfirmationCounts(schedule), [schedule]);

  const allEntries = useMemo<TeamBookingWithStaff[]>(() => {
    const list: TeamBookingWithStaff[] = [];
    for (const member of schedule.staff) {
      for (const booking of member.bookings) {
        list.push({
          booking,
          staff: member,
          status: deriveConfirmationStatus(booking),
        });
      }
    }
    return list.sort((a, b) => a.booking.startMinute - b.booking.startMinute);
  }, [schedule.staff]);

  const filteredEntries = useMemo(
    () => (filter === "all" ? allEntries : allEntries.filter((e) => e.status === filter)),
    [allEntries, filter]
  );

  const { startHour, endHour } = useMemo(() => {
    let minM = windowRange.start;
    let maxM = windowRange.end;
    for (const e of allEntries) {
      if (e.booking.startMinute < minM) minM = e.booking.startMinute;
      const endM = e.booking.startMinute + Math.max(15, e.booking.durationMinutes);
      if (endM > maxM) maxM = endM;
    }
    const sh = Math.max(0, Math.floor(minM / 60));
    const eh = Math.min(24, Math.max(sh + 8, Math.ceil(maxM / 60)));
    return { startHour: sh, endHour: eh };
  }, [allEntries, windowRange.end, windowRange.start]);

  const focusedStaff = useMemo(
    () =>
      focusedStaffUserId !== null
        ? (schedule.staff.find((s) => s.userId === focusedStaffUserId) ?? null)
        : null,
    [focusedStaffUserId, schedule.staff]
  );

  const visibleStaff = useMemo(() => {
    if (focusedStaff) return [focusedStaff];
    const filtered = schedule.staff.filter((s) => !hiddenStaffIds.includes(s.userId));
    return filtered.length > 0 ? filtered : schedule.staff;
  }, [focusedStaff, hiddenStaffIds, schedule.staff]);

  const handleToggleStaffVisibility = useCallback(
    (userId: number) => {
      setHiddenStaffIds((prev) => {
        if (prev.includes(userId)) {
          return prev.filter((id) => id !== userId);
        }
        // Keep at least one staff column visible
        if (schedule.staff.length - prev.length <= 1) return prev;
        return [...prev, userId];
      });
    },
    [schedule.staff.length]
  );

  const handleToggleFocusStaff = useCallback((userId: number) => {
    setFocusedStaffUserId((prev) => (prev === userId ? null : userId));
  }, []);

  // Desktop keyboard shortcuts (when focus is outside inputs/dialogs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableElement(e.target)) return;

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        triggerHaptic("selection");
        onDateChange(shiftDateKey(dateKey, -1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        triggerHaptic("selection");
        onDateChange(shiftDateKey(dateKey, 1));
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        triggerHaptic("selection");
        if (!isToday) {
          pendingScrollToNowRef.current = true;
          onDateChange(todayDateKey);
        } else {
          gridRef.current?.scrollToNow();
        }
      } else if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        triggerHaptic("light");
        onOpenManualBooking();
      } else if (e.key === "1") {
        e.preventDefault();
        triggerHaptic("selection");
        onModeChange("schedule");
      } else if (e.key === "2") {
        e.preventDefault();
        triggerHaptic("selection");
        onModeChange("list");
      } else if (e.key === "Escape") {
        if (selectedBookingId !== null) {
          e.preventDefault();
          onSelectBooking(null);
        } else if (focusedStaffUserId !== null) {
          e.preventDefault();
          setFocusedStaffUserId(null);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    dateKey,
    focusedStaffUserId,
    isToday,
    onDateChange,
    onModeChange,
    onOpenManualBooking,
    onSelectBooking,
    selectedBookingId,
    todayDateKey,
  ]);

  const hourHeightPx = DENSITY_HOUR_HEIGHT[density];

  return (
    <div
      data-testid="team-day-schedule"
      className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-[inset_0_1px_0_var(--glass-specular)]">
      {/* Desktop/Tablet Single-Row Operational Toolbar */}
      <StaffCalendarToolbar
        dateKey={dateKey}
        todayDateKey={todayDateKey}
        isToday={isToday}
        onDateChange={onDateChange}
        filter={filter}
        onFilterChange={onFilterChange}
        counts={counts}
        mode={mode}
        onModeChange={onModeChange}
        density={density}
        onDensityChange={handleDensityChange}
        staff={schedule.staff}
        hiddenStaffIds={hiddenStaffIds}
        onToggleStaffVisibility={handleToggleStaffVisibility}
        onShowAllStaff={() => setHiddenStaffIds([])}
        focusedStaff={focusedStaff}
        onClearFocus={() => setFocusedStaffUserId(null)}
        showJumpNow={nowOutOfView}
        onJumpNow={() => gridRef.current?.scrollToNow()}
      />

      {/* Subtle single-staff hint */}
      {schedule.staff.length <= 1 && (
        <div className="flex items-center justify-between gap-2 border-[var(--hairline)] border-b bg-muted/20 px-3 py-1.5 text-muted-foreground text-xs">
          <span>{t("dash_staff_empty_hint")}</span>
          <Button size="xs" variant="ghost" render={<Link href="/ekip" />} className="shrink-0">
            {t("team")}
            <ArrowUpRightIcon className="size-3" />
          </Button>
        </div>
      )}

      {/* Subtle Empty Day Hint (never hides columns!) */}
      {mode === "schedule" && allEntries.length === 0 && (
        <div
          data-testid="empty-day-hint"
          className="hidden items-center justify-between gap-2 border-[var(--hairline)] border-b bg-muted/15 px-3 py-1.5 text-muted-foreground text-xs md:flex">
          <span>{t("dash_cal_empty_day_hint")}</span>
        </div>
      )}

      {/* Subtle Empty Filter Hint in Schedule Mode */}
      {mode === "schedule" && allEntries.length > 0 && filteredEntries.length === 0 && (
        <div className="hidden items-center justify-between gap-2 border-[var(--hairline)] border-b bg-muted/20 px-3 py-1.5 text-muted-foreground text-xs md:flex">
          <span>{t("dash_filter_empty")}</span>
          <Button size="xs" variant="outline" onClick={() => onFilterChange("all")}>
            {t("dash_filter_clear")}
          </Button>
        </div>
      )}

      {/* Mobile (<768px): Gap-Aware Time Agenda (works for both schedule and list modes) */}
      <StaffMobileAgenda
        schedule={schedule}
        allEntries={allEntries}
        filteredEntries={filteredEntries}
        counts={counts}
        filter={filter}
        onFilterChange={onFilterChange}
        mode={mode}
        onModeChange={onModeChange}
        dateKey={dateKey}
        todayDateKey={todayDateKey}
        isToday={isToday}
        onDateChange={onDateChange}
        selectedBookingId={selectedBookingId}
        onSelectBooking={(entry) => onSelectBooking(entry)}
        onSelectEmptySlot={onSelectEmptySlot}
        handlers={handlers}
        startHour={startHour}
        endHour={endHour}
        onOpenManualBooking={onOpenManualBooking}
      />

      {/* Desktop/Tablet (>=768px): Schedule Grid OR Confirmation List Table */}
      {mode === "list" ? (
        <div className="hidden w-full overflow-x-auto md:block">
          {filteredEntries.length === 0 ? (
            <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 px-4 py-10 text-center">
              <p className="type-footnote text-muted-foreground">
                {filter !== "all" ? t("dash_filter_empty") : t("dash_cal_empty_day_hint")}
              </p>
              {filter !== "all" && (
                <Button size="sm" variant="outline" onClick={() => onFilterChange("all")}>
                  {t("dash_filter_clear")}
                </Button>
              )}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[72px]">{t("dash_col_time")}</TableHead>
                  <TableHead className="min-w-[200px]">{t("dash_col_customer")}</TableHead>
                  <TableHead className="min-w-[180px]">{t("dash_col_service")}</TableHead>
                  <TableHead className="w-[136px]">{t("dash_col_confirmation")}</TableHead>
                  <TableHead className="w-auto text-right">{t("dash_col_actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEntries.map((entry) => {
                  const { booking, staff, status } = entry;
                  const isSelected = booking.bookingId === selectedBookingId;
                  const calledTime = formatCalledTime(
                    booking.voiceCall?.calledAt,
                    schedule.timeZone,
                    i18n.language
                  );
                  return (
                    <TableRow
                      key={booking.bookingId}
                      onClick={() => onSelectBooking(isSelected ? null : entry)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSelected ? "bg-accent/70" : "hover:bg-muted/35"
                      )}>
                      <TableCell className="tnum w-[72px] font-mono text-foreground text-xs">
                        {fmtClock(booking.startMinute)}
                      </TableCell>
                      <TableCell className="min-w-[200px]">
                        <div className="min-w-0">
                          <p
                            title={booking.customerName ?? t("dash_unknown_client")}
                            className={cn(
                              "truncate font-medium text-[13px] text-foreground leading-snug",
                              status === "cancelled" && "line-through opacity-70"
                            )}>
                            {booking.customerName ?? t("dash_unknown_client")}
                          </p>
                          {booking.customerPhone && (
                            <p className="tnum font-mono text-[11.5px] text-muted-foreground">
                              {booking.customerPhone}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="min-w-[180px]">
                        <div className="min-w-0">
                          <p
                            title={booking.serviceTitle}
                            className="truncate text-foreground text-xs leading-snug">
                            {booking.serviceTitle}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5">
                            <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-border bg-muted font-medium text-[9px] text-foreground">
                              {getInitials(staff.name)}
                            </span>
                            <span className="truncate text-[11.5px] text-muted-foreground">{staff.name}</span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="w-[136px]">
                        <div className="grid gap-0.5">
                          <ConfirmationBadge status={status} />
                          {calledTime && (
                            <span className="type-micro tnum text-muted-foreground">
                              {t("confirm_called_at", { time: calledTime })}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="w-auto text-right">
                        <div
                          className="inline-flex items-center justify-end gap-1"
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => e.stopPropagation()}>
                          <ConfirmationQuickButtons booking={booking} handlers={handlers} />
                          <ConfirmationActionMenu booking={booking} handlers={handlers} />
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      ) : (
        <StaffTimelineGrid
          ref={gridRef}
          schedule={schedule}
          visibleStaff={visibleStaff}
          filter={filter}
          selectedBookingId={selectedBookingId}
          onSelectBooking={onSelectBooking}
          onSelectEmptySlot={onSelectEmptySlot}
          handlers={handlers}
          startHour={startHour}
          endHour={endHour}
          hourHeightPx={hourHeightPx}
          nowMinute={nowMinute}
          isToday={isToday}
          focusedStaffUserId={focusedStaffUserId}
          onToggleFocusStaff={handleToggleFocusStaff}
          onNowVisibilityChange={setNowOutOfView}
          dateDirection={dateDirection}
        />
      )}
    </div>
  );
}

/** Backwards-compatible export for any caller expecting TeamBookingDetailPanel. */
export function TeamBookingDetailPanel({
  entry,
  timeZone,
  handlers,
  onClose,
}: {
  entry: TeamBookingWithStaff | null;
  timeZone: string;
  handlers: ConfirmationActionHandlers;
  onClose?: () => void;
}) {
  if (!entry) return null;
  return (
    <TeamBookingInspectorContent
      entry={entry}
      timeZone={timeZone}
      handlers={handlers}
      onClose={onClose}
      showCloseButton={Boolean(onClose)}
    />
  );
}
