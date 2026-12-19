"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { ArrowUpRightIcon, CopyIcon, MessageCircleIcon, PhoneIcon, PlusIcon, UserIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type {
  TeamDailyScheduleBookingDto,
  TeamDailyScheduleDto,
  TeamDailyScheduleStaffDto,
} from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { ScrollEdge, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import Link from "next/link";
import { useMemo, useState } from "react";
import {
  type ConfirmationActionHandlers,
  ConfirmationActionMenu,
  ConfirmationQuickButtons,
} from "./confirmation-actions";
import {
  ConfirmationBadge,
  type ConfirmationDisplayStatus,
  confirmationAccentBarClass,
  deriveConfirmationStatus,
} from "./confirmation-badge";
import { fmtClock, useFormatDuration } from "./primitives";

export type ConfirmationFilter = "all" | ConfirmationDisplayStatus;

export interface TeamBookingWithStaff {
  booking: TeamDailyScheduleBookingDto;
  staff: TeamDailyScheduleStaffDto;
  status: ConfirmationDisplayStatus;
}

const HOUR_HEIGHT_PX = 84;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1]?.[0] ?? ""}`.toUpperCase();
}

function formatCalledTime(
  calledAt: string | null | undefined,
  timeZone: string,
  language: string
): string | null {
  if (!calledAt) return null;
  const date = new Date(calledAt);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(language, {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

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

export function TeamDaySchedule({
  schedule,
  mode,
  filter,
  onClearFilter,
  selectedBookingId,
  onSelectBooking,
  handlers,
  nowMinute,
  isToday,
  windowRange,
  onOpenManualBooking,
}: {
  schedule: TeamDailyScheduleDto;
  mode: "schedule" | "list";
  filter: ConfirmationFilter;
  onClearFilter: () => void;
  selectedBookingId: number | null;
  onSelectBooking: (entry: TeamBookingWithStaff) => void;
  handlers: ConfirmationActionHandlers;
  nowMinute: number;
  isToday: boolean;
  windowRange: { start: number; end: number };
  onOpenManualBooking: () => void;
}) {
  const { t, i18n } = useLocale();
  const [mobileStaffId, setMobileStaffId] = useState<number | "all">("all");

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

  const mobileEntries = useMemo(
    () =>
      mobileStaffId === "all"
        ? filteredEntries
        : filteredEntries.filter((e) => e.staff.userId === mobileStaffId),
    [filteredEntries, mobileStaffId]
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
    const eh = Math.min(24, Math.max(sh + 6, Math.ceil(maxM / 60)));
    return { startHour: sh, endHour: eh };
  }, [allEntries, windowRange.end, windowRange.start]);

  const hours = useMemo(
    () => Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i),
    [startHour, endHour]
  );

  const totalHeightPx = (endHour - startHour) * HOUR_HEIGHT_PX;
  const showNowLine = isToday && nowMinute >= startHour * 60 && nowMinute <= endHour * 60;
  const nowTopPx = ((nowMinute - startHour * 60) / 60) * HOUR_HEIGHT_PX;

  if (allEntries.length === 0) {
    return (
      <PanelEmptyState
        variant="clear"
        sketch="timeline"
        compact
        title={t("dash_upcoming_empty")}
        primaryAction={
          <Button size="sm" onClick={onOpenManualBooking}>
            <PlusIcon className="size-3.5" />
            {t("dash_manual_booking_btn")}
          </Button>
        }
        className="border-0 bg-transparent shadow-none"
      />
    );
  }

  if (filteredEntries.length === 0) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 px-4 py-10 text-center">
        <p className="type-footnote text-muted-foreground">{t("dash_filter_empty")}</p>
        <Button size="sm" variant="outline" onClick={onClearFilter}>
          {t("dash_filter_clear")}
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-3">
      {schedule.staff.length <= 1 && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-xs text-muted-foreground">
          <span>{t("dash_staff_empty_hint")}</span>
          <Button size="xs" variant="ghost" render={<Link href="/ekip" />} className="shrink-0">
            {t("team")}
            <ArrowUpRightIcon className="size-3" />
          </Button>
        </div>
      )}

      {/* Confirmation List View (Desktop 5-column table, Mobile/Tablet cards) */}
      {mode === "list" ? (
        <>
          <div className="hidden w-full overflow-x-auto lg:block">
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
                      onClick={() => onSelectBooking(entry)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSelected ? "bg-accent/70" : "hover:bg-muted/35"
                      )}>
                      <TableCell className="tnum w-[72px] font-mono text-xs text-foreground">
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
                            className="truncate text-xs text-foreground leading-snug">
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
          </div>

          <div className="grid gap-2 lg:hidden">
            {filteredEntries.map((entry) => {
              const { booking, staff, status } = entry;
              const isSelected = booking.bookingId === selectedBookingId;
              const calledTime = formatCalledTime(
                booking.voiceCall?.calledAt,
                schedule.timeZone,
                i18n.language
              );
              return (
                <div
                  key={booking.bookingId}
                  onClick={() => onSelectBooking(entry)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onSelectBooking(entry);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={cn(
                    "tactile relative overflow-hidden rounded-xl border bg-card p-3.5 pl-4 text-left transition-colors",
                    isSelected ? "border-foreground bg-accent/50" : "border-border hover:border-foreground/25"
                  )}>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute inset-y-0 left-0 w-[3px]",
                      confirmationAccentBarClass(status)
                    )}
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="tnum font-mono text-xs text-muted-foreground">
                      {fmtClock(booking.startMinute)}
                    </span>
                    <div className="flex items-center gap-2">
                      {calledTime && (
                        <span className="type-micro tnum text-muted-foreground">
                          {t("confirm_called_at", { time: calledTime })}
                        </span>
                      )}
                      <ConfirmationBadge status={status} />
                    </div>
                  </div>
                  <p
                    className={cn(
                      "mt-1 line-clamp-2 font-medium text-[14px] text-foreground leading-snug",
                      status === "cancelled" && "line-through opacity-70"
                    )}>
                    {booking.customerName ?? t("dash_unknown_client")}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {booking.serviceTitle}
                    {schedule.staff.length > 1 ? ` · ${staff.name}` : ""}
                  </p>
                  {booking.customerPhone && (
                    <p className="tnum mt-0.5 font-mono text-[11.5px] text-muted-foreground">
                      {booking.customerPhone}
                    </p>
                  )}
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
        </>
      ) : (
        <>
          {/* Mobile (<768px): Staff Selector Strip + Chronological Cards */}
          <div className="grid gap-3 md:hidden">
            {schedule.staff.length > 1 && (
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setMobileStaffId("all");
                  }}
                  className={cn(
                    "tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 font-medium text-xs",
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
                        "tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 font-medium text-xs",
                        active
                          ? "border-foreground bg-foreground text-background dark:bg-[#F4F4F2] dark:text-[#121214]"
                          : "border-border bg-card text-muted-foreground"
                      )}>
                      <span className="max-w-[110px] truncate">{member.name}</span>
                      <span className="tnum font-mono text-[11px] opacity-80">{count}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid gap-2">
              {mobileEntries.map((entry) => {
                const { booking, staff, status } = entry;
                const isSelected = booking.bookingId === selectedBookingId;
                return (
                  <div
                    key={booking.bookingId}
                    onClick={() => onSelectBooking(entry)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectBooking(entry);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    className={cn(
                      "tactile relative overflow-hidden rounded-xl border bg-card p-3 pl-4 text-left transition-colors",
                      isSelected
                        ? "border-foreground bg-accent/50"
                        : "border-border hover:border-foreground/25"
                    )}>
                    <span
                      aria-hidden="true"
                      className={cn(
                        "pointer-events-none absolute inset-y-0 left-0 w-[3px]",
                        confirmationAccentBarClass(status)
                      )}
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span className="tnum font-mono text-xs text-muted-foreground">
                        {fmtClock(booking.startMinute)}
                      </span>
                      <ConfirmationBadge status={status} />
                    </div>
                    <p
                      className={cn(
                        "mt-1 truncate font-medium text-sm text-foreground",
                        status === "cancelled" && "line-through opacity-70"
                      )}>
                      {booking.customerName ?? t("dash_unknown_client")}
                    </p>
                    <p className="type-micro mt-0.5 truncate text-muted-foreground">
                      {booking.serviceTitle}
                      {mobileStaffId === "all" && schedule.staff.length > 1 ? ` · ${staff.name}` : ""}
                    </p>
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
          </div>

          {/* Desktop (>=768px): Staff Column Timeline */}
          <div className="hidden md:block">
            <div className="relative overflow-x-auto rounded-xl border border-border/70 bg-background/40">
              <div className="min-w-max">
                {/* Sticky Staff Header Row */}
                <ScrollEdge className="material-regular sticky top-0 z-20 flex border-border/60 border-b">
                  <div className="w-14 shrink-0 border-border/50 border-r px-2 py-2.5" />
                  <div className="flex flex-1 divide-x divide-border/50">
                    {schedule.staff.map((member) => {
                      const memberBookings = member.bookings.filter(
                        (b) => filter === "all" || deriveConfirmationStatus(b) === filter
                      );
                      const bookedMinutes = member.bookings.reduce((acc, b) => acc + b.durationMinutes, 0);
                      const windowMinutes = Math.max(60, (endHour - startHour) * 60);
                      const occPct = Math.min(100, Math.round((bookedMinutes / windowMinutes) * 100));

                      return (
                        <div
                          key={member.userId}
                          className="relative flex min-w-[232px] flex-1 items-center justify-between gap-2 px-3 py-2.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-muted font-medium text-[11px] text-foreground">
                              {getInitials(member.name)}
                            </span>
                            <span className="truncate font-medium text-xs text-foreground">
                              {member.name}
                            </span>
                          </div>
                          <span className="tnum shrink-0 font-mono text-xs text-muted-foreground">
                            {memberBookings.length}
                          </span>
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-border/50">
                            <span
                              className="block h-full bg-foreground/75 transition-all"
                              style={{ width: `${occPct}%` }}
                            />
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </ScrollEdge>

                {/* Timeline Grid Body */}
                <div className="relative flex" style={{ height: `${totalHeightPx}px` }}>
                  {/* Left Time Axis */}
                  <div className="relative w-14 shrink-0 border-border/50 border-r bg-background/60">
                    {hours.slice(0, -1).map((hour) => {
                      const topPx = (hour - startHour) * HOUR_HEIGHT_PX;
                      return (
                        <span
                          key={hour}
                          style={{ top: `${topPx}px` }}
                          className="type-micro tnum pointer-events-none absolute right-2 -translate-y-1/2 font-mono text-muted-foreground">
                          {`${String(hour).padStart(2, "0")}:00`}
                        </span>
                      );
                    })}
                    {showNowLine && (
                      <span
                        style={{ top: `${nowTopPx}px` }}
                        className="type-micro tnum pointer-events-none absolute right-1.5 z-20 -translate-y-1/2 rounded bg-foreground px-1 py-0.5 font-mono text-[10px] text-background dark:bg-[#F4F4F2] dark:text-[#121214]">
                        {fmtClock(nowMinute)}
                      </span>
                    )}
                  </div>

                  {/* Staff Columns */}
                  <div className="relative flex flex-1 divide-x divide-border/50">
                    {/* Horizontal hour lines */}
                    <div className="pointer-events-none absolute inset-0">
                      {hours.slice(0, -1).map((hour) => (
                        <div
                          key={hour}
                          style={{ top: `${(hour - startHour) * HOUR_HEIGHT_PX}px` }}
                          className="absolute inset-x-0 border-border/40 border-t"
                        />
                      ))}
                      {showNowLine && (
                        <div
                          style={{ top: `${nowTopPx}px` }}
                          className="absolute inset-x-0 z-10 h-px bg-foreground"
                        />
                      )}
                    </div>

                    {schedule.staff.map((member) => {
                      const memberBookings = member.bookings.filter(
                        (b) => filter === "all" || deriveConfirmationStatus(b) === filter
                      );

                      return (
                        <div key={member.userId} className="relative min-w-[232px] flex-1">
                          {memberBookings.map((booking) => {
                            const status = deriveConfirmationStatus(booking);
                            const topPx = Math.max(
                              0,
                              ((booking.startMinute - startHour * 60) / 60) * HOUR_HEIGHT_PX
                            );
                            const rawHeightPx = (Math.max(15, booking.durationMinutes) / 60) * HOUR_HEIGHT_PX;
                            const heightPx = Math.max(56, rawHeightPx - 3);
                            const isSelected = booking.bookingId === selectedBookingId;
                            const entry: TeamBookingWithStaff = { booking, staff: member, status };

                            return (
                              <div
                                key={booking.bookingId}
                                role="button"
                                tabIndex={0}
                                onClick={() => onSelectBooking(entry)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    onSelectBooking(entry);
                                  }
                                }}
                                title={`${fmtClock(booking.startMinute)} · ${booking.customerName ?? t("dash_unknown_client")} · ${booking.serviceTitle}`}
                                style={{ top: `${topPx + 1}px`, height: `${heightPx}px` }}
                                className={cn(
                                  "tactile group absolute inset-x-1.5 z-[5] flex flex-col justify-center overflow-hidden rounded-lg border bg-card px-2.5 py-1.5 pl-3 text-left transition-colors",
                                  isSelected
                                    ? "z-10 border-foreground bg-accent/80 shadow-sm"
                                    : "border-border/85 hover:border-foreground/35"
                                )}>
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "pointer-events-none absolute inset-y-0 left-0 w-[3px]",
                                    confirmationAccentBarClass(status)
                                  )}
                                />
                                <div className="flex min-w-0 items-center justify-between gap-1.5">
                                  <p
                                    className={cn(
                                      "min-w-0 flex-1 truncate font-medium text-[13px] text-foreground leading-snug",
                                      status === "cancelled" && "line-through opacity-70"
                                    )}>
                                    {booking.customerName ?? t("dash_unknown_client")}
                                  </p>
                                  <ConfirmationBadge status={status} compact />
                                </div>
                                <div className="mt-0.5 flex min-w-0 items-center gap-1 text-[11.5px] text-muted-foreground leading-tight">
                                  <span className="tnum shrink-0 font-mono text-[11px]">
                                    {fmtClock(booking.startMinute)}
                                  </span>
                                  <span aria-hidden="true" className="shrink-0">
                                    ·
                                  </span>
                                  <span className="min-w-0 flex-1 truncate">{booking.serviceTitle}</span>
                                </div>
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  onKeyDown={(e) => e.stopPropagation()}
                                  className="absolute top-1.5 right-1.5 z-10 rounded-md bg-card/95 opacity-0 backdrop-blur-xs transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                                  <ConfirmationActionMenu
                                    booking={booking}
                                    handlers={handlers}
                                    triggerClassName="size-6 rounded-md"
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function TeamBookingDetailPanel({
  entry,
  timeZone,
  handlers,
}: {
  entry: TeamBookingWithStaff | null;
  timeZone: string;
  handlers: ConfirmationActionHandlers;
}) {
  const { t, i18n } = useLocale();
  const formatDuration = useFormatDuration();

  if (!entry) {
    return (
      <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 text-center text-muted-foreground text-xs">
        <UserIcon className="size-5 opacity-40" />
        <p>{t("dash_upcoming_empty")}</p>
      </div>
    );
  }

  const { booking, staff, status } = entry;
  const calledTime = formatCalledTime(booking.voiceCall?.calledAt, timeZone, i18n.language);
  const waHref = booking.customerPhone ? `https://wa.me/${toWhatsAppDigits(booking.customerPhone)}` : null;

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-2">
        <ConfirmationBadge status={status} />
        <span className="tnum font-mono text-xs text-muted-foreground">
          {fmtClock(booking.startMinute)} · {formatDuration(booking.durationMinutes)}
        </span>
      </div>

      <div className="grid gap-2.5 rounded-xl border border-border/60 bg-muted/30 p-3">
        <div className="min-w-0">
          <p className="type-callout truncate font-semibold text-foreground">
            {booking.customerName ?? t("dash_unknown_client")}
          </p>
          <p className="type-footnote truncate text-muted-foreground">{booking.serviceTitle}</p>
        </div>

        <div className="flex items-center justify-between gap-2 border-border/60 border-t pt-2 text-xs">
          <span className="text-muted-foreground">{t("dash_col_staff")}</span>
          <span className="font-medium text-foreground">{staff.name}</span>
        </div>

        {booking.customerPhone && (
          <div className="flex items-center justify-between gap-2 border-border/60 border-t pt-2 text-xs">
            <span className="tnum font-mono text-foreground">{booking.customerPhone}</span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon-xs"
                variant="outline"
                aria-label={t("copy")}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(booking.customerPhone ?? "");
                    triggerHaptic("success");
                    showToast(t("copied"), "success");
                  } catch {
                    showToast(t("something_went_wrong"), "error");
                  }
                }}>
                <CopyIcon className="size-3" />
              </Button>
              <a
                href={`tel:${booking.customerPhone}`}
                aria-label={t("phone")}
                className="tactile inline-flex size-6 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground">
                <PhoneIcon className="size-3" />
              </a>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WhatsApp"
                  className="tactile inline-flex size-6 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:text-foreground">
                  <MessageCircleIcon className="size-3" />
                </a>
              )}
            </div>
          </div>
        )}

        {calledTime && (
          <div className="flex items-center justify-between gap-2 border-border/60 border-t pt-2 text-xs">
            <span className="text-muted-foreground">{t("dash_col_confirmation")}</span>
            <span className="tnum text-foreground">{t("confirm_called_at", { time: calledTime })}</span>
          </div>
        )}
      </div>

      <ConfirmationQuickButtons booking={booking} handlers={handlers} fullWidth />

      <Button
        size="xs"
        variant="link"
        className="justify-start px-0 text-muted-foreground"
        render={<Link href={`/booking/${booking.bookingUid}`} />}>
        {t("dash_open_booking")}
      </Button>
    </div>
  );
}
