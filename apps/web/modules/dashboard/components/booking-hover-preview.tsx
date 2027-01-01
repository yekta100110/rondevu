"use client";

import { REDUCED_TRANSITION, SPRINGS, useAccessibilityPrefs } from "@rondevu/ui/components/fluid";
import { AnimatePresence, m } from "framer-motion";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const HOVER_DELAY_MS = 180;
const CARD_WIDTH_PX = 264;
const VIEWPORT_MARGIN_PX = 12;

export interface BookingHoverPreviewProps {
  customerName: string;
  phone?: string | null;
  serviceTitle: string;
  timeRange: string;
  durationLabel: string;
  statusBadge: ReactNode;
  creditLabel?: string | null;
  noShowHistoryLabel?: string | null;
  note?: string | null;
  calledLabel?: string | null;
}

export function useBookingHoverPreview() {
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleMouseEnter = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      clearTimer();
      const target = e.currentTarget;
      timerRef.current = setTimeout(() => {
        const rect = target.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          setAnchorRect(rect);
        }
      }, HOVER_DELAY_MS);
    },
    [clearTimer]
  );

  const handleClose = useCallback(() => {
    clearTimer();
    setAnchorRect(null);
  }, [clearTimer]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  return {
    anchorRect,
    hoverHandlers: {
      onMouseEnter: handleMouseEnter,
      onMouseLeave: handleClose,
      onPointerDown: handleClose,
    },
    closePreview: handleClose,
  };
}

export function BookingHoverPreviewCard({
  anchorRect,
  customerName,
  phone,
  serviceTitle,
  timeRange,
  durationLabel,
  statusBadge,
  creditLabel,
  noShowHistoryLabel,
  note,
  calledLabel,
}: BookingHoverPreviewProps & { anchorRect: DOMRect | null }) {
  const { reducedMotion } = useAccessibilityPrefs();

  if (typeof document === "undefined") return null;

  let left = 0;
  let top = 0;

  if (anchorRect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const fitsRight = anchorRect.right + 8 + CARD_WIDTH_PX + VIEWPORT_MARGIN_PX <= vw;
    left = fitsRight
      ? anchorRect.right + 8
      : Math.max(VIEWPORT_MARGIN_PX, anchorRect.left - CARD_WIDTH_PX - 8);
    top = Math.min(Math.max(VIEWPORT_MARGIN_PX, anchorRect.top), Math.max(VIEWPORT_MARGIN_PX, vh - 196));
  }

  return createPortal(
    <AnimatePresence>
      {anchorRect && (
        <m.div
          role="tooltip"
          data-testid="booking-hover-preview"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 2 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 2 }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
          style={{ left: `${left}px`, top: `${top}px`, width: `${CARD_WIDTH_PX}px` }}
          className="material-thin pointer-events-none fixed z-50 rounded-xl border border-[var(--border-strong)] p-3 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-[13px] text-foreground leading-snug">
                {customerName}
              </p>
              {phone && (
                <p className="tnum mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{phone}</p>
              )}
            </div>
            <div className="shrink-0">{statusBadge}</div>
          </div>

          <p className="mt-1.5 truncate text-xs text-foreground/90">{serviceTitle}</p>

          <div className="tnum mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-[11px] text-muted-foreground">
            <span>{timeRange}</span>
            <span aria-hidden="true">·</span>
            <span>{durationLabel}</span>
            {calledLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{calledLabel}</span>
              </>
            )}
          </div>

          {(creditLabel || noShowHistoryLabel) && (
            <div className="mt-2 flex flex-wrap items-center gap-2 border-[var(--hairline)] border-t pt-1.5 text-[11px] font-medium text-amber-500 dark:text-amber-400">
              {creditLabel && <span>{creditLabel}</span>}
              {creditLabel && noShowHistoryLabel && (
                <span aria-hidden="true" className="text-muted-foreground/50">
                  ·
                </span>
              )}
              {noShowHistoryLabel && <span>{noShowHistoryLabel}</span>}
            </div>
          )}

          {note && (
            <p className="mt-2 line-clamp-2 border-[var(--hairline)] border-t pt-1.5 text-[11px] text-muted-foreground leading-relaxed">
              {note}
            </p>
          )}
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
