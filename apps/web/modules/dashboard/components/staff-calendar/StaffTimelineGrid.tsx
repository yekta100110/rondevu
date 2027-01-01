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
  OriginPopover,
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
  type CalendarDensity,
  type ConfirmationFilter,
  computeBlockHeightPx,
  computeFitHourHeight,
  computeVisualEndMinute,
  type EmptySlotSelection,
  findNextOpenMinute,
  formatFreeHoursShort,
  getInitials,
  getMinBlockHeightPx,
  type TeamBookingWithStaff,
  ZOOM_HOUR_HEIGHT_PX,
} from "./types";

const DRAG_HYSTERESIS_PX = 10;
const MAX_VISIBLE_STAFF_LANES = 2;
const GRID_TOP_PAD_PX = 4;
const GRID_BOTTOM_PAD_PX = 4;
const GRID_VERTICAL_PAD_PX = GRID_TOP_PAD_PX + GRID_BOTTOM_PAD_PX;

export interface StaffTimelineGridHandle {
  scrollToNow: () => void;
}

interface StaffTimelineGridProps {
  schedule: TeamDailyScheduleDto;
  visibleStaff: TeamDailyScheduleStaffDto[];
  filter: ConfirmationFilter;
  density: CalendarDensity;
  selectedBookingId: number | null;
  onSelectBooking: (entry: TeamBookingWithStaff | null) => void;
  onSelectEmptySlot: (slot: EmptySlotSelection) => void;
  handlers: ConfirmationActionHandlers;
  startHour: number;
  endHour: number;
  nowMinute: number;
  isToday: boolean;
  focusedStaffUserId: number | null;
  onToggleFocusStaff: (userId: number) => void;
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
      density,
      selectedBookingId,
      onSelectBooking,
      onSelectEmptySlot,
      handlers,
      startHour,
      endHour,
      nowMinute,
      isToday,
      focusedStaffUserId,
      onToggleFocusStaff,
      dateDirection = 1,
    },
    ref
  ) {
    const { t, i18n } = useLocale();
    const isTr = i18n.language.startsWith("tr");
    const { reducedMotion } = useAccessibilityPrefs();
    const formatDuration = useFormatDuration();
    const scrollContainerRef = useRef<HTMLDivElement | null>(null);
    const bodyViewportRef = useRef<HTMLDivElement | null>(null);
    const dragRef = useRef<DragState | null>(null);
    const [bodyHeightPx, setBodyHeightPx] = useState<number>(580);
    const [scrolledX, setScrolledX] = useState(false);
    const [ghost, setGhost] = useState<HoverGhostState | null>(null);

    useEffect(() => {
      const el = bodyViewportRef.current;
      if (!el) return;
      const update = () => {
        if (el.clientHeight > 0) {
          setBodyHeightPx(el.clientHeight);
        }
      };
      update();
      if (typeof ResizeObserver === "undefined") return;
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    const hours = useMemo(
      () => Array.from({ length: endHour - startHour + 1 }, (_, i) => startHour + i),
      [startHour, endHour]
    );

    const totalHours = Math.max(1, endHour - startHour);
    const hourHeightPx = useMemo(() => {
      if (density === "zoom") return ZOOM_HOUR_HEIGHT_PX;
      return computeFitHourHeight(bodyHeightPx, totalHours, GRID_VERTICAL_PAD_PX);
    }, [bodyHeightPx, density, totalHours]);

    const minBlockHeightPx = getMinBlockHeightPx(density);
    const totalHeightPx = totalHours * hourHeightPx + GRID_VERTICAL_PAD_PX;
    const fitsWithoutVerticalScroll = density === "fit" && totalHeightPx <= bodyHeightPx + 1;
    const minMinute = startHour * 60;
    const maxMinute = endHour * 60;
    const showNowLine = isToday && nowMinute >= minMinute && nowMinute <= maxMinute;
    const nowTopPx = GRID_TOP_PAD_PX + ((nowMinute - minMinute) / 60) * hourHeightPx;

    const scrollToNow = useCallback(() => {
      const el = scrollContainerRef.current;
      if (!el || !showNowLine || fitsWithoutVerticalScroll) return;
      const targetTop = Math.max(0, nowTopPx - 96);
      el.scrollTo({ top: targetTop, behavior: "smooth" });
    }, [fitsWithoutVerticalScroll, nowTopPx, showNowLine]);

    useImperativeHandle(ref, () => ({ scrollToNow }), [scrollToNow]);

    const handleScroll = useCallback(() => {
      const el = scrollContainerRef.current;
      if (!el) return;
      setScrolledX(el.scrollLeft > 2);
    }, []);

    const minuteFromPointer = useCallback(
      (e: React.PointerEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const offsetY = Math.max(0, e.clientY - rect.top - GRID_TOP_PAD_PX);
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
      if ((e.target as HTMLElement).closest('[data-booking-block="true"], [data-overflow-pill="true"]'))
        return;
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
          const offsetY = Math.max(0, e.clientY - rect.top - GRID_TOP_PAD_PX);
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

      if ((e.target as HTMLElement).closest('[data-booking-block="true"], [data-overflow-pill="true"]')) {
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
    const needsHorizontalScroll = visibleStaff.length >= 6;
    const colWidthClass = needsHorizontalScroll ? "min-w-[184px] flex-1" : "min-w-0 flex-1";

    return (
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        data-testid="staff-timeline-grid"
        data-density={density}
        className={cn(
          "relative hidden min-h-0 flex-1 flex-col bg-[var(--surface-subtle)] md:flex",
          needsHorizontalScroll ? "overflow-x-auto" : "overflow-x-hidden",
          fitsWithoutVerticalScroll ? "overflow-y-hidden" : "overflow-y-auto overscroll-contain"
        )}>
        <div className={cn("flex min-h-0 flex-1 flex-col", needsHorizontalScroll ? "min-w-max" : "w-full")}>
          {/* Sticky Compact Single-Row Staff Header (40px + 2px bar) */}
          <div className="sticky top-0 z-30 flex h-[40px] shrink-0 border-[var(--hairline)] border-b bg-card">
            <div
              className={cn(
                "sticky left-0 z-40 flex w-[52px] shrink-0 items-center justify-end border-[var(--hairline)] border-r bg-card px-2",
                scrolledX && "shadow-[4px_0_12px_-6px_rgba(0,0,0,0.28)]"
              )}>
              <span className="type-micro font-mono text-[10px] text-muted-foreground/75">
                {isTr ? "Saat" : "Time"}
              </span>
            </div>

            <div className="flex min-w-0 flex-1 divide-x divide-[var(--hairline)]">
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
                      "group/col relative flex items-center justify-between gap-1.5 px-2.5 transition-colors",
                      colWidthClass,
                      isFocused && "bg-secondary/70"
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
                      className="tactile flex min-w-0 flex-1 items-center gap-1.5 text-left">
                      {member.avatarUrl ? (
                        <img
                          src={member.avatarUrl}
                          alt={member.name}
                          className="size-[22px] shrink-0 rounded-full border border-[var(--border)] object-cover"
                        />
                      ) : (
                        <span className="inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-secondary font-medium text-[9.5px] text-foreground">
                          {getInitials(member.name)}
                        </span>
                      )}
                      <span className="min-w-0 truncate font-medium text-[12px] text-foreground leading-none">
                        {member.name}
                      </span>
                      <span className="tnum shrink-0 font-mono text-[10.5px] text-muted-foreground leading-none">
                        {visibleBookings.length}·{formatFreeHoursShort(freeMinutes, isTr)}
                      </span>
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
                      className="tactile inline-flex size-5 shrink-0 items-center justify-center rounded border border-transparent text-muted-foreground/70 transition-all hover:border-[var(--border)] hover:bg-secondary hover:text-foreground focus-visible:opacity-100 md:opacity-50 md:group-hover/col:opacity-100">
                      <PlusIcon className="size-3" />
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

          {/* Grid Body Viewport (measured by ResizeObserver) */}
          <div ref={bodyViewportRef} className="relative min-h-0 flex-1">
            <div className="relative flex w-full" style={{ height: `${totalHeightPx}px` }}>
              {/* Sticky Left Time Axis */}
              <div
                className={cn(
                  "sticky left-0 z-20 w-[52px] shrink-0 border-[var(--hairline)] border-r bg-card",
                  scrolledX && "shadow-[4px_0_12px_-6px_rgba(0,0,0,0.28)]"
                )}>
                {hours.map((hour, idx) => {
                  const topPx = GRID_TOP_PAD_PX + (hour - startHour) * hourHeightPx;
                  return (
                    <span
                      key={hour}
                      style={{ top: `${topPx}px` }}
                      className={cn(
                        "type-micro tnum pointer-events-none absolute right-1.5 font-mono text-[10px] text-muted-foreground/80",
                        idx === 0
                          ? "translate-y-0"
                          : idx === hours.length - 1
                            ? "-translate-y-full"
                            : "-translate-y-1/2"
                      )}>
                      {`${String(hour).padStart(2, "0")}:00`}
                    </span>
                  );
                })}

                {showNowLine && (
                  <span
                    style={{ top: `${nowTopPx}px` }}
                    className="tnum pointer-events-none absolute right-1 z-30 -translate-y-1/2 rounded bg-foreground px-1 py-0.5 font-mono font-medium text-[9.5px] text-background leading-none">
                    {fmtClock(nowMinute)}
                  </span>
                )}
              </div>

              {/* Staff Columns Container */}
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={schedule.dateKey}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: dateDirection * 14 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: dateDirection * -14 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  className="relative flex min-w-0 flex-1 divide-x divide-[var(--hairline)]">
                  {/* Background Guide Lines + Past Veil + Live Now Line */}
                  <div className="pointer-events-none absolute inset-0">
                    {showNowLine && nowTopPx > GRID_TOP_PAD_PX && (
                      <div
                        style={{
                          top: `${GRID_TOP_PAD_PX}px`,
                          height: `${Math.max(0, nowTopPx - GRID_TOP_PAD_PX)}px`,
                        }}
                        className="absolute inset-x-0 z-[1] bg-muted/25 dark:bg-black/25"
                      />
                    )}

                    {hours.slice(0, -1).map((hour) => {
                      const hourTop = GRID_TOP_PAD_PX + (hour - startHour) * hourHeightPx;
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
                            className="absolute inset-x-0 border-[var(--hairline)] border-t border-dashed opacity-50"
                          />
                        </div>
                      );
                    })}

                    {showNowLine && (
                      <div
                        style={{ top: `${nowTopPx}px` }}
                        className="absolute inset-x-0 z-[12] flex items-center">
                        <span className="-ml-1 size-1.5 shrink-0 rounded-full bg-foreground" />
                        <span className="h-[1.5px] flex-1 bg-foreground/90" />
                      </div>
                    )}
                  </div>

                  {/* Per-Staff Interactive Columns */}
                  {visibleStaff.map((member) => {
                    const memberBookings = member.bookings.filter(
                      (b) => filter === "all" || deriveConfirmationStatus(b) === filter
                    );

                    const lanedBookings = assignLanes(
                      memberBookings.map((b) => ({
                        booking: b,
                        start: b.startMinute,
                        end: computeVisualEndMinute(
                          b.startMinute,
                          b.durationMinutes,
                          hourHeightPx,
                          minBlockHeightPx
                        ),
                      }))
                    );

                    const visibleColumnBlocks: typeof lanedBookings = [];
                    const columnOverflows = new Map<
                      number,
                      { start: number; end: number; bookings: TeamDailyScheduleBookingDto[] }
                    >();

                    for (const item of lanedBookings) {
                      if (item.lanes <= MAX_VISIBLE_STAFF_LANES || item.lane < MAX_VISIBLE_STAFF_LANES - 1) {
                        visibleColumnBlocks.push(item);
                      } else {
                        const key = item.start;
                        const existing = columnOverflows.get(key);
                        if (existing) {
                          existing.bookings.push(item.booking);
                          existing.end = Math.max(existing.end, item.end);
                        } else {
                          columnOverflows.set(key, {
                            start: item.start,
                            end: item.end,
                            bookings: [item.booking],
                          });
                        }
                      }
                    }

                    const showGhostHere = ghost && ghost.staffUserId === member.userId;
                    const ghostTopPx = showGhostHere
                      ? GRID_TOP_PAD_PX + ((ghost.startMinute - minMinute) / 60) * hourHeightPx
                      : 0;
                    const ghostHeightPx = showGhostHere
                      ? Math.max(minBlockHeightPx, (ghost.durationMinutes / 60) * hourHeightPx - 2)
                      : 0;

                    return (
                      <div
                        key={member.userId}
                        data-staff-column={member.userId}
                        onPointerDown={(e) => handleColumnPointerDown(e, member)}
                        onPointerMove={(e) => handleColumnPointerMove(e, member)}
                        onPointerUp={(e) => handleColumnPointerUp(e, member)}
                        onPointerLeave={handleColumnPointerLeave}
                        className={cn("relative cursor-crosshair select-none", colWidthClass)}>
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
                            className="pointer-events-none absolute inset-x-1 z-[4] flex items-center justify-between gap-1.5 overflow-hidden rounded-md border border-foreground/30 border-dashed bg-foreground/[0.04] px-2 dark:bg-white/[0.05]">
                            <span className="tnum truncate font-medium font-mono text-[10.5px] text-foreground/85">
                              + {fmtClock(ghost.startMinute)}
                              {ghost.isDragging
                                ? `–${fmtClock(ghost.startMinute + ghost.durationMinutes)} · ${formatDuration(ghost.durationMinutes)}`
                                : ""}
                            </span>
                            {!ghost.isDragging && (
                              <span className="hidden truncate text-[10px] text-muted-foreground xl:inline">
                                {t("dash_cal_slot_add_hint")}
                              </span>
                            )}
                          </m.div>
                        )}

                        {visibleColumnBlocks.map(({ booking, lane, lanes }, blockIdx) => {
                          const status = deriveConfirmationStatus(booking);
                          const topPx =
                            GRID_TOP_PAD_PX +
                            Math.max(0, ((booking.startMinute - minMinute) / 60) * hourHeightPx);
                          const heightPx = computeBlockHeightPx(
                            booking.durationMinutes,
                            hourHeightPx,
                            minBlockHeightPx
                          );
                          const isSelected = booking.bookingId === selectedBookingId;
                          const effectiveLanes = Math.min(MAX_VISIBLE_STAFF_LANES, lanes);

                          return (
                            <StaffBookingBlock
                              key={booking.bookingId}
                              booking={booking}
                              staff={member}
                              status={status}
                              topPx={topPx}
                              heightPx={heightPx}
                              lane={lane}
                              lanes={effectiveLanes}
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

                        {/* Overflow (+N) pills when > 2 overlapping bookings in a staff column */}
                        {Array.from(columnOverflows.values()).map((ov) => {
                          const ovTop =
                            GRID_TOP_PAD_PX + Math.max(0, ((ov.start - minMinute) / 60) * hourHeightPx);
                          const ovHeight = computeBlockHeightPx(
                            ov.end - ov.start,
                            hourHeightPx,
                            minBlockHeightPx
                          );
                          return (
                            <div
                              key={`staff-ov-${member.userId}-${ov.start}`}
                              data-overflow-pill="true"
                              style={{
                                top: `${ovTop + 1}px`,
                                height: `${ovHeight}px`,
                                left: "calc(50% + 2px)",
                                width: "calc(50% - 5px)",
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
                                    className="tactile flex h-full w-full items-center justify-center rounded-[6px] border border-[var(--border-strong)] bg-secondary font-mono font-medium text-[10.5px] text-foreground hover:bg-[var(--surface-elevated)]">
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
                                        key={ob.bookingId}
                                        type="button"
                                        onClick={() => {
                                          triggerHaptic("selection");
                                          onSelectBooking({
                                            booking: ob,
                                            staff: member,
                                            status: deriveConfirmationStatus(ob),
                                          });
                                          close();
                                        }}
                                        className="tactile flex w-full items-center justify-between gap-2 rounded-[7px] px-2 py-1.5 text-left text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                                        <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                                          {ob.customerName ?? t("dash_unknown_client")}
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
      </div>
    );
  }
);
