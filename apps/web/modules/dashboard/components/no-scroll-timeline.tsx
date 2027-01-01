"use client";

import { CheckIcon, EllipsisIcon, PlusIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { assignLanes } from "@rondevu/features/dashboard/lib/viewUtils";
import type {
  DashboardHomeDto,
  HomeBookingDto,
  HomeMonthCellDto,
} from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  OriginPopover,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookingHoverPreviewCard, useBookingHoverPreview } from "./booking-hover-preview";
import { fmtClock, StatusBadge, useFormatDuration } from "./primitives";
import {
  type CalendarDensity,
  computeBlockHeightPx,
  computeFitHourHeight,
  computeVisualEndMinute,
  getCardTier,
  getMinBlockHeightPx,
  ZOOM_HOUR_HEIGHT_PX,
} from "./staff-calendar/types";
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

const WEEK_HOUR_HEIGHT = 52;
const TIMELINE_TOP_PAD = 6;
const TIMELINE_BOTTOM_PAD = 8;
const VERTICAL_PAD_PX = TIMELINE_TOP_PAD + TIMELINE_BOTTOM_PAD;
const MAX_VISIBLE_LANES = 3;
const DRAG_HYSTERESIS_PX = 10;

function statusBarClass(booking: HomeBookingDto): string {
  if (booking.displayStatus === "no_show" || booking.creditStatus === "open") {
    return "bg-[#F59E0B]";
  }
  if (booking.displayStatus === "pending") {
    return "bg-amber-400/85";
  }
  if (booking.displayStatus === "completed") {
    return "bg-muted-foreground/45";
  }
  if (booking.displayStatus === "cancelled") {
    return "bg-muted-foreground/25";
  }
  return "bg-emerald-500/90";
}

function StatusDot({ booking }: { booking: HomeBookingDto }) {
  if (booking.displayStatus === "no_show" || booking.creditStatus === "open") {
    return <span className="size-1.5 shrink-0 rounded-full bg-[#F59E0B]" aria-hidden="true" />;
  }
  if (booking.displayStatus === "pending") {
    return (
      <span
        className="size-1.5 shrink-0 rounded-full bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset"
        aria-hidden="true"
      />
    );
  }
  if (booking.displayStatus === "completed") {
    return <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden="true" />;
  }
  if (booking.displayStatus === "cancelled") {
    return <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/30" aria-hidden="true" />;
  }
  return <span className="size-1.5 shrink-0 rounded-full bg-emerald-500/90" aria-hidden="true" />;
}

function formatMinutesUntil(diffMinutes: number, isTr: boolean): string {
  if (diffMinutes < 60) {
    return isTr ? `${diffMinutes} dk sonra` : `in ${diffMinutes}m`;
  }
  const h = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  if (isTr) {
    return mins > 0 ? `${h} sa ${mins} dk sonra` : `${h} sa sonra`;
  }
  return mins > 0 ? `in ${h}h ${mins}m` : `in ${h}h`;
}

function snapTo15(minute: number, minMinute: number, maxMinute: number): number {
  const snapped = Math.floor(minute / 15) * 15;
  return Math.max(minMinute, Math.min(maxMinute - 15, snapped));
}

export interface FullDayTimelineQuickActions {
  onQuickConfirm?: (bookingId: number) => void;
  onMarkNoShow?: (bookingId: number, noShow: boolean) => void;
  onMarkCredit?: (bookingId: number, amount?: number) => void;
  onSettleCredit?: (entryId: string) => void;
  canViewFinance?: boolean;
  canManageFinance?: boolean;
  canMarkNoShowOrDebt?: boolean;
  isMutating?: boolean;
}

interface IndividualBookingCardProps {
  booking: HomeBookingDto;
  topPx: number;
  heightPx: number;
  lane: number;
  effectiveLanes: number;
  isSelected: boolean;
  recentlyConfirmedId?: number | null;
  onSelect: (booking: HomeBookingDto) => void;
  quickActions?: FullDayTimelineQuickActions;
}

