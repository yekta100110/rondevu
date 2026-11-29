"use client";

import * as React from "react";

/**
 * Dependency-free Apple Design Fluid Physics & Tactile Gesture Helpers for @coss/ui.
 * Keeps @coss/ui independent of framer-motion so yarn.lock requires zero changes.
 */

export const DRAG_HYSTERESIS_PX = 10;

export function appleSpring(dampingRatio: number, response: number) {
  const safeResponse = Math.max(0.08, response);
  const safeDampingRatio = Math.max(0.1, dampingRatio);
  const omega = (2 * Math.PI) / safeResponse;
  return {
    type: "spring" as const,
    stiffness: omega * omega,
    damping: 2 * safeDampingRatio * omega,
    mass: 1,
  };
}

export const SPRINGS = {
  default: appleSpring(1.0, 0.36),
  snappy: appleSpring(1.0, 0.24),
  reposition: appleSpring(1.0, 0.4),
  sheet: appleSpring(0.8, 0.3),
  drawer: appleSpring(0.8, 0.3),
  momentum: appleSpring(0.8, 0.36),
  rotation: appleSpring(0.8, 0.4),
} as const;

export function projectMomentum(velocity: number, decelerationRate = 0.998): number {
  if (!Number.isFinite(velocity) || velocity === 0) return 0;
  const d = Math.min(0.9999, Math.max(0.0001, decelerationRate));
  return ((velocity / 1000) * d) / (1 - d);
}

export const project = projectMomentum;

export function nearestSnapPoint(projectedValue: number, snapPoints: readonly number[]): number {
  if (snapPoints.length === 0) return projectedValue;
  return snapPoints.reduce((closest, point) =>
    Math.abs(point - projectedValue) < Math.abs(closest - projectedValue) ? point : closest
  );
}

export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0 || overshoot === 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export function relativeVelocity(gestureVelocity: number, current: number, target: number): number {
  const remaining = target - current;
  if (Math.abs(remaining) < 0.001) return 0;
  return gestureVelocity / remaining;
}

type Sample = { x: number; y: number; t: number };

function nowMs(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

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

export function useVelocityTracker(windowMs = 100): VelocityTracker {
  const ref = React.useRef<VelocityTracker | null>(null);
  if (!ref.current) {
    ref.current = new VelocityTracker(windowMs);
  }
  return ref.current;
}

export function capturePointerSafely(element: HTMLElement | null, pointerId: number): void {
  if (!element || typeof element.setPointerCapture !== "function") return;
  try {
    element.setPointerCapture(pointerId);
  } catch {
    // Synthetic test events may lack active pointer registration.
  }
}

export function releasePointerSafely(element: HTMLElement | null, pointerId: number): void {
  if (!element || typeof element.releasePointerCapture !== "function") return;
  try {
    if (typeof element.hasPointerCapture !== "function" || element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  } catch {
    // Ignore already released pointers.
  }
}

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

export function useTactilePress<T extends HTMLElement = HTMLElement>({
  disabled = false,
  haptic = false,
  hysteresisPx = DRAG_HYSTERESIS_PX,
}: {
  disabled?: boolean;
  haptic?: HapticKind | false;
  hysteresisPx?: number;
} = {}) {
  const [pressed, setPressed] = React.useState(false);
  const rectRef = React.useRef<DOMRect | null>(null);
  const activePointerIdRef = React.useRef<number | null>(null);

  const onPointerDown = React.useCallback(
    (e: React.PointerEvent<T>) => {
      if (disabled || (typeof e.button === "number" && e.button > 0)) return;
      rectRef.current = e.currentTarget.getBoundingClientRect();
      activePointerIdRef.current = e.pointerId ?? 0;
      setPressed(true);
    },
    [disabled]
  );

  const onPointerMove = React.useCallback(
    (e: React.PointerEvent<T>) => {
      const pid = e.pointerId ?? 0;
      if (
        activePointerIdRef.current === pid &&
        rectRef.current &&
        typeof e.clientX === "number" &&
        typeof e.clientY === "number"
      ) {
        setPressed(isWithinHysteresis(e.clientX, e.clientY, rectRef.current, hysteresisPx));
      }
    },
    [hysteresisPx]
  );

  const clear = React.useCallback((pointerId: number | undefined) => {
    const pid = pointerId ?? 0;
    if (activePointerIdRef.current === pid) {
      activePointerIdRef.current = null;
      rectRef.current = null;
      setPressed(false);
    }
  }, []);

  const onPointerUp = React.useCallback(
    (e: React.PointerEvent<T>) => {
      const pid = e.pointerId ?? 0;
      const wasPressed = pressed && activePointerIdRef.current === pid;
      clear(pid);
      if (wasPressed && haptic && !disabled) {
        triggerHaptic(haptic);
      }
    },
    [clear, disabled, haptic, pressed]
  );

  const onPointerCancel = React.useCallback(
    (e: React.PointerEvent<T>) => {
      clear(e.pointerId ?? 0);
    },
    [clear]
  );

  return {
    pressed,
    tactileProps: {
      "data-pressed": pressed ? ("true" as const) : undefined,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
  };
}
