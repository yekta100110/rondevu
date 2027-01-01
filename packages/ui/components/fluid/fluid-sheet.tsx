"use client";

import { XIcon } from "@coss/ui/icons";
import classNames from "@rondevu/ui/classNames";
import { animate, m, useMotionValue, useTransform } from "framer-motion";
import * as React from "react";
import { createPortal } from "react-dom";
import {
  capturePointerSafely,
  computeGrabOffset,
  DRAG_HYSTERESIS_PX,
  DRAWER_EASE,
  nearestSnapPoint,
  projectMomentum,
  REDUCED_TRANSITION,
  releasePointerSafely,
  rubberband,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
  useVelocityTracker,
} from "../../lib/fluid-motion";
import { useStage } from "./stage-context";

export type FluidSheetSide = "bottom" | "right" | "left" | "responsive";

export interface FluidSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  side?: FluidSheetSide;
  /** Modal sheets dim and push back the background stage; parallel sheets omit scrim (§12.3). */
  modal?: boolean;
  /** Optional intermediate snap offsets in pixels along the travel axis (0 = fully open). */
  snapPoints?: readonly number[];
  title?: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  closeLabel?: string;
  showCloseButton?: boolean;
  showHandle?: boolean;
  className?: string;
}

function useResolvedSide(side: FluidSheetSide): "bottom" | "right" | "left" {
  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  if (side === "responsive") return isMobile ? "bottom" : "right";
  return side;
}

/**
 * Apple-style 1:1 directly manipulable, interruptible spring sheet / drawer (§2–§9, §12, §14).
 *
 * - Tracks pointer 1:1 with setPointerCapture, respecting grab offset (never jumps to center).
 * - Interruptible mid-flight: grabbing while closing stops the running spring and resumes
 *   from the live presentation offset.
 * - Release projects momentum via projectMomentum(v, 0.998) and hands off exact release
 *   velocity to SPRINGS.momentum / SPRINGS.sheet.
 * - Rubber-bands progressively when pulled past the open rest position (constant = 0.55).
 * - Enters and exits symmetrically along the exact same axis.
 * - Drives background stage push-back + scrim opacity 1:1 during drag when modal=true;
 *   renders as a non-blocking parallel translucent panel without scrim when modal=false.
 */
