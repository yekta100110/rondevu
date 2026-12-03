"use client";

import * as React from "react";

/**
 * Apple Design Fluid Motion & Gesture Core (WWDC 2018 — Designing Fluid Interfaces)
 *
 * Translates Apple's (dampingRatio, response) springs, exponential momentum projection,
 * progressive rubber-banding, rolling velocity tracking, pointer-capture grab-offset
 * preservation, ~10px gesture hysteresis, frame-synced haptics, and OS accessibility
 * signals into strict TypeScript primitives compatible with framer-motion 10.12.8.
 */

export type SpringConfig = {
  type: "spring";
  stiffness: number;
  damping: number;
  mass: number;
};

/**
 * Converts Apple's designer-friendly (dampingRatio, response) parameters to physical spring constants.
 * - dampingRatio = 1.0 -> critically damped (smooth settle, zero overshoot)
 * - dampingRatio < 1.0 -> under-damped (subtle physical bounce, reserved for momentum gestures)
 * - response (seconds) -> natural frequency time scale (not a fixed duration)
 */
export function appleSpring(dampingRatio: number, response: number): SpringConfig {
  const safeResponse = Math.max(0.08, response);
  const safeDampingRatio = Math.max(0.1, dampingRatio);
  const omega = (2 * Math.PI) / safeResponse;
  return {
    type: "spring",
    stiffness: omega * omega,
    damping: 2 * safeDampingRatio * omega,
    mass: 1,
  };
}

/** Official rOndevu Apple spring presets (docs/design-system.md §4.2). */
export const SPRINGS = {
  /** Critically damped default (1.0 / 0.36) for tabs, menus, state transitions — zero overshoot. */
  default: appleSpring(1.0, 0.36),
  /** Snappy critically damped response (1.0 / 0.24) for switches, origin popovers, tooltips. */
  snappy: appleSpring(1.0, 0.24),
  /** Graceful critically damped reposition (1.0 / 0.40) for layout shifts, save bars, PiP. */
  reposition: appleSpring(1.0, 0.4),
  /** Drawer / sheet settle (0.80 / 0.30) per WWDC Fluid Interfaces specification. */
  sheet: appleSpring(0.8, 0.3),
  /** Critically damped drawer snap (1.0 / 0.28) — zero overshoot for horizontal drawers. */
  drawer: appleSpring(1.0, 0.28),
  /** Momentum / flick spring (0.80 / 0.36) — reserve strictly for gestures carrying release velocity. */
  momentum: appleSpring(0.8, 0.36),
  /** Physical angular rotation spring (0.80 / 0.40). */
  rotation: appleSpring(0.8, 0.4),
} as const;

/** Smooth, overshoot-free cubic-bezier easing for horizontal drawer open/close transitions. */
export const DRAWER_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/** Non-vestibular opacity cross-fade transition for prefers-reduced-motion (§14.1). */
export const REDUCED_TRANSITION = {
  duration: 0.16,
  ease: "easeOut" as const,
};

/** Standard Apple UIScrollView deceleration rates (per millisecond). */
export const DECELERATION_RATES = {
  normal: 0.998,
  fast: 0.99,
} as const;

/**
 * Exponential momentum projection from Apple's Designing Fluid Interfaces sample code (§6).
 * Projects resting distance (px) from release velocity (px/s).
 */
export function projectMomentum(velocity: number, decelerationRate = 0.998): number {
  if (!Number.isFinite(velocity) || velocity === 0) return 0;
  const d = Math.min(0.9999, Math.max(0.0001, decelerationRate));
  return ((velocity / 1000) * d) / (1 - d);
}

/** Alias matching prototype signature in rondevu-design. */
export const project = projectMomentum;

/** Picks the snap point closest to a projected landing coordinate. */
export function nearestSnapPoint(projectedValue: number, snapPoints: readonly number[]): number {
  if (snapPoints.length === 0) return projectedValue;
  return snapPoints.reduce((closest, point) =>
    Math.abs(point - projectedValue) < Math.abs(closest - projectedValue) ? point : closest
  );
}

/**
 * Progressive boundary resistance (§9).
 * Preserves overshoot sign while progressively resisting travel past bounds.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0 || overshoot === 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

/** Applies rubber-banding symmetrically when a value exceeds [min, max]. */
export function applyRubberbandBounds(
  value: number,
  min: number,
  max: number,
  dimension: number,
  constant = 0.55
): number {
  if (value < min) {
    return min + rubberband(value - min, dimension, constant);
  }
  if (value > max) {
    return max + rubberband(value - max, dimension, constant);
  }
  return value;
}