function IndividualBookingCard({
  booking: b,
  topPx,
  heightPx,
  lane,
  effectiveLanes,
  isSelected,
  recentlyConfirmedId,
  onSelect,
  quickActions,
}: IndividualBookingCardProps) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const formatDuration = useFormatDuration();
  const { anchorRect, hoverHandlers, closePreview } = useBookingHoverPreview();

  const tier = getCardTier(heightPx);
  const startClock = fmtClock(b.startMinute);
  const endClock = fmtClock(b.startMinute + Math.max(15, b.durationMinutes));
  const clientName = b.clientName ?? t("dash_unknown_client");
  const hasAmberSignal =
    b.historicalNoShowCount > 0 || b.creditStatus === "open" || b.displayStatus === "no_show";
  const isCancelled = b.displayStatus === "cancelled";
  const isCompleted = b.displayStatus === "completed";
  const isPending = b.displayStatus === "pending";
  const isActive = b.displayStatus === "confirmed" || b.displayStatus === "pending";

  const widthPct = 100 / effectiveLanes;
  const canShowNoShow = Boolean(
    quickActions?.canMarkNoShowOrDebt && !isCancelled && quickActions?.onMarkNoShow
  );
  const canShowCredit = Boolean(
    quickActions?.canMarkNoShowOrDebt &&
      quickActions?.canViewFinance &&
      !isCancelled &&
      !b.noShow &&
      (quickActions?.onMarkCredit || quickActions?.onSettleCredit)
  );
  const hasMenuActions = canShowNoShow || canShowCredit || isActive;

  const creditLabel =
    quickActions?.canViewFinance && b.creditStatus === "open"
      ? `${t("dash_credit_badge")} · ${formatLira(b.creditAmount ?? b.price ?? 0)}`
      : null;
  const noShowHistoryLabel =
    b.historicalNoShowCount > 0 ? t("dash_no_show_history_short", { count: b.historicalNoShowCount }) : null;

  return (
    <div
      data-booking-block="true"
      data-booking-id={b.id}
      data-card-tier={tier}
      style={{
        top: `${topPx + 1}px`,
        height: `${heightPx}px`,
        left: `calc(54px + (100% - 54px - 10px) * ${(lane * widthPct) / 100})`,
        width: `calc((100% - 54px - 10px) * ${widthPct / 100} - ${effectiveLanes > 1 ? 3 : 0}px)`,
      }}
      className={cn("group/ev absolute", isSelected ? "z-[15]" : "z-[5]")}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          closePreview();
          triggerHaptic("selection");
          onSelect(b);
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          hoverHandlers.onPointerDown();
        }}
        onMouseEnter={hoverHandlers.onMouseEnter}
        onMouseLeave={hoverHandlers.onMouseLeave}
        aria-pressed={isSelected}
        className={cn(
          "tactile relative flex h-full w-full flex-col justify-center overflow-hidden border text-left transition-colors duration-150",
          tier === "T0"
            ? "rounded-[6px] py-0 pr-1.5 pl-2.5"
            : tier === "T1"
              ? "rounded-[7px] py-0.5 pr-2 pl-2.5"
              : tier === "T2"
                ? "rounded-[8px] py-1 pr-2 pl-3"
                : "justify-start rounded-[8px] py-1.5 pr-2 pl-3",
          isSelected
            ? "border-foreground bg-secondary"
            : "border-[var(--border)] bg-card hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]",
          isCompleted && "opacity-75",
          isCancelled && "opacity-45"
        )}>
        {isSelected && (
          <m.span
            layoutId="individual-selected-ring"
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0 ring-[1.5px] ring-inset ring-foreground",
              tier === "T0" ? "rounded-[6px]" : tier === "T1" ? "rounded-[7px]" : "rounded-[8px]"
            )}
          />
        )}

        <m.span
          initial={false}
          animate={{
            scaleY: b.displayStatus === "confirmed" || b.displayStatus === "completed" ? 1 : 0.78,
            opacity: isCancelled ? 0.35 : 1,
          }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
          className={cn(
            "pointer-events-none absolute inset-y-0 left-0 w-[3px] origin-center",
            statusBarClass(b)
          )}
          aria-hidden="true"
        />

        {tier === "T0" ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="tnum shrink-0 font-mono text-[10px] leading-none text-muted-foreground">
              {startClock}
            </span>
            <span
              className={cn(
                "min-w-0 flex-1 truncate font-medium text-[11.5px] leading-none text-foreground",
                isCancelled && "line-through"
              )}>
              {clientName}
            </span>
            <StatusDot booking={b} />
          </div>
        ) : tier === "T1" ? (
          effectiveLanes === 1 ? (
            <div className="flex min-w-0 items-center justify-between gap-2">
              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                <span
                  className={cn(
                    "truncate font-medium text-[12px] leading-tight text-foreground",
                    isCancelled && "line-through"
                  )}>
                  {clientName}
                </span>
                <span aria-hidden="true" className="shrink-0 text-[10.5px] text-muted-foreground/60">
                  ·
                </span>
                <span className="min-w-0 flex-1 truncate text-[11px] leading-tight text-muted-foreground">
                  {b.service}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <span className="tnum font-mono text-[10.5px] text-muted-foreground">{startClock}</span>
                <StatusDot booking={b} />
              </div>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col leading-tight">
              <div className="flex min-w-0 items-center justify-between gap-1">
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate font-medium text-[11.5px] text-foreground",
                    isCancelled && "line-through"
                  )}>
                  {clientName}
                </span>
                <StatusDot booking={b} />
              </div>
              <span className="tnum truncate font-mono text-[10px] text-muted-foreground">
                {startClock} · {b.service}
              </span>
            </div>
          )
        ) : tier === "T2" ? (
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <span
                className={cn(
                  "min-w-0 flex-1 truncate font-medium text-[12.5px] leading-tight text-foreground",
                  isCancelled && "line-through"
                )}>
                {clientName}
              </span>
              <StatusDot booking={b} />
            </div>
            <div className="flex min-w-0 items-center gap-1 text-[11px] leading-tight text-muted-foreground">
              <span className="tnum shrink-0 font-mono text-[10.5px]">
                {startClock}–{endClock}
              </span>
              <span aria-hidden="true" className="shrink-0">
                ·
              </span>
              <span className="min-w-0 flex-1 truncate">{b.service}</span>
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex min-w-0 items-center justify-between gap-1.5">
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                {b.id === recentlyConfirmedId && (
                  <CheckIcon className="size-3 shrink-0 text-emerald-500" aria-hidden="true" />
                )}
                <span
                  className={cn(
                    "min-w-0 flex-1 truncate font-medium text-[12.5px] leading-tight text-foreground",
                    isCancelled && "line-through"
                  )}>
                  {clientName}
                </span>
              </span>
              <StatusDot booking={b} />
            </div>
            <p className="truncate text-[11.5px] leading-snug text-foreground/85">{b.service}</p>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] leading-tight text-muted-foreground">
              <span className="tnum shrink-0 font-mono">
                {startClock}–{endClock}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tnum shrink-0">{formatDuration(b.durationMinutes)}</span>
              {hasAmberSignal && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    data-testid={b.historicalNoShowCount > 0 ? "timeline-no-show-history" : undefined}
                    className="truncate font-medium text-amber-500 dark:text-amber-400">
                    {creditLabel ?? noShowHistoryLabel ?? t("dash_kpi_no_show")}
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </button>

      {/* Hover/focus quick-action capsule */}
      {(isPending && quickActions?.onQuickConfirm) || hasMenuActions ? (
        <div
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className={cn(
            "material-thin pointer-events-none absolute right-1 z-20 flex items-center gap-0.5 rounded-md border border-[var(--border-strong)] p-0.5 opacity-0 shadow-xs transition-opacity group-focus-within/ev:pointer-events-auto group-focus-within/ev:opacity-100 group-hover/ev:pointer-events-auto group-hover/ev:opacity-100",
            tier === "T0" ? "top-1/2 -translate-y-1/2" : "top-1"
          )}>
          {isPending && quickActions?.onQuickConfirm && (
            <button
              type="button"
              disabled={quickActions.isMutating}
              aria-label={t("confirm")}
              title={t("confirm")}
              onClick={(e) => {
                e.stopPropagation();
                closePreview();
                quickActions.onQuickConfirm?.(b.id);
              }}
              className="tactile inline-flex size-[22px] items-center justify-center rounded-[5px] text-emerald-500 transition-colors hover:bg-emerald-500/15 disabled:opacity-50">
              <CheckIcon className="size-3" />
            </button>
          )}
          {hasMenuActions && (
            <OriginPopover
              align="end"
              sideOffset={4}
              className="w-48 p-1"
              trigger={
                <button
                  type="button"
                  disabled={quickActions?.isMutating}
                  aria-label={t("dash_booking_more_actions")}
                  title={t("dash_booking_more_actions")}
                  onClick={() => closePreview()}
                  className="tactile inline-flex size-[22px] items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-foreground/[0.08] hover:text-foreground disabled:opacity-50">
                  <EllipsisIcon className="size-3.5" />
                </button>
              }>
              {(close) => (
                <div className="flex flex-col gap-0.5" role="menu">
                  {canShowNoShow && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        quickActions?.onMarkNoShow?.(b.id, !b.noShow);
                        close();
                      }}
                      className="tactile flex w-full items-center rounded-[7px] px-2 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                      {b.noShow ? t("dash_action_undo_no_show") : t("dash_action_mark_no_show")}
                    </button>
                  )}
                  {canShowCredit && (
                    <>
                      {b.creditStatus === "open" && b.creditEntryId && quickActions?.canManageFinance ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            quickActions?.onSettleCredit?.(b.creditEntryId!);
                            close();
                          }}
                          className="tactile flex w-full items-center rounded-[7px] px-2 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                          {t("dash_action_collect")}
                        </button>
                      ) : b.creditStatus !== "open" && quickActions?.onMarkCredit ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            if (b.price !== null && b.price > 0) {
                              quickActions?.onMarkCredit?.(b.id, b.price);
                            } else {
                              onSelect(b);
                            }
                            close();
                          }}
                          className="tactile flex w-full items-center justify-between rounded-[7px] px-2 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                          <span>{t("dash_action_mark_credit")}</span>
                          {b.price !== null && b.price > 0 && (
                            <span className="tnum font-mono text-[10.5px] text-muted-foreground">
                              {formatLira(b.price)}
                            </span>
                          )}
                        </button>
                      ) : null}
                    </>
                  )}
                  {isActive && (
                    <>
                      {(canShowNoShow || canShowCredit) && (
                        <div className="my-0.5 border-[var(--hairline)] border-t" />
                      )}
                      <Link
                        href={`/booking/${b.uid}?cancel=true`}
                        role="menuitem"
                        onClick={() => close()}
                        className="tactile flex w-full items-center rounded-[7px] px-2 py-1.5 text-left text-xs font-medium text-[#F87171] transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                        {t("cancel")}
                      </Link>
                    </>
                  )}
                </div>
              )}
            </OriginPopover>
          )}
        </div>
      ) : null}

      <BookingHoverPreviewCard
        anchorRect={anchorRect}
        customerName={clientName}
        phone={b.clientPhone}
        serviceTitle={b.service}
        timeRange={`${startClock}–${endClock}`}
        durationLabel={formatDuration(b.durationMinutes)}
        statusBadge={<StatusBadge status={b.displayStatus} />}
        creditLabel={creditLabel}
        noShowHistoryLabel={noShowHistoryLabel}
        note={b.note}
      />
    </div>
  );
}

