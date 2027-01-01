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
import { BookingHoverPreviewCard, useBookingHoverPreview } from "../booking-hover-preview";
import { type ConfirmationActionHandlers, ConfirmationActionMenu } from "../confirmation-actions";
import {
  ConfirmationBadge,
  type ConfirmationDisplayStatus,
  confirmationAccentBarClass,
} from "../confirmation-badge";
import { fmtClock, useFormatDuration } from "../primitives";
import { formatCalledTime, getCardTier, type TeamBookingWithStaff } from "./types";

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

function statusCardSurfaceClass(status: ConfirmationDisplayStatus): string {
  switch (status) {
    case "pending":
      return "bg-card border-amber-500/30 hover:bg-[var(--surface-elevated)] hover:border-amber-500/55";
    case "called":
      return "bg-card border-[var(--signal-warn)]/35 hover:bg-[var(--surface-elevated)] hover:border-[var(--signal-warn)]/60";
    case "cancelled":
      return "bg-card/60 border-[var(--border)] opacity-45 hover:opacity-70";
    case "confirmed":
    case "trusted":
      return "bg-card border-[var(--border)] hover:bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]";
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
  const { anchorRect, hoverHandlers, closePreview } = useBookingHoverPreview();

  const entry: TeamBookingWithStaff = { booking, staff, status };
  const canQuickConfirm = status === "pending" || status === "called";
  const tier = getCardTier(heightPx);

  const startClock = fmtClock(booking.startMinute);
  const endClock = fmtClock(booking.startMinute + Math.max(15, booking.durationMinutes));
  const customerLabel = booking.customerName ?? t("dash_unknown_client");
  const calledTime = formatCalledTime(booking.voiceCall?.calledAt, timeZone, i18n.language);

  const gutterPx = lanes > 1 ? 3 : 6;
  const leftExpr = `calc(${(lane / lanes) * 100}% + ${lane === 0 ? 3 : Math.ceil(gutterPx / 2)}px)`;
  const widthExpr = `calc(${100 / lanes}% - ${
    lanes === 1 ? 6 : lane === 0 || lane === lanes - 1 ? 3 + Math.ceil(gutterPx / 2) : gutterPx
  }px)`;

  const staggerDelay = Math.min(staggerIndex, 10) * 0.015;
  const radiusClass = tier === "T0" ? "rounded-[6px]" : tier === "T1" ? "rounded-[7px]" : "rounded-[8px]";

  return (
    <div
      data-booking-block="true"
      data-booking-id={booking.bookingId}
      data-card-tier={tier}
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
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 3 }}
        animate={{ opacity: 1, y: 0 }}
        transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.default, delay: staggerDelay }}
        onClick={(e) => {
          e.stopPropagation();
          closePreview();
          triggerHaptic("selection");
          onSelect(entry);
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          hoverHandlers.onPointerDown();
        }}
        onMouseEnter={hoverHandlers.onMouseEnter}
        onMouseLeave={hoverHandlers.onMouseLeave}
        className={cn(
          "tactile relative flex h-full w-full flex-col justify-center overflow-hidden border text-left transition-colors",
          radiusClass,
          tier === "T0"
            ? "py-0 pr-1.5 pl-2.5"
            : tier === "T1"
              ? "py-0.5 pr-1.5 pl-2.5"
              : tier === "T2"
                ? "py-1 pr-2 pl-3"
                : "justify-start py-1.5 pr-2 pl-3",
          isSelected ? "border-foreground bg-secondary" : statusCardSurfaceClass(status)
        )}>
        {isSelected && (
          <m.span
            layoutId="staff-selected-ring"
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 ring-[1.5px] ring-inset ring-foreground",
              radiusClass
            )}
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

        {tier === "T0" ? (
          /* T0 — Ultra-compact (20–25px) */
          <div className="flex min-w-0 items-center gap-1">
            <span className="tnum shrink-0 font-mono text-[10px] leading-none text-muted-foreground">
              {startClock}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 truncate font-medium text-[11.5px] leading-none text-foreground",
                status === "cancelled" && "line-through opacity-75"
              )}>
              {customerLabel}
            </span>
            <ConfirmationBadge status={status} compact />
          </div>
        ) : tier === "T1" ? (
          /* T1 — Compact (26–39px) */
          <div className="flex min-w-0 flex-col leading-tight">
            <div className="flex min-w-0 items-center justify-between gap-1">
              <span
                className={cn(
                  "min-w-0 flex-1 truncate font-medium text-[11.5px] text-foreground",
                  status === "cancelled" && "line-through opacity-75"
                )}>
                {customerLabel}
              </span>
              <ConfirmationBadge status={status} compact />
            </div>
            <div className="flex min-w-0 items-center gap-1 text-[10.5px] text-muted-foreground">
              <span className="tnum shrink-0 font-mono">{startClock}</span>
              <span aria-hidden="true" className="shrink-0">
                ·
              </span>
              <span className="min-w-0 flex-1 truncate">{booking.serviceTitle}</span>
            </div>
          </div>
        ) : tier === "T2" ? (
          /* T2 — Standard (40–61px) */
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <p
                className={cn(
                  "min-w-0 flex-1 truncate font-medium text-[12.5px] leading-tight text-foreground",
                  status === "cancelled" && "line-through opacity-75"
                )}>
                {customerLabel}
              </p>
              <ConfirmationBadge status={status} compact />
            </div>
            <div className="flex min-w-0 items-center gap-1 text-[11px] leading-tight text-muted-foreground">
              <span className="tnum shrink-0 font-mono text-[10.5px]">
                {startClock}–{endClock}
              </span>
              <span aria-hidden="true" className="shrink-0">
                ·
              </span>
              <span className="min-w-0 flex-1 truncate">{booking.serviceTitle}</span>
            </div>
          </div>
        ) : (
          /* T3 — Spacious (>= 62px) */
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <p
                className={cn(
                  "min-w-0 flex-1 truncate font-medium text-[12.5px] leading-tight text-foreground",
                  status === "cancelled" && "line-through opacity-75"
                )}>
                {customerLabel}
              </p>
              <ConfirmationBadge status={status} compact={lanes > 1} />
            </div>
            <p className="truncate text-[11.5px] leading-snug text-foreground/85">{booking.serviceTitle}</p>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] leading-tight text-muted-foreground">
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
        )}
      </m.button>

      {/* Non-overlapping hover quick-action capsule (22px icon buttons) */}
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className={cn(
          "material-thin pointer-events-none absolute right-1 z-20 flex items-center gap-0.5 rounded-md border border-[var(--border-strong)] p-0.5 opacity-0 shadow-xs transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100",
          tier === "T0" ? "top-1/2 -translate-y-1/2" : "top-1"
        )}>
        {canQuickConfirm && (
          <button
            type="button"
            disabled={handlers.isMutating}
            aria-label={t("confirm_action_approve")}
            title={t("confirm_action_approve")}
            onClick={(e) => {
              e.stopPropagation();
              closePreview();
              handlers.onConfirm(booking);
            }}
            className="tactile inline-flex size-[22px] items-center justify-center rounded-[5px] text-emerald-500 transition-colors hover:bg-emerald-500/15 disabled:opacity-50">
            <CheckIcon className="size-3" />
          </button>
        )}
        <ConfirmationActionMenu
          booking={booking}
          handlers={handlers}
          triggerClassName="size-[22px] rounded-[5px]"
        />
      </div>

      <BookingHoverPreviewCard
        anchorRect={anchorRect}
        customerName={customerLabel}
        phone={booking.customerPhone}
        serviceTitle={booking.serviceTitle}
        timeRange={`${startClock}–${endClock}`}
        durationLabel={formatDuration(booking.durationMinutes)}
        statusBadge={<ConfirmationBadge status={status} />}
        calledLabel={calledTime ? t("confirm_called_at", { time: calledTime }) : null}
      />
    </div>
  );
}