export function FluidSheet({
  open,
  onOpenChange,
  side = "responsive",
  modal = true,
  snapPoints,
  title,
  description,
  children,
  footer,
  closeLabel = "Kapat",
  showCloseButton = true,
  showHandle = true,
  className,
}: FluidSheetProps) {
  const resolvedSide = useResolvedSide(side);
  const isBottom = resolvedSide === "bottom";
  const isLeft = resolvedSide === "left";
  const isHorizontalDrawer = resolvedSide === "left" || resolvedSide === "right";
  const { reducedMotion } = useAccessibilityPrefs();
  const stage = useStage();
  const tracker = useVelocityTracker(100);

  const [mounted, setMounted] = React.useState(false);
  const [rendered, setRendered] = React.useState(open);
  const [dragging, setDragging] = React.useState(false);

  const panelRef = React.useRef<HTMLDivElement>(null);
  const scrollRef = React.useRef<HTMLDivElement>(null);
  const animRef = React.useRef<ReturnType<typeof animate> | null>(null);
  const animGenRef = React.useRef(0);
  const openRef = React.useRef(open);
  openRef.current = open;
  const dragRef = React.useRef<{
    pointerId: number;
    startClient: number;
    startOffset: number;
    grabCoord: number;
    committed: boolean;
    dimension: number;
  } | null>(null);

  // Normalized travel coordinate: 0 = fully open, +dimension = dismissed.
  // Horizontal drawers clamp at 0 so the left edge never detaches or overshoots past the screen border.
  const offset = useMotionValue(isHorizontalDrawer ? 320 : 560);
  const signedX = useTransform(offset, (v) => {
    const clamped = Math.max(0, v);
    return isLeft ? -clamped : clamped;
  });
  const opacity = useMotionValue(0);
  const dimensionRef = React.useRef(isHorizontalDrawer ? 320 : 480);

  const scrimOpacity = useTransform(offset, (val) => {
    if (reducedMotion) return open ? 1 : 0;
    const dim = Math.max(240, dimensionRef.current);
    return Math.max(0, Math.min(1, 1 - val / dim));
  });

  React.useEffect(() => {
    setMounted(true);
  }, []);

  React.useEffect(() => {
    if (!modal || !stage || isHorizontalDrawer) return;
    const unsub = scrimOpacity.on("change", (v) => {
      if (rendered) stage.setDepth(v);
    });
    return () => {
      unsub();
      stage.setDepth(0);
    };
  }, [modal, stage, scrimOpacity, rendered, isHorizontalDrawer]);

  const isVisible = open || rendered;

  React.useEffect(() => {
    if (open && !rendered) {
      setRendered(true);
    }
  }, [open, rendered]);

  React.useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;
    const gen = ++animGenRef.current;
    const el = panelRef.current;
    const dim = el
      ? isBottom
        ? Math.max(el.getBoundingClientRect().height, 340)
        : Math.max(el.getBoundingClientRect().width, 280)
      : isHorizontalDrawer
        ? 320
        : 480;
    dimensionRef.current = dim;

    animRef.current?.stop();

    const finishClose = () => {
      if (cancelled || animGenRef.current !== gen || openRef.current) return;
      setRendered(false);
      stage?.setDepth(0);
    };

    if (reducedMotion) {
      offset.set(0);
      const ctrl = animate(opacity, open ? 1 : 0, {
        ...REDUCED_TRANSITION,
        onComplete: () => {
          if (!open) {
            finishClose();
          }
        },
      });
      animRef.current = ctrl;
      return () => {
        cancelled = true;
        ctrl.stop();
      };
    }

    if (open) {
      if (isHorizontalDrawer) {
        offset.set(dim);
        opacity.set(1);
        animRef.current = animate(offset, 0, {
          duration: 0.24,
          ease: DRAWER_EASE,
        });
      } else {
        if (offset.get() > dim * 0.98) {
          offset.set(dim);
        }
        opacity.set(1);
        animRef.current = animate(offset, 0, SPRINGS.sheet);
      }
      triggerHaptic("light");
    } else if (isHorizontalDrawer) {
      animRef.current = animate(offset, dim, {
        duration: 0.2,
        ease: DRAWER_EASE,
        onComplete: finishClose,
      });
    } else {
      animRef.current = animate(offset, dim + 24, {
        ...SPRINGS.default,
        onComplete: finishClose,
      });
    }

    return () => {
      cancelled = true;
      animRef.current?.stop();
    };
  }, [open, isVisible, isBottom, isHorizontalDrawer, reducedMotion, offset, opacity, stage]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  React.useEffect(() => {
    if (!open || !modal) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open, modal]);

  const toAxisDelta = (currentClient: number, startClient: number) =>
    isLeft ? startClient - currentClient : currentClient - startClient;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.button > 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, button, a, [role='slider'], [data-sheet-no-drag]")) {
      return;
    }
    const isHandle = Boolean(target?.closest("[data-sheet-handle]"));
    if (isBottom && !isHandle && scrollRef.current && scrollRef.current.scrollTop > 2) {
      return;
    }

    const el = panelRef.current;
    if (!el) return;
    animRef.current?.stop();

    const dim = isBottom
      ? Math.max(el.getBoundingClientRect().height, 320)
      : Math.max(el.getBoundingClientRect().width, 320);
    dimensionRef.current = dim;

    const grab = computeGrabOffset(e.clientX, e.clientY, el);
    const currentOffset = offset.get();
    tracker.reset();
    tracker.add(e.clientX, e.clientY);

    dragRef.current = {
      pointerId: e.pointerId,
      startClient: isBottom ? e.clientY : e.clientX,
      startOffset: currentOffset,
      grabCoord: isBottom ? grab.y : grab.x,
      committed: isHandle,
      dimension: dim,
    };

    if (isHandle) {
      capturePointerSafely(el, e.pointerId);
      setDragging(true);
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const currentClient = isBottom ? e.clientY : e.clientX;
    const rawDelta = toAxisDelta(currentClient, d.startClient);

    if (!d.committed) {
      if (Math.abs(rawDelta) < DRAG_HYSTERESIS_PX) return;
      if (rawDelta < 0) {
        dragRef.current = null;
        return;
      }
      d.committed = true;
      d.startClient = currentClient;
      capturePointerSafely(panelRef.current, e.pointerId);
      setDragging(true);
    }

    tracker.add(e.clientX, e.clientY);
    const nextRaw = d.startOffset + toAxisDelta(currentClient, d.startClient);
    const nextVal = nextRaw < 0 ? rubberband(nextRaw, d.dimension, 0.55) : nextRaw;
    offset.set(nextVal);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    releasePointerSafely(panelRef.current, e.pointerId);
    if (!d.committed) return;

    const { vx, vy } = tracker.getVelocity();
    const rawAxisVel = isBottom ? vy : vx;
    const releaseVelocity = isLeft ? -rawAxisVel : rawAxisVel;
    const current = offset.get();
    const projected = current + projectMomentum(releaseVelocity, 0.998);
    const candidateSnaps =
      snapPoints && snapPoints.length > 0 ? [...snapPoints, d.dimension] : [0, d.dimension];
    const snap = nearestSnapPoint(projected, candidateSnaps);

    if (snap >= d.dimension * 0.5 && releaseVelocity > -120) {
      triggerHaptic("light");
      const gen = ++animGenRef.current;
      const finishDragClose = () => {
        if (animGenRef.current !== gen) return;
        setRendered(false);
        stage?.setDepth(0);
        onOpenChange(false);
      };
      animRef.current = animate(
        offset,
        isHorizontalDrawer ? d.dimension : d.dimension + 24,
        isHorizontalDrawer
          ? {
              ...SPRINGS.drawer,
              velocity: releaseVelocity,
              onComplete: finishDragClose,
            }
          : {
              ...SPRINGS.momentum,
              velocity: releaseVelocity,
              onComplete: finishDragClose,
            }
      );
    } else {
      animRef.current = animate(offset, Math.max(0, snap), {
        ...(isHorizontalDrawer ? SPRINGS.drawer : SPRINGS.sheet),
        velocity: isHorizontalDrawer ? Math.max(0, releaseVelocity) : releaseVelocity,
      });
      if (!open) onOpenChange(true);
    }
  };

  if (!mounted || !isVisible) return null;

  const titleLabel = typeof title === "string" ? title : undefined;

  return createPortal(
    <div
      data-testid="fluid-sheet-root"
      data-modal={modal ? "true" : "false"}
      data-side={resolvedSide}
      className={classNames(
        "fixed inset-0 z-50 flex",
        isBottom
          ? "items-end justify-center"
          : isLeft
            ? "items-stretch justify-start"
            : "items-stretch justify-end",
        (!modal || !open) && "pointer-events-none"
      )}
      role="dialog"
      aria-modal={modal}
      aria-label={titleLabel}>
      {modal && (
        <m.div
          aria-hidden="true"
          data-testid="fluid-sheet-scrim"
          style={{ opacity: scrimOpacity, willChange: dragging ? "opacity" : undefined }}
          onClick={() => onOpenChange(false)}
          className={classNames("fixed inset-0 bg-[var(--scrim)]", !open && "pointer-events-none")}
        />
      )}

      <m.div
        ref={panelRef}
        data-testid="fluid-sheet-panel"
        style={
          reducedMotion
            ? { opacity }
            : isBottom
              ? { y: offset, willChange: dragging ? "transform" : undefined, contain: "layout style" }
              : { x: signedX, willChange: dragging ? "transform" : undefined, contain: "layout style" }
        }
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className={classNames(
          "material-thick relative z-10 flex flex-col border-default",
          open ? "pointer-events-auto" : "pointer-events-none",
          isBottom
            ? "max-h-[90svh] w-full max-w-xl rounded-t-[1.75rem] border-x border-t"
            : isLeft
              ? "h-full w-[min(84vw,320px)] rounded-r-2xl border-r"
              : "h-full w-full max-w-[27.5rem] rounded-l-[1.5rem] border-l",
          dragging && "select-none",
          className
        )}>
        {showHandle && (
          <div
            data-sheet-handle=""
            data-testid="fluid-sheet-handle"
            className={classNames(
              "flex shrink-0 cursor-grab items-center justify-center active:cursor-grabbing",
              isBottom
                ? "pb-1.5 pt-3"
                : isLeft
                  ? "absolute right-1.5 top-1/2 z-20 -translate-y-1/2 px-1 py-8"
                  : "absolute left-1.5 top-1/2 z-20 -translate-y-1/2 px-1 py-8"
            )}>
            <span
              aria-hidden="true"
              className={classNames(
                "rounded-full bg-foreground/20 transition-colors hover:bg-foreground/35",
                isBottom ? "h-1.5 w-11" : "h-11 w-1.5"
              )}
            />
          </div>
        )}

        {(title || description || showCloseButton) && (
          <div
            data-sheet-handle=""
            className={classNames(
              "flex shrink-0 items-start justify-between gap-4 px-5 pb-4 sm:px-6",
              isBottom ? "pt-2" : "pt-5"
            )}>
            <div className="grid min-w-0 gap-1">
              {title && <h2 className="type-title-3 text-emphasis">{title}</h2>}
              {description && <p className="type-footnote text-subtle">{description}</p>}
            </div>
            {showCloseButton && (
              <button
                type="button"
                data-sheet-no-drag=""
                aria-label={closeLabel}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenChange(false);
                }}
                className="tactile text-emphasis -mr-1.5 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-foreground/[0.06] hover:bg-foreground/[0.11] focus-visible:ring-2 focus-visible:ring-ring">
                <XIcon className="size-4" />
              </button>
            )}
          </div>
        )}

        <div
          ref={scrollRef}
          className={classNames(
            "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6",
            isBottom && !footer ? "pb-[max(1.25rem,env(safe-area-inset-bottom))]" : "pb-5"
          )}>
          {children}
        </div>

        {footer && (
          <div
            className={classNames(
              "border-default shrink-0 border-t px-5 py-4 sm:px-6",
              isBottom && "pb-[max(1rem,env(safe-area-inset-bottom))]"
            )}>
            {footer}
          </div>
        )}
      </m.div>
    </div>,
    document.body
  );
}

/** Convenience drawer component sharing the FluidSheet physics engine. */
export function FluidDrawer(props: FluidSheetProps) {
  return <FluidSheet side="right" {...props} />;
}
