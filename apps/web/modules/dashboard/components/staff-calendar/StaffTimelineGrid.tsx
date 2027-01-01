"use client";

import { PlusIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { assignLanes } from "@rondevu/features/dashboard/lib/viewUtils";
import type {
  TeamDailyScheduleBookingDto,
  TeamDailyScheduleDto,
  TeamDailyScheduleStaffDto,
} from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, m } from "framer-motion";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { ConfirmationActionHandlers } from "../confirmation-actions";
import { deriveConfirmationStatus } from "../confirmation-badge";
import { fmtClock, useFormatDuration } from "../primitives";
import { StaffBookingBlock } from "./StaffBookingBlock";
import {
  type ConfirmationFilter,
  computeBlockHeightPx,
  computeVisualEndMinute,
  type EmptySlotSelection,
  findNextOpenMinute,
  formatFreeHoursShort,
  getInitials,
  type TeamBookingWithStaff,
} from "./types";

const DRAG_HYSTERESIS_PX = 10;

export interface StaffTimelineGridHandle {
  scrollToNow: () => void;
}

interface StaffTimelineGridProps {
  schedule: TeamDailyScheduleDto;
  visibleStaff: TeamDailyScheduleStaffDto[];
  filter: ConfirmationFilter;
  selectedBookingId: number | null;
  onSelectBooking: (entry: TeamBookingWithStaff | null) => void;
  onSelectEmptySlot: (slot: EmptySlotSelection) => void;
  handlers: ConfirmationActionHandlers;
  startHour: number;
  endHour: number;
  hourHeightPx: number;
  nowMinute: number;
  isToday: boolean;
  focusedStaffUserId: number | null;
  onToggleFocusStaff: (userId: number) => void;
  onNowVisibilityChange?: (isOutOfView: boolean) => void;
  dateDirection?: 1 | -1;
}

interface HoverGhostState {
  staffUserId: number;
  startMinute: number;
  durationMinutes: number;
  isDragging: boolean;
}

interface DragState {
  staffUserId: number;
  staffName: string;
  anchorMinute: number;
  currentEndMinute: number;
  startClientY: number;
  movedBeyondHysteresis: boolean;
}

function snapTo15(minute: number, minMinute: number, maxMinute: number): number {
  const snapped = Math.floor(minute / 15) * 15;
  return Math.max(minMinute, Math.min(maxMinute - 15, snapped));
}