/**
 * Computes relative initial velocity for spring APIs that normalize by remaining distance (§5).
 */
export function relativeVelocity(gestureVelocity: number, current: number, target: number): number {
  const remaining = target - current;
  if (Math.abs(remaining) < 0.001) return 0;
  return gestureVelocity / remaining;
}

/** Gesture hysteresis threshold in pixels before committing direction or cancelling tap (§10). */
export const DRAG_HYSTERESIS_PX = 10;

type Sample = { x: number; y: number; t: number };

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

/**
 * Short rolling velocity tracker (~100ms window) for jitter-free release velocity handoff (§2, §5).
 */
export class VelocityTracker {
  private samples: Sample[] = [];
  private readonly windowMs: number;

  constructor(windowMs = 100) {
    this.windowMs = windowMs;
  }

  add(x: number, y: number, t = nowMs()): void {
    this.samples.push({ x, y, t });
    const cutoff = t - this.windowMs;
    while (this.samples.length > 2 && this.samples[0].t < cutoff) {
      this.samples.shift();
    }
  }

  getVelocity(now = nowMs()): { vx: number; vy: number } {
    if (this.samples.length < 2) return { vx: 0, vy: 0 };
    const last = this.samples[this.samples.length - 1];
    // If pointer paused for > 90ms before release, user stopped moving.
    if (now - last.t > 90) return { vx: 0, vy: 0 };
    const first = this.samples[0];
    const dt = (last.t - first.t) / 1000;
    if (dt < 0.004) return { vx: 0, vy: 0 };
    return {
      vx: (last.x - first.x) / dt,
      vy: (last.y - first.y) / dt,
    };
  }

  reset(): void {
    this.samples = [];
  }
}

/** Stable React hook wrapping VelocityTracker for pointer gesture handlers. */
export function useVelocityTracker(windowMs = 100): VelocityTracker {
  const trackerRef = React.useRef<VelocityTracker | null>(null);
  if (!trackerRef.current) {
    trackerRef.current = new VelocityTracker(windowMs);
  }
  return trackerRef.current;
}

export type GrabOffset = {
  x: number;
  y: number;
};

/** Computes pointer grab offset relative to element top-left so dragged items never snap to center (§2). */
export function computeGrabOffset(clientX: number, clientY: number, element: HTMLElement): GrabOffset {
  const rect = element.getBoundingClientRect();
  return {
    x: clientX - rect.left,
    y: clientY - rect.top,
  };
}

/** Captures pointer safely across real browsers and test environments. */
export function capturePointerSafely(element: HTMLElement | null, pointerId: number): void {
  if (!element || typeof element.setPointerCapture !== "function") return;
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // Synthetic events in unit tests may not register active pointer IDs.
  }
}

/** Releases pointer capture safely if currently held. */
export function releasePointerSafely(element: HTMLElement | null, pointerId: number): void {
  if (!element || typeof element.releasePointerCapture !== "function") return;
  try {
    if (typeof element.hasPointerCapture !== "function" || element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore already-released pointers.
  }
}

/** Captures pointer and returns grab offset + release cleanup in one step (§2). */
export function capturePointerWithGrabOffset(
  event: { clientX: number; clientY: number; pointerId: number },
  element: HTMLElement
): { grabOffset: GrabOffset; release: () => void } {
  const grabOffset = computeGrabOffset(event.clientX, event.clientY, element);
  capturePointerSafely(element, event.pointerId);
  return {
    grabOffset,
    release: () => releasePointerSafely(element, event.pointerId),
  };
}

/** Checks whether a pointer remains inside an element's hit rect expanded by hysteresis padding (§10). */
export function isWithinHysteresis(
  clientX: number,
  clientY: number,
  rect: Pick<DOMRect, "left" | "right" | "top" | "bottom">,
  padding = DRAG_HYSTERESIS_PX
): boolean {
  return (
    clientX >= rect.left - padding &&
    clientX <= rect.right + padding &&
    clientY >= rect.top - padding &&
    clientY <= rect.bottom + padding
  );
}

export type HapticKind = "selection" | "light" | "medium" | "success" | "warning" | "error";

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  selection: 6,
  light: 9,
  medium: 14,
  success: [10, 28, 14],
  warning: [14, 24, 14],
  error: [20, 32, 20],
};

