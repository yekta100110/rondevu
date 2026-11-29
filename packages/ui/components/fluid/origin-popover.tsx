"use client";

import classNames from "@rondevu/ui/classNames";
import { AnimatePresence, motion } from "framer-motion";
import * as React from "react";
import { createPortal } from "react-dom";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "../../lib/fluid-motion";

export type OriginPopoverAlign = "start" | "center" | "end";

export type OriginCoordinates = {
  top: number;
  left: number;
  originX: string;
  originY: string;
};

/**
 * Computes fixed viewport coordinates and trigger-anchored transform-origin (§7).
 */
export function computeOriginTransform(params: {
  triggerRect: Pick<DOMRect, "top" | "bottom" | "left" | "right" | "width" | "height">;
  popupWidth: number;
  popupHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  align?: OriginPopoverAlign;
  sideOffset?: number;
}): OriginCoordinates {
  const {
    triggerRect: rect,
    popupWidth: estWidth,
    popupHeight: estHeight,
    viewportWidth: vw,
    viewportHeight: vh,
    align = "end",
    sideOffset = 8,
  } = params;

  let left =
    align === "start"
      ? rect.left
      : align === "center"
        ? rect.left + rect.width / 2 - estWidth / 2
        : rect.right - estWidth;
  left = Math.max(12, Math.min(Math.max(12, vw - estWidth - 12), left));

  const openAbove = rect.bottom + sideOffset + estHeight > vh - 12 && rect.top > estHeight;
  const top = openAbove ? rect.top - sideOffset - estHeight : rect.bottom + sideOffset;

  const triggerCenterX = rect.left + rect.width / 2;
  const ox = Math.max(12, Math.min(Math.max(12, estWidth - 12), triggerCenterX - left));
  const oy = openAbove ? "100%" : "0%";

  return {
    top,
    left,
    originX: `${Math.round(ox)}px`,
    originY: oy,
  };
}

export interface OriginPopoverProps {
  trigger: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  align?: OriginPopoverAlign;
  sideOffset?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  role?: "menu" | "dialog";
  className?: string;
}

/**
 * Origin-anchored translucent popover / menu (§7, §12).
 * - Calculates transform-origin directly from the trigger button's coordinates.
 * - Materializes (blur + scale + opacity together) on open and retracts symmetrically on close.
 */
export function OriginPopover({
  trigger,
  children,
  align = "end",
  sideOffset = 8,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  role = "menu",
  className,
}: OriginPopoverProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : uncontrolledOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setUncontrolledOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const [coords, setCoords] = React.useState<OriginCoordinates | null>(null);
  const triggerRef = React.useRef<HTMLElement | null>(null);
  const popRef = React.useRef<HTMLDivElement>(null);
  const { reducedMotion } = useAccessibilityPrefs();

  const computePosition = React.useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return;
    const triggerRect = el.getBoundingClientRect();
    const popupWidth = popRef.current?.offsetWidth || 220;
    const popupHeight = popRef.current?.offsetHeight || 180;

    setCoords(
      computeOriginTransform({
        triggerRect,
        popupWidth,
        popupHeight,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        align,
        sideOffset,
      })
    );
  }, [align, sideOffset]);

  const toggle = () => {
    const next = !open;
    if (next) {
      computePosition();
      triggerHaptic("selection");
    }
    setOpen(next);
  };

  React.useLayoutEffect(() => {
    if (!open) return;
    computePosition();
  }, [open, computePosition]);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onScroll = () => computePosition();
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open, computePosition, setOpen]);

  const setTriggerNode = React.useCallback((node: HTMLElement | null) => {
    triggerRef.current = node;
  }, []);

  const clonedProps: React.HTMLAttributes<HTMLElement> & { ref: React.Ref<HTMLElement> } = {
    ref: setTriggerNode,
    "aria-expanded": open,
    "aria-haspopup": role,
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      trigger.props.onClick?.(e);
      if (!e.defaultPrevented) {
        toggle();
      }
    },
  };

  const triggerEl = React.cloneElement(trigger, clonedProps);
  const close = () => setOpen(false);

  return (
    <>
      {triggerEl}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={popRef}
                role={role}
                data-testid="origin-popover-content"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, filter: "blur(8px)" }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, filter: "blur(0px)" }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, filter: "blur(6px)" }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                  transformOrigin: `${coords.originX} ${coords.originY}`,
                }}
                className={classNames(
                  "material-thin border-default text-popover-foreground z-50 min-w-[12.5rem] rounded-2xl border p-1.5",
                  className
                )}>
                {typeof children === "function" ? children(close) : children}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

export function OriginMenuItem({
  children,
  onSelect,
  destructive = false,
  disabled = false,
  className,
}: {
  children: React.ReactNode;
  onSelect?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        if (disabled) return;
        triggerHaptic(destructive ? "warning" : "selection");
        onSelect?.();
      }}
      className={classNames(
        "tactile type-footnote flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium transition-colors disabled:pointer-events-none disabled:opacity-45",
        destructive ? "text-error hover:bg-error/70" : "text-emphasis hover:bg-foreground/[0.07]",
        className
      )}>
      {children}
    </button>
  );
}

export function OriginMenuSeparator({ className }: { className?: string }) {
  return <div role="separator" className={classNames("bg-subtle my-1 h-px", className)} />;
}
