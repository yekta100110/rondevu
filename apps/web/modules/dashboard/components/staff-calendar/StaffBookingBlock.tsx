"use client";

import { CheckIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type {
  TeamDailyScheduleBookingDto,
  TeamDailyScheduleStaffDto,
} from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import { type ConfirmationActionHandlers, ConfirmationActionMenu } from "../confirmation-actions";
import {
  ConfirmationBadge,
  type ConfirmationDisplayStatus,
  confirmationAccentBarClass,
} from "../confirmation-badge";
import { fmtClock, useFormatDuration } from "../primitives";
import { formatCalledTime, type TeamBookingWithStaff } from "./types";

interface StaffBookingBlockProps {
  booking: TeamDailyScheduleBookingDto;
  staff: TeamDailyScheduleStaffDto;
  status: ConfirmationDisplayStatus;
  topPx: number;
  heightPx: number;
  lane: number;
  lanes: number;
  timeZone: string;
  isSelected: boolean;
  staggerIndex?: number;
  onSelect: (entry: TeamBookingWithStaff) => void;
  handlers: ConfirmationActionHandlers;
}

function statusCardBorderClass(status: ConfirmationDisplayStatus): string {
  switch (status) {
    case "pending":
      return "bg-card border-amber-500/35 hover:border-amber-500/60";
    case "called":
      return "bg-card border-[var(--signal-warn)]/40 hover:border-[var(--signal-warn)]/65";
    case "cancelled":
      return "bg-muted/35 border-border/50 opacity-60 hover:opacity-80";
    case "confirmed":
    case "trusted":
      return "bg-card border-border/85 hover:border-foreground/35";
  }
}

export function StaffBookingBlock({
  booking,
  staff,
  status,
  topPx,
  heightPx,
  lane,
  lanes,
  timeZone,
  isSelected,
  staggerIndex = 0,
  onSelect,
  handlers,
}: StaffBookingBlockProps) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const formatDuration = useFormatDuration();
  const entry: TeamBookingWithStaff = { booking, staff, status };
  const canQuickConfirm = status === "pending" || status === "called";

  const isMicro = heightPx < 42;
  const isLong = heightPx >= 68;

  const startClock = fmtClock(booking.startMinute);
  const endClock = fmtClock(booking.startMinute + Math.max(15, booking.durationMinutes));
  const customerLabel = booking.customerName ?? t("dash_unknown_client");
  const calledTime = formatCalledTime(booking.voiceCall?.calledAt, timeZone, i18n.language);

  const gutterPx = lanes > 1 ? 3 : 6;
  const leftExpr = `calc(${(lane / lanes) * 100}% + ${lane === 0 ? 4 : Math.ceil(gutterPx / 2)}px)`;
  const widthExpr = `calc(${100 / lanes}% - ${
    lanes === 1 ? 8 : lane === 0 || lane === lanes - 1 ? 4 + Math.ceil(gutterPx / 2) : gutterPx
  }px)`;

  const staggerDelay = Math.min(staggerIndex, 12) * 0.02;

  return (
    <div
      data-booking-block="true"
      data-booking-id={booking.bookingId}
      style={{
        top: `${topPx + 1}px`,
        height: `${heightPx}px`,
        left: leftExpr,
        width: widthExpr,
      }}
      className={cn("group absolute", isSelected ? "z-[15]" : "z-[5]")}>
      <m.button
        type="button"
        aria-pressed={isSelected}
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.default, delay: staggerDelay }
        }
        onClick={(e) => {
          e.stopPropagation();
          triggerHaptic("selection");
          onSelect(entry);
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
        }}
        title={`${startClock}–${endClock} · ${customerLabel} · ${booking.serviceTitle}`}
        className={cn(
          "tactile relative flex h-full w-full flex-col justify-center overflow-hidden rounded-lg border pl-2.5 pr-2 text-left transition-colors",
          isMicro ? "py-0.5" : isLong ? "justify-start py-1.5" : "py-1",
          isSelected
            ? "border-foreground bg-accent/70 shadow-sm"
            : statusCardBorderClass(status)
        )}>
        {isSelected && (
          <m.span
            layoutId="staff-selected-ring"
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-lg ring-[1.5px] ring-inset ring-foreground"
          />
        )}
        {/* 3px semantic left bar */}
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 w-[3px]",
            confirmationAccentBarClass(status)
          )}
        />

      {isMicro ? (
        /* Tier 1 — Micro block (< 42px) */
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="tnum shrink-0 font-mono text-[10.5px] text-muted-foreground">{startClock}</span>
          <span
            className={cn(
              "min-w-0 flex-1 truncate font-medium text-[12px] text-foreground leading-none",
              status === "cancelled" && "line-through opacity-75"
            )}>
            {customerLabel}
          </span>
          <ConfirmationBadge status={status} compact />
        </div>
      ) : isLong ? (
        /* Tier 3 — Long block (>= 68px) */
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <p
              className={cn(
                "min-w-0 flex-1 truncate font-medium text-[12.5px] text-foreground leading-tight",
                status === "cancelled" && "line-through opacity-75"
              )}>
              {customerLabel}
            </p>
            <ConfirmationBadge status={status} compact={lanes > 1} />
          </div>
          <p className="truncate text-[11.5px] text-foreground/85 leading-snug">{booking.serviceTitle}</p>
          <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-muted-foreground leading-tight">
            <span className="tnum shrink-0 font-mono">
              {startClock}–{endClock}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tnum shrink-0">{formatDuration(booking.durationMinutes)}</span>
            {calledTime && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tnum truncate">{t("confirm_called_at", { time: calledTime })}</span>
              </>
            )}
          </div>
        </div>
      ) : (
        /* Tier 2 — Standard block (42px – 67px) */
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex min-w-0 items-center justify-between gap-1.5">
            <p
              className={cn(
                "min-w-0 flex-1 truncate font-medium text-[12.5px] text-foreground leading-tight",
                status === "cancelled" && "line-through opacity-75"
              )}>
              {customerLabel}
            </p>
            <ConfirmationBadge status={status} compact />
          </div>
          <div className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground leading-tight">
            <span className="tnum shrink-0 font-mono text-[10.5px]">
              {startClock}–{endClock}
            </span>
            <span aria-hidden="true" className="shrink-0">
              ·
            </span>
            <span className="min-w-0 flex-1 truncate">{booking.serviceTitle}</span>
          </div>
        </div>
      )}
      </m.button>

      {/* Non-overlapping hover quick-action capsule */}
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-none absolute top-1 right-1 z-20 flex items-center gap-0.5 rounded-md border border-border/80 bg-card/95 p-0.5 opacity-0 shadow-xs backdrop-blur-xs transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
        {canQuickConfirm && (
          <button
            type="button"
            disabled={handlers.isMutating}
            aria-label={t("confirm_action_approve")}
            title={t("confirm_action_approve")}
            onClick={(e) => {
              e.stopPropagation();
              handlers.onConfirm(booking);
            }}
            className="tactile inline-flex size-6 items-center justify-center rounded-[5px] text-emerald-600 transition-colors hover:bg-emerald-500/15 disabled:opacity-50 dark:text-emerald-400">
            <CheckIcon className="size-3.5" />
          </button>
        )}
        <ConfirmationActionMenu
          booking={booking}
          handlers={handlers}
          triggerClassName="size-6 rounded-[5px]"
        />
      </div>
    </div>
  );
}