type MobileAgendaRow =
  | { kind: "booking"; booking: HomeBookingDto }
  | { kind: "gap"; key: string; startMinute: number; endMinute: number; durationMinutes: number };

function IndividualMobileAgenda({
  bookings,
  windowStart,
  windowEnd,
  selectedId,
  onSelectBooking,
  onSelectEmptySlot,
  quickActions,
}: {
  bookings: HomeBookingDto[];
  windowStart: number;
  windowEnd: number;
  selectedId: number | null;
  onSelectBooking: (booking: HomeBookingDto) => void;
  onSelectEmptySlot?: (startTimeHHMM: string, suggestedDurationMinutes?: number) => void;
  quickActions?: FullDayTimelineQuickActions;
}) {
  const { t } = useLocale();
  const formatDuration = useFormatDuration();

  const rows = useMemo<MobileAgendaRow[]>(() => {
    const sorted = [...bookings].sort((a, b) => a.startMinute - b.startMinute);
    if (sorted.length === 0) {
      return [
        {
          kind: "gap",
          key: `gap-${windowStart}-${windowEnd}`,
          startMinute: windowStart,
          endMinute: windowEnd,
          durationMinutes: Math.max(30, windowEnd - windowStart),
        },
      ];
    }

    const result: MobileAgendaRow[] = [];
    let cursor = windowStart;

    for (const booking of sorted) {
      if (booking.displayStatus !== "cancelled" && booking.startMinute - cursor >= 30) {
        result.push({
          kind: "gap",
          key: `gap-${cursor}-${booking.startMinute}`,
          startMinute: cursor,
          endMinute: booking.startMinute,
          durationMinutes: booking.startMinute - cursor,
        });
      }
      result.push({ kind: "booking", booking });
      if (booking.displayStatus !== "cancelled") {
        cursor = Math.max(cursor, booking.startMinute + Math.max(15, booking.durationMinutes));
      }
    }

    if (windowEnd - cursor >= 30) {
      result.push({
        kind: "gap",
        key: `gap-${cursor}-${windowEnd}`,
        startMinute: cursor,
        endMinute: windowEnd,
        durationMinutes: windowEnd - cursor,
      });
    }

    return result;
  }, [bookings, windowEnd, windowStart]);

  return (
    <div data-testid="individual-mobile-agenda" className="flex flex-col gap-2">
      {rows.map((row) => {
        if (row.kind === "gap") {
          const startClock = fmtClock(row.startMinute);
          const endClock = fmtClock(row.endMinute);
          return (
            <button
              key={row.key}
              type="button"
              onClick={() => {
                triggerHaptic("light");
                onSelectEmptySlot?.(startClock);
              }}
              className="tactile flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-left text-xs text-muted-foreground transition-colors hover:border-[var(--border-strong)] hover:text-foreground">
              <span className="tnum truncate font-mono text-[11.5px]">
                {startClock} – {endClock} ·{" "}
                {t("dash_cal_free_gap", { duration: formatDuration(row.durationMinutes) })}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-medium text-foreground">
                <PlusIcon className="size-3.5" />
                {t("dash_mobile_gap_add")}
              </span>
            </button>
          );
        }

        const b = row.booking;
        const isSelected = b.id === selectedId;
        const startClock = fmtClock(b.startMinute);
        const endClock = fmtClock(b.startMinute + Math.max(15, b.durationMinutes));
        const isPending = b.displayStatus === "pending";

        return (
          <div
            key={b.id}
            onClick={() => {
              triggerHaptic("selection");
              onSelectBooking(b);
            }}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectBooking(b);
              }
            }}
            className={cn(
              "tactile relative flex min-h-[56px] cursor-pointer items-center gap-3 overflow-hidden rounded-xl border bg-card py-2.5 pr-3 pl-3.5 transition-colors",
              isSelected
                ? "border-foreground bg-secondary ring-1 ring-foreground/25"
                : "border-[var(--border)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]",
              b.displayStatus === "cancelled" && "opacity-45"
            )}>
            <span
              aria-hidden="true"
              className={cn("pointer-events-none absolute inset-y-0 left-0 w-[3px]", statusBarClass(b))}
            />
            <div className="w-[54px] shrink-0">
              <p className="tnum font-mono font-medium text-xs text-foreground">{startClock}</p>
              <p className="tnum font-mono text-[10.5px] text-muted-foreground">
                {formatDuration(b.durationMinutes)}
              </p>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <p
                  className={cn(
                    "truncate font-medium text-[13px] text-foreground leading-snug",
                    b.displayStatus === "cancelled" && "line-through"
                  )}>
                  {b.clientName ?? t("dash_unknown_client")}
                </p>
                <StatusDot booking={b} />
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {b.service} ·{" "}
                <span className="tnum font-mono text-[11px]">
                  {startClock}–{endClock}
                </span>
              </p>
            </div>
            {isPending && quickActions?.onQuickConfirm && (
              <button
                type="button"
                disabled={quickActions.isMutating}
                aria-label={t("confirm")}
                onClick={(e) => {
                  e.stopPropagation();
                  quickActions.onQuickConfirm?.(b.id);
                }}
                className="tactile inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-500">
                <CheckIcon className="size-4" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

interface IndividualDragState {
  anchorMinute: number;
  currentEndMinute: number;
  startClientY: number;
  movedBeyondHysteresis: boolean;
}

interface IndividualGhostState {
  startMinute: number;
  durationMinutes: number;
  isDragging: boolean;
}

export function FullDayTimeline({
  data,
  selectedId,
  onSelectBooking,
  onSelectEmptySlot,
  recentlyConfirmedId,
  density = "fit",
  quickActions,
}: {
  data: DashboardHomeDto;
  selectedId: number | null;
  onSelectBooking: (booking: HomeBookingDto) => void;
  onSelectEmptySlot?: (startTimeHHMM: string, suggestedDurationMinutes?: number) => void;
  recentlyConfirmedId?: number | null;
  density?: CalendarDensity;
  quickActions?: FullDayTimelineQuickActions;
}) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const { reducedMotion } = useAccessibilityPrefs();
  const formatDuration = useFormatDuration();
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<IndividualDragState | null>(null);
  const [availableHeightPx, setAvailableHeightPx] = useState<number>(620);
  const [ghost, setGhost] = useState<IndividualGhostState | null>(null);
  const [mobileMode, setMobileMode] = useState<"agenda" | "timeline">("agenda");
  const now = useNowMinute(data.timeZone, data.nowMinute);
  const { start, end } = data.window;
  const spanMinutes = Math.max(60, end - start);
  const totalHours = spanMinutes / 60;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      if (el.clientHeight > 0) {
        setAvailableHeightPx(el.clientHeight);
      }
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const hourHeightPx = useMemo(() => {
    if (density === "zoom") return ZOOM_HOUR_HEIGHT_PX;
    return computeFitHourHeight(availableHeightPx, totalHours, VERTICAL_PAD_PX);
  }, [availableHeightPx, density, totalHours]);

  const minBlockHeightPx = getMinBlockHeightPx(density);
  const totalTrackHeight = totalHours * hourHeightPx;
  const totalCanvasHeight = totalTrackHeight + VERTICAL_PAD_PX;
  const fitsWithoutScroll = density === "fit" && totalCanvasHeight <= availableHeightPx + 1;

  const topPx = useCallback(
    (minute: number) => {
      const clamped = Math.max(start, Math.min(end, minute));
      return TIMELINE_TOP_PAD + ((clamped - start) / 60) * hourHeightPx;
    },
    [start, end, hourHeightPx]
  );

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let minute = start; minute <= end; minute += 60) {
      list.push(minute);
    }
    return list;
  }, [start, end]);

  const breaks = useMemo(() => {
    const gaps: { start: number; end: number }[] = [];
    const sorted = data.workingIntervals;
    for (let i = 1; i < sorted.length; i++) {
      gaps.push({ start: sorted[i - 1].end, end: sorted[i].start });
    }
    return gaps.filter((g) => g.end > start && g.start < end);
  }, [data.workingIntervals, start, end]);

  const todayBookings = useMemo(
    () => data.bookings.filter((b) => b.dateKey === data.todayDateKey),
    [data.bookings, data.todayDateKey]
  );

  const positioned = useMemo(() => {
    return assignLanes(
      todayBookings.map((booking) => ({
        booking,
        start: booking.startMinute,
        end: computeVisualEndMinute(
          booking.startMinute,
          booking.durationMinutes,
          hourHeightPx,
          minBlockHeightPx
        ),
      }))
    );
  }, [todayBookings, hourHeightPx, minBlockHeightPx]);

  const { visibleBlocks, overflowBadges } = useMemo(() => {
    const visible: typeof positioned = [];
    const overflowByStart = new Map<number, { start: number; end: number; bookings: HomeBookingDto[] }>();

    for (const block of positioned) {
      if (block.lanes <= MAX_VISIBLE_LANES || block.lane < MAX_VISIBLE_LANES - 1) {
        visible.push(block);
      } else {
        const key = block.start;
        const existing = overflowByStart.get(key);
        if (existing) {
          existing.bookings.push(block.booking);
          existing.end = Math.max(existing.end, block.end);
        } else {
          overflowByStart.set(key, {
            start: block.start,
            end: block.end,
            bookings: [block.booking],
          });
        }
      }
    }

    return {
      visibleBlocks: visible,
      overflowBadges: Array.from(overflowByStart.values()),
    };
  }, [positioned]);

  const nowVisible = now >= start && now <= end;

  const nextUpcomingDiff = useMemo(() => {
    const next = todayBookings
      .filter((b) => b.displayStatus !== "cancelled" && b.startMinute > now)
      .sort((a, b) => a.startMinute - b.startMinute)[0];
    return next ? next.startMinute - now : null;
  }, [todayBookings, now]);

  const minuteFromPointer = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const offsetY = Math.max(0, e.clientY - rect.top - TIMELINE_TOP_PAD);
      const rawMinute = start + (offsetY / hourHeightPx) * 60;
      return snapTo15(rawMinute, start, end);
    },
    [end, hourHeightPx, start]
  );

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onSelectEmptySlot || e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-booking-block="true"], [data-overflow-pill="true"]')) return;
    const startMin = minuteFromPointer(e);
    dragRef.current = {
      anchorMinute: startMin,
      currentEndMinute: Math.min(end, startMin + 30),
      startClientY: e.clientY,
      movedBeyondHysteresis: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setGhost({ startMinute: startMin, durationMinutes: 30, isDragging: false });
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!onSelectEmptySlot) return;
    const drag = dragRef.current;
    if (drag) {
      if (Math.abs(e.clientY - drag.startClientY) >= DRAG_HYSTERESIS_PX) {
        drag.movedBeyondHysteresis = true;
      }
      if (drag.movedBeyondHysteresis) {
        const rect = e.currentTarget.getBoundingClientRect();
        const offsetY = Math.max(0, e.clientY - rect.top - TIMELINE_TOP_PAD);
        const pointerMin = start + (offsetY / hourHeightPx) * 60;
        const snappedEnd = Math.ceil(pointerMin / 15) * 15;
        const clampedEnd = Math.max(drag.anchorMinute + 15, Math.min(end, snappedEnd));
        drag.currentEndMinute = clampedEnd;
        setGhost({
          startMinute: drag.anchorMinute,
          durationMinutes: clampedEnd - drag.anchorMinute,
          isDragging: true,
        });
      }
      return;
    }

    if ((e.target as HTMLElement).closest('[data-booking-block="true"], [data-overflow-pill="true"]')) {
      setGhost((prev) => (prev && !prev.isDragging ? null : prev));
      return;
    }

    const hoverMin = minuteFromPointer(e);
    setGhost((prev) => {
      if (prev && !prev.isDragging && prev.startMinute === hoverMin) return prev;
      return { startMinute: hoverMin, durationMinutes: 30, isDragging: false };
    });
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || !onSelectEmptySlot) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    triggerHaptic("light");
    const suggestedDuration = drag.movedBeyondHysteresis
      ? Math.max(15, drag.currentEndMinute - drag.anchorMinute)
      : undefined;
    onSelectEmptySlot(fmtClock(drag.anchorMinute), suggestedDuration);
    setGhost(null);
  };

  const handleTrackPointerLeave = () => {
    if (!dragRef.current) setGhost(null);
  };

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col" data-testid="full-day-timeline">
      {/* Mobile (<768px): Gap-Aware Agenda by default with optional timeline switch */}
      <div className="flex flex-col gap-2 md:hidden">
        <div className="flex items-center justify-between gap-2">
          <span className="tnum font-mono text-[11px] text-muted-foreground">
            {fmtClock(start)} – {fmtClock(end)}
          </span>
          <div className="inline-flex rounded-lg border border-[var(--hairline)] bg-card p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setMobileMode("agenda")}
              className={cn(
                "rounded-md px-2 py-1 font-medium transition-colors",
                mobileMode === "agenda" ? "bg-secondary text-foreground" : "text-muted-foreground"
              )}>
              {t("dash_mobile_view_agenda")}
            </button>
            <button
              type="button"
              onClick={() => setMobileMode("timeline")}
              className={cn(
                "rounded-md px-2 py-1 font-medium transition-colors",
                mobileMode === "timeline" ? "bg-secondary text-foreground" : "text-muted-foreground"
              )}>
              {t("dash_mobile_view_timeline")}
            </button>
          </div>
        </div>

        {mobileMode === "agenda" && (
          <IndividualMobileAgenda
            bookings={todayBookings}
            windowStart={start}
            windowEnd={end}
            selectedId={selectedId}
            onSelectBooking={onSelectBooking}
            onSelectEmptySlot={onSelectEmptySlot}
            quickActions={quickActions}
          />
        )}
      </div>

      {/* Desktop (>=768px) always + Mobile when switched to timeline */}
      <div
        ref={containerRef}
        data-testid="no-scroll-day-timeline"
        data-density={density}
        className={cn(
          "relative min-h-0 w-full flex-1 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] select-none",
          mobileMode === "agenda" ? "hidden md:block" : "block max-md:max-h-[540px] max-md:overflow-y-auto",
          fitsWithoutScroll ? "md:overflow-hidden" : "md:overflow-y-auto md:overscroll-contain"
        )}>
        <div
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerLeave={handleTrackPointerLeave}
          className={cn("relative w-full pr-2.5 pl-[54px]", onSelectEmptySlot && "cursor-crosshair")}
          style={{ height: `${totalCanvasHeight}px` }}>
          {/* Past-hours veil */}
          {nowVisible && topPx(now) > TIMELINE_TOP_PAD && (
            <div
              aria-hidden="true"
              style={{
                top: `${TIMELINE_TOP_PAD}px`,
                height: `${Math.max(0, topPx(now) - TIMELINE_TOP_PAD)}px`,
              }}
              className="pointer-events-none absolute right-2.5 left-[54px] z-[1] bg-muted/25 dark:bg-black/25"
            />
          )}

          {/* Hour & half-hour gridlines */}
          {hours.map((minute, idx) => {
            const y = topPx(minute);
            const showHalf = idx < hours.length - 1;
            return (
              <div key={minute}>
                <div
                  className="pointer-events-none absolute right-2.5 left-[54px] border-[var(--hairline)] border-t"
                  style={{ top: `${y}px` }}>
                  <span
                    className={cn(
                      "tnum -left-12 absolute font-mono text-[10.5px] text-muted-foreground/85",
                      idx === 0 ? "-top-1" : idx === hours.length - 1 ? "-top-3" : "-top-2"
                    )}>
                    {fmtClock(minute)}
                  </span>
                </div>
                {showHalf && (
                  <div
                    className="pointer-events-none absolute right-2.5 left-[54px] border-[var(--hairline)] border-t border-dashed opacity-50"
                    style={{ top: `${y + hourHeightPx / 2}px` }}
                  />
                )}
              </div>
            );
          })}

          {/* Break stripes */}
          {breaks.map((br) => {
            const h = Math.max(16, ((br.end - br.start) / 60) * hourHeightPx - 2);
            return (
              <div
                key={`break-${br.start}`}
                className="pointer-events-none absolute right-2.5 left-[54px] z-[2] flex items-center rounded-md border border-dashed border-[var(--border)] bg-[repeating-linear-gradient(-45deg,var(--muted)_0_5px,transparent_5px_10px)] px-2.5 text-[10.5px] text-muted-foreground"
                style={{
                  top: `${topPx(br.start) + 1}px`,
                  height: `${h}px`,
                }}>
                {h >= 20 && <span className="truncate">{t("dash_break")}</span>}
              </div>
            );
          })}

          {/* Empty-slot hover / drag-to-create ghost */}
          {ghost && onSelectEmptySlot && (
            <m.div
              data-testid="individual-empty-slot-ghost"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.99 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
              style={{
                top: `${topPx(ghost.startMinute) + 1}px`,
                height: `${Math.max(20, (ghost.durationMinutes / 60) * hourHeightPx - 2)}px`,
              }}
              className="pointer-events-none absolute right-2.5 left-[54px] z-[3] flex items-center justify-between gap-2 overflow-hidden rounded-md border border-foreground/30 border-dashed bg-foreground/[0.04] px-2.5 dark:bg-white/[0.05]">
              <span className="tnum truncate font-medium font-mono text-[10.5px] text-foreground/85">
                + {fmtClock(ghost.startMinute)}
                {ghost.isDragging
                  ? `–${fmtClock(ghost.startMinute + ghost.durationMinutes)} · ${formatDuration(ghost.durationMinutes)}`
                  : ""}
              </span>
              {!ghost.isDragging && (
                <span className="hidden truncate text-[10.5px] text-muted-foreground sm:inline">
                  {t("dash_cal_slot_add_hint")}
                </span>
              )}
            </m.div>
          )}

          {/* Appointment blocks */}
          {visibleBlocks.map((block) => {
            const b = block.booking;
            const effectiveLanes = Math.min(MAX_VISIBLE_LANES, block.lanes);
            const blockHeight = computeBlockHeightPx(b.durationMinutes, hourHeightPx, minBlockHeightPx);
            return (
              <IndividualBookingCard
                key={b.id}
                booking={b}
                topPx={topPx(b.startMinute)}
                heightPx={blockHeight}
                lane={block.lane}
                effectiveLanes={effectiveLanes}
                isSelected={b.id === selectedId}
                recentlyConfirmedId={recentlyConfirmedId}
                onSelect={onSelectBooking}
                quickActions={quickActions}
              />
            );
          })}

          {/* Overflow (+N) pills with OriginPopover listing all bookings in that slot */}
          {overflowBadges.map((ov) => (
            <div
              key={`ov-${ov.start}`}
              data-overflow-pill="true"
              style={{
                top: `${topPx(ov.start) + 1}px`,
                height: `${computeBlockHeightPx(ov.end - ov.start, hourHeightPx, minBlockHeightPx)}px`,
                left: `calc(54px + (100% - 54px - 10px) * ${(MAX_VISIBLE_LANES - 1) / MAX_VISIBLE_LANES})`,
                width: `calc((100% - 54px - 10px) / ${MAX_VISIBLE_LANES} - 3px)`,
              }}
              className="absolute z-[12]">
              <OriginPopover
                align="end"
                sideOffset={6}
                className="w-60 p-1.5"
                trigger={
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerHaptic("selection");
                    }}
                    onPointerDown={(e) => e.stopPropagation()}
                    className="tactile flex h-full w-full items-center justify-center rounded-[7px] border border-[var(--border-strong)] bg-secondary font-mono font-medium text-[11px] text-foreground hover:bg-[var(--surface-elevated)]">
                    +{ov.bookings.length}
                  </button>
                }>
                {(close) => (
                  <div className="flex flex-col gap-0.5">
                    <p className="px-2 py-1 font-medium text-[11px] text-muted-foreground">
                      {fmtClock(ov.start)} ·{" "}
                      {t("dash_overflow_bookings_title", { count: ov.bookings.length })}
                    </p>
                    {ov.bookings.map((ob) => (
                      <button
                        key={ob.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic("selection");
                          onSelectBooking(ob);
                          close();
                        }}
                        className="tactile flex w-full items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                        <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                          {ob.clientName ?? t("dash_unknown_client")}
                        </span>
                        <span className="tnum shrink-0 font-mono text-[10.5px] text-muted-foreground">
                          {fmtClock(ob.startMinute)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </OriginPopover>
            </div>
          ))}

          {/* Empty day state */}
          {positioned.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="rounded-full border border-[var(--border)] bg-card/90 px-3.5 py-1.5 text-xs text-muted-foreground shadow-xs">
                {t("dash_no_bookings_today")}
              </span>
            </div>
          )}

          {/* Current time indicator */}
          {nowVisible && (
            <m.div
              data-testid="timeline-now-indicator"
              className="pointer-events-none absolute right-2.5 left-[54px] z-[16] h-[1.5px] bg-foreground/85"
              initial={false}
              animate={{ top: topPx(now) }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}>
              <span className="-top-[2.25px] -left-[3px] absolute size-[6px] rounded-full bg-foreground" />
              <span className="-top-2.5 -left-[50px] absolute rounded bg-foreground px-1 py-px font-medium font-mono text-[10px] text-background tabular-nums">
                {fmtClock(now)}
              </span>
              {nextUpcomingDiff !== null && (
                <span
                  data-testid="timeline-next-booking-eta"
                  className="-top-2.5 right-0 absolute rounded bg-card/95 px-1.5 py-px font-mono text-[10px] text-muted-foreground tabular-nums">
                  {formatMinutesUntil(nextUpcomingDiff, isTr)}
                </span>
              )}
            </m.div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Backwards-compatible alias for FullDayTimeline. */
export const NoScrollDayTimeline = FullDayTimeline;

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
  const now = useNowMinute(data.timeZone, data.nowMinute);
  const { start, end } = data.window;
  const spanMinutes = Math.max(60, end - start);
  const totalTrackHeight = (spanMinutes / 60) * WEEK_HOUR_HEIGHT;
  const totalCanvasHeight = totalTrackHeight + VERTICAL_PAD_PX;

  const topPx = (minute: number) => {
    const clamped = Math.max(start, Math.min(end, minute));
    return TIMELINE_TOP_PAD + ((clamped - start) / 60) * WEEK_HOUR_HEIGHT;
  };
  const heightPx = (dur: number) => Math.max(24, (dur / 60) * WEEK_HOUR_HEIGHT);

  const weekdayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { weekday: "short", timeZone: "UTC" }),
    [i18n.language]
  );

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let minute = start; minute <= end; minute += 60) {
      list.push(minute);
    }
    return list;
  }, [start, end]);

  const bookingsByDay = useMemo(() => {
    const map = new Map<string, HomeBookingDto[]>();
    for (const key of data.weekKeys) map.set(key, []);
    for (const b of data.bookings) {
      const arr = map.get(b.dateKey);
      if (arr) arr.push(b);
    }
    return map;
  }, [data.bookings, data.weekKeys]);

  const nowVisible = now >= start && now <= end;

  return (
    <div
      data-testid="no-scroll-week-timeline"
      className="flex h-full min-h-0 w-full flex-col overflow-x-auto rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] select-none">
      <div className="flex min-h-0 min-w-[780px] flex-1 flex-col">
        {/* Header row: 48px time gutter + 7 equal columns */}
        <div className="grid h-9 shrink-0 grid-cols-[48px_repeat(7,minmax(0,1fr))] gap-1 border-[var(--hairline)] border-b bg-card pr-2">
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
                  isToday
                    ? "bg-foreground/[0.05] font-medium text-foreground dark:bg-white/[0.05]"
                    : "text-muted-foreground"
                )}>
                {isToday && (
                  <span
                    className="absolute inset-x-1 top-0 h-[2px] rounded-full bg-foreground"
                    aria-hidden="true"
                  />
                )}
                <span className="truncate">{label}</span>
                <span className="font-mono text-[10px] tabular-nums">{dayNum}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable full-day body grid */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-md:max-h-[480px]">
          <div
            className="relative grid grid-cols-[48px_repeat(7,minmax(0,1fr))] gap-1 pr-2"
            style={{ height: `${totalCanvasHeight}px` }}>
            <div className="relative h-full">
              {hours.map((minute) => (
                <span
                  key={minute}
                  className="-translate-y-1/2 absolute right-2 font-mono text-[10px] text-muted-foreground tabular-nums"
                  style={{ top: `${topPx(minute)}px` }}>
                  {fmtClock(minute)}
                </span>
              ))}
            </div>

            {data.weekKeys.map((key) => {
              const isToday = key === data.todayDateKey;
              const dayBookings = bookingsByDay.get(key) ?? [];
              return (
                <div
                  key={key}
                  onClick={() => {
                    if (dayBookings[0]) onSelectBooking(dayBookings[0]);
                    onSelectDay?.(key);
                  }}
                  className={cn(
                    "relative h-full overflow-hidden rounded-md border border-[var(--hairline)]",
                    isToday && "bg-foreground/[0.03] dark:bg-white/[0.03]"
                  )}>
                  {hours.map((minute) => (
                    <span
                      key={minute}
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 border-[var(--hairline)] border-t"
                      style={{ top: `${topPx(minute)}px` }}
                    />
                  ))}

                  {isToday && nowVisible && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 z-[2] border-t-2 border-foreground"
                      style={{ top: `${topPx(now)}px` }}
                    />
                  )}

                  {(() => {
                    const dayPositioned = assignLanes(
                      dayBookings.map((booking) => ({
                        booking,
                        start: booking.startMinute,
                        end: computeVisualEndMinute(
                          booking.startMinute,
                          booking.durationMinutes,
                          WEEK_HOUR_HEIGHT,
                          24
                        ),
                      }))
                    );
                    const visibleDayBlocks: typeof dayPositioned = [];
                    const dayOverflows = new Map<
                      number,
                      { start: number; end: number; count: number; first: HomeBookingDto }
                    >();
                    for (const block of dayPositioned) {
                      if (block.lanes <= 2 || block.lane < 1) {
                        visibleDayBlocks.push(block);
                      } else {
                        const existing = dayOverflows.get(block.start);
                        if (existing) {
                          existing.count += 1;
                          existing.end = Math.max(existing.end, block.end);
                        } else {
                          dayOverflows.set(block.start, {
                            start: block.start,
                            end: block.end,
                            count: 1,
                            first: block.booking,
                          });
                        }
                      }
                    }

                    return (
                      <>
                        {visibleDayBlocks.map((block) => {
                          const b = block.booking;
                          const isSelected = b.id === selectedId;
                          const effectiveLanes = Math.min(2, block.lanes);
                          const widthPct = 100 / effectiveLanes;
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
                                "tactile absolute z-[1] flex items-center gap-1 overflow-hidden rounded-[6px] border px-1.5 text-left transition-colors",
                                b.displayStatus === "no_show" || b.creditStatus === "open"
                                  ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-foreground"
                                  : isSelected
                                    ? "border-foreground bg-foreground text-background"
                                    : "border-[var(--border)] bg-card text-foreground hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
                              )}
                              style={{
                                top: `${topPx(b.startMinute) + 1}px`,
                                height: `${heightPx(b.durationMinutes) - 2}px`,
                                left: `calc(2px + (100% - 4px) * ${(block.lane * widthPct) / 100})`,
                                width: `calc((100% - 4px) * ${widthPct / 100} - ${effectiveLanes > 1 ? 2 : 0}px)`,
                              }}>
                              <span className="shrink-0 font-mono text-[10px] opacity-75 tabular-nums">
                                {fmtClock(b.startMinute)}
                              </span>
                              <span className="min-w-0 flex-1 truncate font-medium text-[11px] leading-none">
                                {b.clientName ?? t("dash_unknown_client")}
                              </span>
                              {b.historicalNoShowCount > 0 && (
                                <span
                                  className="size-1.5 shrink-0 rounded-full bg-[#F59E0B]"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                        {Array.from(dayOverflows.values()).map((ov) => (
                          <button
                            key={`wk-ov-${key}-${ov.start}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerHaptic("selection");
                              onSelectBooking(ov.first);
                            }}
                            className="tactile absolute z-[2] flex items-center justify-center rounded-[6px] border border-[var(--border)] bg-secondary font-mono font-medium text-[10px] text-foreground hover:bg-[var(--surface-elevated)]"
                            style={{
                              top: `${topPx(ov.start) + 1}px`,
                              height: `${heightPx(ov.end - ov.start) - 2}px`,
                              left: "calc(2px + (100% - 4px) * 0.5)",
                              width: "calc((100% - 4px) * 0.5 - 2px)",
                            }}>
                            +{ov.count}
                          </button>
                        ))}
                      </>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </div>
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
      className="flex h-full min-h-[320px] w-full flex-col gap-1.5 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-2.5 select-none">
      <div className="grid shrink-0 grid-cols-7 gap-1 text-center font-mono text-[10px] text-muted-foreground">
        {weekdayLabels.map((label, idx) => (
          <span key={WEEKDAY_ANCHORS[idx]}>{label}</span>
        ))}
      </div>
      <div
        className="grid min-h-0 flex-1 grid-cols-7 gap-1"
        style={{ gridTemplateRows: `repeat(${rowsCount}, minmax(48px, 1fr))` }}>
        {data.monthCells.map((cell) => {
          const isToday = cell.dateKey === data.todayDateKey;
          const isSelected = cell.dateKey === selectedDateKey;
          const fillPct =
            cell.occupancyPercent ?? (cell.bookingCount > 0 ? Math.min(100, cell.bookingCount * 20) : 0);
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
                  ? "border-[var(--hairline)] bg-card hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]"
                  : "border-transparent bg-transparent opacity-35",
                isToday && "ring-1 ring-foreground/40",
                isSelected && "border-foreground bg-secondary"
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
                    className="absolute inset-y-0 left-0 rounded-full bg-foreground/80"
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