/**
 * Frame-synced optional multimodal haptic cue (§13).
 * Safe no-op on SSR, unsupported browsers, and when prefers-reduced-motion is active.
 */
export function triggerHaptic(kind: HapticKind = "light"): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (typeof navigator.vibrate !== "function") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return false;
  try {
    return navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    return false;
  }
}

export type TactilePressOptions<T extends HTMLElement = HTMLElement> = {
  disabled?: boolean;
  haptic?: HapticKind | false;
  hysteresisPx?: number;
  onPointerDown?: React.PointerEventHandler<T>;
  onPointerMove?: React.PointerEventHandler<T>;
  onPointerUp?: React.PointerEventHandler<T>;
  onPointerCancel?: React.PointerEventHandler<T>;
};

/**
 * Instant pointer-down response with ~10px drag-away cancel and re-entry (§1, §10).
 */
export function useTactilePress<T extends HTMLElement = HTMLElement>({
  disabled = false,
  haptic = false,
  hysteresisPx = DRAG_HYSTERESIS_PX,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
}: TactilePressOptions<T> = {}) {
  const [pressed, setPressed] = React.useState(false);
  const rectRef = React.useRef<DOMRect | null>(null);
  const activePointerIdRef = React.useRef<number | null>(null);

  const handlePointerDown = React.useCallback(
    (e: React.PointerEvent<T>) => {
      if (disabled || (typeof e.button === "number" && e.button > 0)) {
        onPointerDown?.(e);
        return;
      }
      rectRef.current = e.currentTarget.getBoundingClientRect();
      activePointerIdRef.current = e.pointerId ?? 0;
      setPressed(true);
      onPointerDown?.(e);
    },
    [disabled, onPointerDown]
  );

  const handlePointerMove = React.useCallback(
    (e: React.PointerEvent<T>) => {
      const pid = e.pointerId ?? 0;
      if (
        activePointerIdRef.current === pid &&
        rectRef.current &&
        typeof e.clientX === "number" &&
        typeof e.clientY === "number"
      ) {
        const inside = isWithinHysteresis(e.clientX, e.clientY, rectRef.current, hysteresisPx);
        setPressed(inside);
      }
      onPointerMove?.(e);
    },
    [hysteresisPx, onPointerMove]
  );

  const clearPress = React.useCallback((pointerId: number | undefined) => {
    const pid = pointerId ?? 0;
    if (activePointerIdRef.current === pid) {
      activePointerIdRef.current = null;
      rectRef.current = null;
      setPressed(false);
    }
  }, []);

  const handlePointerUp = React.useCallback(
    (e: React.PointerEvent<T>) => {
      const pid = e.pointerId ?? 0;
      const wasPressed = pressed && activePointerIdRef.current === pid;
      clearPress(pid);
      if (wasPressed && haptic && !disabled) {
        triggerHaptic(haptic);
      }
      onPointerUp?.(e);
    },
    [clearPress, disabled, haptic, onPointerUp, pressed]
  );

  const handlePointerCancel = React.useCallback(
    (e: React.PointerEvent<T>) => {
      clearPress(e.pointerId ?? 0);
      onPointerCancel?.(e);
    },
    [clearPress, onPointerCancel]
  );

  return {
    pressed,
    tactileProps: {
      "data-pressed": pressed ? ("true" as const) : undefined,
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: handlePointerUp,
      onPointerCancel: handlePointerCancel,
    },
  };
}

export type PointerDragAxis = "x" | "y" | "both";

export type UsePointerDragOptions = {
  axis?: PointerDragAxis;
  disabled?: boolean;
  hysteresisPx?: number;
  getInitialOffset?: () => { x: number; y: number };
  onDragStart?: (info: { grabOffset: GrabOffset; startOffset: { x: number; y: number } }) => void;
  onDragMove?: (info: {
    offset: { x: number; y: number };
    delta: { x: number; y: number };
    grabOffset: GrabOffset;
  }) => void;
  onDragEnd?: (info: {
    offset: { x: number; y: number };
    velocity: { vx: number; vy: number };
    committed: boolean;
  }) => void;
};

/**
 * Reusable 1:1 pointer-capture drag hook preserving grab offset and rolling velocity (§2, §5, §10).
 */
