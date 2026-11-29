"use client";

import classNames from "@rondevu/ui/classNames";
import * as React from "react";

export interface ScrollEdgeProps {
  /** Optional controlled scroll state; when omitted, tracks window.scrollY > threshold automatically. */
  scrolled?: boolean;
  /** Scroll threshold in pixels when tracking window scroll automatically. */
  threshold?: number;
  as?: "div" | "header" | "nav";
  className?: string;
  children: React.ReactNode;
}

/**
 * Scroll edge effect for sticky/fixed floating bars (§12.2).
 * Replaces hard 1px dividers with a soft translucent blur + fade edge
 * that only appears when content actually scrolls beneath the chrome.
 */
export function ScrollEdge({
  scrolled: scrolledProp,
  threshold = 8,
  as = "div",
  className,
  children,
}: ScrollEdgeProps) {
  const [windowScrolled, setWindowScrolled] = React.useState(false);
  const isControlled = scrolledProp !== undefined;

  React.useEffect(() => {
    if (isControlled || typeof window === "undefined") return;
    const sync = () => setWindowScrolled(window.scrollY > threshold);
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => window.removeEventListener("scroll", sync);
  }, [isControlled, threshold]);

  const scrolled = isControlled ? scrolledProp : windowScrolled;
  const Tag = as;

  return (
    <Tag
      data-scrolled={scrolled ? "true" : "false"}
      data-testid="scroll-edge-bar"
      className={classNames(
        "scroll-edge-bar relative",
        scrolled ? "material-regular" : "bg-transparent shadow-none",
        className
      )}>
      {children}
      <span
        aria-hidden="true"
        className={classNames(
          "pointer-events-none absolute inset-x-0 -bottom-5 h-5 bg-gradient-to-b from-[var(--background)]/70 to-transparent transition-opacity duration-200",
          scrolled ? "opacity-100" : "opacity-0"
        )}
      />
    </Tag>
  );
}

/** Alias matching prototype naming in rondevu-design. */
export const ScrollEdgeBar = ScrollEdge;

/**
 * Scrollable container with soft top/bottom scroll-edge feathering masks (§12.2).
 * Only fades the edge that actually has overflowing content behind it.
 */
export function ScrollEdgeContainer({
  className,
  containerClassName,
  children,
}: {
  className?: string;
  containerClassName?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [edges, setEdges] = React.useState({ top: false, bottom: false });

  const update = React.useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const top = el.scrollTop > 4;
    const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
    setEdges((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
  }, []);

  React.useEffect(() => {
    update();
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update]);

  const maskClass =
    edges.top && edges.bottom
      ? "scroll-edge-mask-y"
      : edges.top
        ? "scroll-edge-mask-top"
        : edges.bottom
          ? "scroll-edge-mask-bottom"
          : undefined;

  return (
    <div className={classNames("relative min-h-0", containerClassName)}>
      <div
        ref={ref}
        onScroll={update}
        data-edge-top={edges.top ? "true" : "false"}
        data-edge-bottom={edges.bottom ? "true" : "false"}
        className={classNames("overflow-auto", maskClass, className)}>
        {children}
      </div>
    </div>
  );
}