export const StaffTimelineGrid = forwardRef<StaffTimelineGridHandle, StaffTimelineGridProps>(
  function StaffTimelineGrid(
    {
      schedule,
      visibleStaff,
      filter,
      selectedBookingId,
      onSelectBooking,
      onSelectEmptySlot,
      handlers,
      startHour,
      endHour,
      hourHeightPx,
      nowMinute,
      isToday,
      focusedStaffUserId,
      onToggleFocusStaff,
      onNowVisibilityChange,
      dateDirection = 1,
    },
    ref
  ) {
    const { t, i18n } = useLocale();
    const isTr = i18n.language.startsWith("tr");
    const { reducedMotion } = useAccessibilityPrefs();
    const formatDuration = useFormatDuration();
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const hasAutoScrolledRef = useRef(false);
    const dragRef = useRef<DragState | null>(null);
    const [scrolledX, setScrolledX] = useState(false);
    const [ghost, setGhost] = useState<HoverGhostState | null>(null);

    const hours = useMemo(
      () => Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i),
      [startHour, endHour]
    );

    const totalHeightPx = (endHour - startHour) * hourHeightPx;
    const minMinute = startHour * 60;
    const maxMinute = endHour * 60;
    const showNowLine = isToday && nowMinute >= minMinute && nowMinute <= maxMinute;
    const nowTopPx = ((nowMinute - minMinute) / 60) * hourHeightPx;

    const scrollToNow = useCallback(() => {
      const el = scrollContainerRef.current;
      if (!el || !showNowLine) return;
      const targetTop = Math.max(0, nowTopPx - 96);
      el.scrollTo({ top: targetTop, behavior: "smooth" });
    }, [nowTopPx, showNowLine]);

    useImperativeHandle(ref, () => ({ scrollToNow }), [scrollToNow]);

    // One-time auto-scroll to "now" when opening today
    useEffect(() => {
      if (!isToday || !showNowLine || hasAutoScrolledRef.current) return;
      const el = scrollContainerRef.current;
      if (!el) return;
      hasAutoScrolledRef.current = true;
      const targetTop = Math.max(0, nowTopPx - 96);
      el.scrollTop = targetTop;
    }, [isToday, showNowLine, nowTopPx]);

    // Track horizontal scroll shadow & whether live now-line is out of view
    const handleScroll = useCallback(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      setScrolledX(el.scrollLeft > 2);
      if (onNowVisibilityChange && showNowLine) {
        const headerOffset = 58;
        const visibleTop = el.scrollTop;
        const visibleBottom = el.scrollTop + el.clientHeight - headerOffset;
        const outOfView = nowTopPx < visibleTop + 8 || nowTopPx > visibleBottom - 8;
        onNowVisibilityChange(outOfView);
      }
    }, [nowTopPx, onNowVisibilityChange, showNowLine]);

    useEffect(() => {
      handleScroll();
    }, [handleScroll, hourHeightPx, schedule.dateKey]);

    const minuteFromPointer = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const offsetY = Math.max(0, e.clientY - rect.top);
        const rawMinute = minMinute + (offsetY / hourHeightPx) * 60;
        return snapTo15(rawMinute, minMinute, maxMinute);
      },
      [hourHeightPx, maxMinute, minMinute]
    );

    const handleColumnPointerDown = (
      e: React.PointerEvent<HTMLDivElement>,
      member: TeamDailyScheduleStaffDto
    ) => {
      if (e.button !== 0) return;
      // Ignore clicks on booking blocks
      if ((e.target as HTMLElement).closest('[data-booking-block="true"]')) return;
      const startMin = minuteFromPointer(e);
      dragRef.current = {
        staffUserId: member.userId,
        staffName: member.name,
        anchorMinute: startMin,
        currentEndMinute: Math.min(maxMinute, startMin + 30),
        startClientY: e.clientY,
        movedBeyondHysteresis: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      setGhost({
        staffUserId: member.userId,
        startMinute: startMin,
        durationMinutes: 30,
        isDragging: false,
      });
    };

    const handleColumnPointerMove = (
      e: React.PointerEvent<HTMLDivElement>,
      member: TeamDailyScheduleStaffDto
    ) => {
      const drag = dragRef.current;
      if (drag && drag.staffUserId === member.userId) {
        const deltaY = Math.abs(e.clientY - drag.startClientY);
        if (deltaY >= DRAG_HYSTERESIS_PX) {
          drag.movedBeyondHysteresis = true;
        }
        if (drag.movedBeyondHysteresis) {
          const rect = e.currentTarget.getBoundingClientRect();
          const offsetY = Math.max(0, e.clientY - rect.top);
          const pointerMin = minMinute + (offsetY / hourHeightPx) * 60;
          const snappedEnd = Math.ceil(pointerMin / 15) * 15;
          const clampedEnd = Math.max(drag.anchorMinute + 15, Math.min(maxMinute, snappedEnd));
          drag.currentEndMinute = clampedEnd;
          setGhost({
            staffUserId: member.userId,
            startMinute: drag.anchorMinute,
            durationMinutes: clampedEnd - drag.anchorMinute,
            isDragging: true,
          });
        }
        return;
      }

      if ((e.target as HTMLElement).closest('[data-booking-block="true"]')) {
        setGhost((prev) => (prev && !prev.isDragging ? null : prev));
        return;
      }

      const hoverMin = minuteFromPointer(e);
      setGhost((prev) => {
        if (prev && !prev.isDragging && prev.staffUserId === member.userId && prev.startMinute === hoverMin) {
          return prev;
        }
        return {
          staffUserId: member.userId,
          startMinute: hoverMin,
          durationMinutes: 30,
          isDragging: false,
        };
      });
    };

    const handleColumnPointerUp = (
      e: React.PointerEvent<HTMLDivElement>,
      member: TeamDailyScheduleStaffDto
    ) => {
      const drag = dragRef.current;
      if (!drag || drag.staffUserId !== member.userId) return;
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if already released
      }

      triggerHaptic("selection");
      const suggestedDuration = drag.movedBeyondHysteresis
        ? Math.max(15, drag.currentEndMinute - drag.anchorMinute)
        : undefined;

      onSelectEmptySlot({
        staffUserId: member.userId,
        staffName: member.name,
        startMinute: drag.anchorMinute,
        startTimeHHMM: fmtClock(drag.anchorMinute),
        suggestedDurationMinutes: suggestedDuration,
      });
      setGhost(null);
    };

    const handleColumnPointerLeave = () => {
      if (!dragRef.current) {
        setGhost(null);
      }
    };

    const windowMinutes = Math.max(60, (endHour - startHour) * 60);
    const colMinWidthClass =
      visibleStaff.length <= 1
        ? "min-w-full"
        : visibleStaff.length <= 4
          ? "min-w-[196px] lg:min-w-[200px]"
          : "min-w-[196px] lg:min-w-[208px]";

    return (
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        data-testid="staff-timeline-grid"
        className="relative hidden h-[calc(100dvh-236px)] min-h-[520px] max-h-[920px] overflow-auto bg-background/35 md:block">
        <div className="min-w-max">
          {/* Sticky Staff Header Row */}
          <div className="sticky top-0 z-30 flex border-[var(--hairline)] border-b bg-card/95 backdrop-blur-md">
            {/* Top-left sticky corner cell */}
            <div
              className={cn(
                "sticky left-0 z-40 flex w-14 shrink-0 flex-col items-end justify-center border-[var(--hairline)] border-r bg-card px-2 py-2",
                scrolledX && "shadow-[4px_0_12px_-6px_rgba(0,0,0,0.18)]"
              )}>
              <span className="type-micro font-mono text-[10px] text-muted-foreground/75">
                {isTr ? "Saat" : "Time"}
              </span>
            </div>

            {/* Staff column headers */}
            <div className="flex flex-1 divide-x divide-[var(--hairline)]">
              {visibleStaff.map((member) => {
                const activeBookings = member.bookings.filter(
                  (b) => b.bookingStatus !== "CANCELLED" && b.bookingStatus !== "REJECTED"
                );
                const visibleBookings = member.bookings.filter(
                  (b) => filter === "all" || deriveConfirmationStatus(b) === filter
                );
                const bookedMinutes = activeBookings.reduce(
                  (acc, b) => acc + Math.max(15, b.durationMinutes),
                  0
                );
                const freeMinutes = Math.max(0, windowMinutes - bookedMinutes);
                const occPct = Math.min(100, Math.round((bookedMinutes / windowMinutes) * 100));
                const isFocused = focusedStaffUserId === member.userId;

                return (
                  <div
                    key={member.userId}
                    className={cn(
                      "group/col relative flex flex-1 items-center justify-between gap-2 px-3 py-2.5 transition-colors",
                      colMinWidthClass,
                      isFocused && "bg-foreground/[0.03] dark:bg-white/[0.03]"
                    )}>
                    <button
                      type="button"
                      onDoubleClick={() => {
                        triggerHaptic("selection");
                        onToggleFocusStaff(member.userId);
                      }}
                      title={
                        isFocused
                          ? `${t("dash_cal_staff_show_all")} (Esc)`
                          : `${t("dash_cal_staff_focus")} (${isTr ? "çift tıkla" : "double-click"})`
                      }
                      className="tactile flex min-w-0 flex-1 items-center gap-2 text-left">
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          className="size-[26px] shrink-0 rounded-full border border-border object-cover"
                        />
                      ) : (
                        <span className="inline-flex size-[26px] shrink-0 items-center justify-center rounded-full border border-border bg-muted font-medium text-[10.5px] text-foreground">
                          {getInitials(member.name)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[12.5px] text-foreground leading-tight">
                          {member.name}
                        </p>
                        <p className="type-micro tnum truncate text-muted-foreground leading-tight">
                          {visibleBookings.length} {isTr ? "rnd" : "bk"} ·{" "}
                          {t("dash_cal_free_gap", {
                            duration: formatFreeHoursShort(freeMinutes, isTr),
                          })}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={t("dash_cal_staff_add_booking", { name: member.name })}
                      title={t("dash_cal_staff_add_booking", { name: member.name })}
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic("selection");
                        const nextMin = findNextOpenMinute(
                          member.bookings,
                          startHour,
                          endHour,
                          isToday,
                          nowMinute
                        );
                        onSelectEmptySlot({
                          staffUserId: member.userId,
                          staffName: member.name,
                          startMinute: nextMin,
                          startTimeHHMM: fmtClock(nextMin),
                        });
                      }}
                      className="tactile inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-transparent text-muted-foreground/70 transition-all hover:border-border hover:bg-background hover:text-foreground focus-visible:opacity-100 md:opacity-55 md:group-hover/col:opacity-100">
                      <PlusIcon className="size-3.5" />
                    </button>

                    {/* 2px bottom occupancy bar */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-border/40">
                      <m.span
                        initial={false}
                        animate={{ scaleX: occPct / 100 }}
                        transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                        className={cn(
                          "block h-full w-full origin-left",
                          occPct >= 85 ? "bg-foreground" : "bg-foreground/60"
                        )}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grid Body */}
          <div className="relative flex" style={{ height: `${totalHeightPx}px` }}>
            {/* Sticky Left Time Axis */}
            <div
              className={cn(
                "sticky left-0 z-20 w-14 shrink-0 border-[var(--hairline)] border-r bg-card/95 backdrop-blur-sm",
                scrolledX && "shadow-[4px_0_12px_-6px_rgba(0,0,0,0.18)]"
              )}>
              {hours.slice(0, -1).map((hour) => {
                const topPx = (hour - startHour) * hourHeightPx;
                return (
                  <span
                    key={hour}
                    style={{ top: `${topPx}px` }}
                    className={cn(
                      "type-micro tnum pointer-events-none absolute right-2 font-mono text-muted-foreground/80",
                      hour === startHour ? "top-1 translate-y-0" : "-translate-y-1/2"
                    )}>
                    {`${String(hour).padStart(2, "0")}:00`}
                  </span>
                );
              })}

              {showNowLine && (
                <span
                  style={{ top: `${nowTopPx}px` }}
                  className="tnum pointer-events-none absolute right-1.5 z-30 -translate-y-1/2 rounded bg-foreground px-1.5 py-0.5 font-mono font-medium text-[10px] text-background leading-none dark:bg-[#F4F4F2] dark:text-[#121214]">
                  {fmtClock(nowMinute)}
                </span>
              )}
            </div>

            {/* Staff Columns Container */}
            <AnimatePresence mode="wait" initial={false}>
              <m.div
                key={schedule.dateKey}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: dateDirection * 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: dateDirection * -16 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                className="relative flex flex-1 divide-x divide-[var(--hairline)]">
              {/* Background Guide Lines + Past Veil + Live Now Line */}
              <div className="pointer-events-none absolute inset-0">
                {/* Past-hours subtle veil (today only) */}
                {showNowLine && nowTopPx > 0 && (
                  <div
                    style={{ top: 0, height: `${nowTopPx}px` }}
                    className="absolute inset-x-0 z-[1] bg-muted/25 dark:bg-black/20"
                  />
                )}

                {/* Full-hour and half-hour dashed hairlines */}
                {hours.slice(0, -1).map((hour) => {
                  const hourTop = (hour - startHour) * hourHeightPx;
                  const halfTop = hourTop + hourHeightPx / 2;
                  return (
                    <div key={hour}>
                      {hour !== startHour && (
                        <div
                          style={{ top: `${hourTop}px` }}
                          className="absolute inset-x-0 border-[var(--hairline)] border-t"
                        />
                      )}
                      <div
                        style={{ top: `${halfTop}px` }}
                        className="absolute inset-x-0 border-border/25 border-t border-dashed"
                      />
                    </div>
                  );
                })}

                {/* Live Now Indicator Line */}
                {showNowLine && (
                  <div
                    style={{ top: `${nowTopPx}px` }}
                    className="absolute inset-x-0 z-[12] flex items-center">
                    <span className="-ml-1 size-2 shrink-0 rounded-full bg-foreground dark:bg-[#F4F4F2]" />
                    <span className="h-[1.5px] flex-1 bg-foreground/90 dark:bg-[#F4F4F2]/90" />
                  </div>
                )}
              </div>

              {/* Per-Staff Interactive Columns */}
              {visibleStaff.map((member) => {
                const memberBookings = member.bookings.filter(
                  (b) => filter === "all" || deriveConfirmationStatus(b) === filter
                );

                // Collision-safe lane assignment per staff column (visual-height aware)
                const lanedBookings = assignLanes(
                  memberBookings.map((b) => ({
                    booking: b,
                    start: b.startMinute,
                    end: computeVisualEndMinute(b.startMinute, b.durationMinutes, hourHeightPx),
                  }))
                );

                const showGhostHere = ghost && ghost.staffUserId === member.userId;
                const ghostTopPx = showGhostHere ? ((ghost.startMinute - minMinute) / 60) * hourHeightPx : 0;
                const ghostHeightPx = showGhostHere
                  ? Math.max(32, (ghost.durationMinutes / 60) * hourHeightPx - 2)
                  : 0;

                return (
                  <div
                    key={member.userId}
                    data-staff-column={member.userId}
                    onPointerDown={(e) => handleColumnPointerDown(e, member)}
                    onPointerMove={(e) => handleColumnPointerMove(e, member)}
                    onPointerUp={(e) => handleColumnPointerUp(e, member)}
                    onPointerLeave={handleColumnPointerLeave}
                    className={cn("relative flex-1 cursor-crosshair select-none", colMinWidthClass)}>
                    {/* Empty-slot hover / drag ghost */}
                    {showGhostHere && (
                      <m.div
                        data-testid="empty-slot-ghost"
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                        style={{
                          top: `${ghostTopPx + 1}px`,
                          height: `${ghostHeightPx}px`,
                        }}
                        className="pointer-events-none absolute inset-x-1.5 z-[4] flex items-center justify-between gap-2 overflow-hidden rounded-lg border border-foreground/30 border-dashed bg-foreground/[0.04] px-2.5 dark:bg-white/[0.05]">
                        <span className="tnum truncate font-medium font-mono text-[11px] text-foreground/85">
                          + {fmtClock(ghost.startMinute)}
                          {ghost.isDragging
                            ? `–${fmtClock(ghost.startMinute + ghost.durationMinutes)} · ${formatDuration(ghost.durationMinutes)}`
                            : ""}
                        </span>
                        {!ghost.isDragging && (
                          <span className="hidden truncate text-[10.5px] text-muted-foreground xl:inline">
                            {t("dash_cal_slot_add_hint")}
                          </span>
                        )}
                      </m.div>
                    )}

                    {/* Booking blocks */}
                    {lanedBookings.map(({ booking, lane, lanes }, blockIdx) => {
                      const status = deriveConfirmationStatus(booking);
                      const topPx = Math.max(0, ((booking.startMinute - minMinute) / 60) * hourHeightPx);
                      const heightPx = computeBlockHeightPx(booking.durationMinutes, hourHeightPx);
                      const isSelected = booking.bookingId === selectedBookingId;

                      return (
                        <StaffBookingBlock
                          key={booking.bookingId}
                          booking={booking}
                          staff={member}
                          status={status}
                          topPx={topPx}
                          heightPx={heightPx}
                          lane={lane}
                          lanes={lanes}
                          timeZone={schedule.timeZone}
                          isSelected={isSelected}
                          staggerIndex={blockIdx}
                          onSelect={(entry) => {
                            if (selectedBookingId === entry.booking.bookingId) {
                              onSelectBooking(null);
                            } else {
                              onSelectBooking(entry);
                            }
                          }}
                          handlers={handlers}
                        />
                      );
                    })}
                  </div>
                );
              })}
              </m.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    );
  }
);