export function usePointerDrag<T extends HTMLElement = HTMLDivElement>({
  axis = "y",
  disabled = false,
  hysteresisPx = DRAG_HYSTERESIS_PX,
  getInitialOffset = () => ({ x: 0, y: 0 }),
  onDragStart,
  onDragMove,
  onDragEnd,
}: UsePointerDragOptions) {
  const tracker = useVelocityTracker(100);
  const [dragging, setDragging] = React.useState(false);
  const stateRef = React.useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startOffset: { x: number; y: number };
    lastOffset: { x: number; y: number };
    grabOffset: GrabOffset;
    committed: boolean;
  } | null>(null);

  const onPointerDown = React.useCallback(
    (e: React.PointerEvent<T>) => {
      if (disabled || e.button > 0) return;
      const startOffset = getInitialOffset();
      const grabOffset = computeGrabOffset(e.clientX, e.clientY, e.currentTarget);
      tracker.reset();
      tracker.add(e.clientX, e.clientY);
      stateRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startOffset,
        lastOffset: startOffset,
        grabOffset,
        committed: hysteresisPx <= 0,
      };
      if (hysteresisPx <= 0) {
        capturePointerSafely(e.currentTarget, e.pointerId);
        setDragging(true);
        onDragStart?.({ grabOffset, startOffset });
      }
    },
    [disabled, getInitialOffset, hysteresisPx, onDragStart, tracker]
  );

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<T>) => {
      const s = stateRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      const rawDx = e.clientX - s.startClientX;
      const rawDy = e.clientY - s.startClientY;

      if (!s.committed) {
        const primaryDist =
          axis === "x" ? Math.abs(rawDx) : axis === "y" ? Math.abs(rawDy) : Math.hypot(rawDx, rawDy);
        if (primaryDist < hysteresisPx) return;
        s.committed = true;
        s.startClientX = e.clientX;
        s.startClientY = e.clientY;
        capturePointerSafely(e.currentTarget, e.pointerId);
        setDragging(true);
        onDragStart?.({ grabOffset: s.grabOffset, startOffset: s.startOffset });
      }

      tracker.add(e.clientX, e.clientY);
      const dx = axis === "y" ? 0 : e.clientX - s.startClientX;
      const dy = axis === "x" ? 0 : e.clientY - s.startClientY;
      const nextOffset = {
        x: s.startOffset.x + dx,
        y: s.startOffset.y + dy,
      };
      s.lastOffset = nextOffset;
      onDragMove?.({
        offset: nextOffset,
        delta: { x: dx, y: dy },
        grabOffset: s.grabOffset,
      });
    },
    [axis, hysteresisPx, onDragMove, onDragStart, tracker]
  );

  const finish = React.useCallback(
    (e: React.PointerEvent<T>) => {
      const s = stateRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      stateRef.current = null;
      setDragging(false);
      releasePointerSafely(e.currentTarget, e.pointerId);
      const velocity = s.committed ? tracker.getVelocity() : { vx: 0, vy: 0 };
      onDragEnd?.({
        offset: s.lastOffset,
        velocity,
        committed: s.committed,
      });
    },
    [onDragEnd, tracker]
  );

  return {
    dragging,
    dragHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finish,
      onPointerCancel: finish,
    },
  };
}

export type AccessibilityPrefs = {
  reducedMotion: boolean;
  reducedTransparency: boolean;
  highContrast: boolean;
};

/** Tracks the three independent OS accessibility signals (§14). */
export function useAccessibilityPrefs(): AccessibilityPrefs {
  const [prefs, setPrefs] = React.useState<AccessibilityPrefs>({
    reducedMotion: false,
    reducedTransparency: false,
    highContrast: false,
  });

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mqTrans = window.matchMedia("(prefers-reduced-transparency: reduce)");
    const mqContrast = window.matchMedia("(prefers-contrast: more)");

    const sync = () =>
      setPrefs({
        reducedMotion: mqMotion.matches,
        reducedTransparency: mqTrans.matches,
        highContrast: mqContrast.matches,
      });

    sync();
    mqMotion.addEventListener("change", sync);
    mqTrans.addEventListener("change", sync);
    mqContrast.addEventListener("change", sync);
    return () => {
      mqMotion.removeEventListener("change", sync);
      mqTrans.removeEventListener("change", sync);
      mqContrast.removeEventListener("change", sync);
    };
  }, []);

  return prefs;
}
