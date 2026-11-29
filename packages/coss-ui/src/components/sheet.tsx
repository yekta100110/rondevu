"use client";

import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { Button } from "@coss/ui/components/button";
import { ScrollArea } from "@coss/ui/components/scroll-area";
import {
  capturePointerSafely,
  DRAG_HYSTERESIS_PX,
  nearestSnapPoint,
  projectMomentum,
  releasePointerSafely,
  rubberband,
  triggerHaptic,
  useVelocityTracker,
} from "@coss/ui/lib/fluid";
import { cn } from "@coss/ui/lib/utils";
import { XIcon } from "lucide-react";
import * as React from "react";

const Sheet = SheetPrimitive.Root;

const SheetPortal = SheetPrimitive.Portal;

function SheetTrigger(props: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose(props: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetBackdrop({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      className={cn(
        "fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[3px] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0",
        className
      )}
      data-slot="sheet-backdrop"
      {...props}
    />
  );
}

function SheetViewport({
  className,
  side,
  variant = "default",
  ...props
}: SheetPrimitive.Viewport.Props & {
  side?: "right" | "left" | "top" | "bottom";
  variant?: "default" | "inset";
}) {
  return (
    <SheetPrimitive.Viewport
      className={cn(
        "fixed inset-0 z-50 grid",
        side === "bottom" && "grid grid-rows-[1fr_auto] pt-12",
        side === "top" && "grid grid-rows-[auto_1fr] pb-12",
        side === "left" && "flex justify-start",
        side === "right" && "flex justify-end",
        variant === "inset" && "sm:p-4",
        className
      )}
      data-slot="sheet-viewport"
      {...props}
    />
  );
}

function SheetPopup({
  className,
  children,
  showCloseButton = true,
  showHandle,
  hideBackdrop = false,
  side = "right",
  variant = "default",
  closeProps,
  style,
  ...props
}: SheetPrimitive.Popup.Props & {
  showCloseButton?: boolean;
  showHandle?: boolean;
  hideBackdrop?: boolean;
  side?: "right" | "left" | "top" | "bottom";
  variant?: "default" | "inset";
  closeProps?: SheetPrimitive.Close.Props;
}) {
  const tracker = useVelocityTracker(100);
  const popupRef = React.useRef<HTMLDivElement | null>(null);
  const closeTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const [dragOffset, setDragOffset] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);

  const dragRef = React.useRef<{
    pointerId: number;
    startClient: number;
    startOffset: number;
    committed: boolean;
    dimension: number;
  } | null>(null);

  const isVertical = side === "bottom" || side === "top";
  const isNegativeDismiss = side === "left" || side === "top";
  const displayHandle = showHandle ?? side === "bottom";

  const toDismissDelta = (currentClient: number, startClient: number) =>
    isNegativeDismiss ? startClient - currentClient : currentClient - startClient;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      return;
    }
    const target = e.target as HTMLElement | null;
    const isHandle = Boolean(target?.closest("[data-sheet-handle]"));
    if (!isHandle && target?.closest("input, textarea, select, button, a, [role='slider']")) {
      return;
    }
    const el = popupRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dim = Math.max(280, isVertical ? rect.height : rect.width);

    tracker.reset();
    tracker.add(e.clientX, e.clientY);
    dragRef.current = {
      pointerId: e.pointerId,
      startClient: isVertical ? e.clientY : e.clientX,
      startOffset: dragOffset,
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
    const currentClient = isVertical ? e.clientY : e.clientX;
    const rawDelta = toDismissDelta(currentClient, d.startClient);

    if (!d.committed) {
      if (Math.abs(rawDelta) < DRAG_HYSTERESIS_PX) return;
      if (rawDelta < 0) {
        dragRef.current = null;
        return;
      }
      d.committed = true;
      d.startClient = currentClient;
      capturePointerSafely(popupRef.current, e.pointerId);
      setDragging(true);
    }

    tracker.add(e.clientX, e.clientY);
    const nextRaw = d.startOffset + toDismissDelta(currentClient, d.startClient);
    const nextVal = nextRaw < 0 ? rubberband(nextRaw, d.dimension, 0.55) : nextRaw;
    setDragOffset(nextVal);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    releasePointerSafely(popupRef.current, e.pointerId);
    if (!d.committed) return;

    const { vx, vy } = tracker.getVelocity();
    const rawVel = isVertical ? vy : vx;
    const releaseVelocity = isNegativeDismiss ? -rawVel : rawVel;
    const projected = dragOffset + projectMomentum(releaseVelocity, 0.998);
    const snap = nearestSnapPoint(projected, [0, d.dimension]);

    setDragOffset(0);
    if (snap >= d.dimension * 0.5 && releaseVelocity > -120) {
      triggerHaptic("light");
      closeTriggerRef.current?.click();
    }
  };

  const signedOffset = isNegativeDismiss ? -dragOffset : dragOffset;
  const dragTransform =
    dragOffset !== 0
      ? isVertical
        ? `translate3d(0, ${signedOffset}px, 0)`
        : `translate3d(${signedOffset}px, 0, 0)`
      : undefined;

  return (
    <SheetPortal>
      {!hideBackdrop && <SheetBackdrop />}
      <SheetViewport className={cn(hideBackdrop && "pointer-events-none")} side={side} variant={variant}>
        <SheetPrimitive.Popup
          ref={popupRef}
          className={cn(
            "material-thick pointer-events-auto relative flex max-h-full min-h-0 w-full min-w-0 flex-col border-border text-popover-foreground before:pointer-events-none before:absolute before:inset-0 data-ending-style:opacity-0 data-starting-style:opacity-0 max-sm:before:hidden",
            !dragging &&
              "transition-[opacity,translate,transform] duration-260 ease-[var(--ease-tactile,cubic-bezier(0.2,0,0,1))]",
            dragging && "select-none transition-none",
            side === "bottom" &&
              "row-start-2 rounded-t-[1.75rem] border-x border-t data-ending-style:translate-y-10 data-starting-style:translate-y-10",
            side === "top" &&
              "rounded-b-[1.75rem] border-b data-ending-style:-translate-y-10 data-starting-style:-translate-y-10",
            side === "left" &&
              "w-[calc(100%-(--spacing(12)))] max-w-md rounded-r-[1.5rem] border-e data-ending-style:-translate-x-10 data-starting-style:-translate-x-10",
            side === "right" &&
              "col-start-2 w-[calc(100%-(--spacing(12)))] max-w-md rounded-l-[1.5rem] border-s data-ending-style:translate-x-10 data-starting-style:translate-x-10",
            variant === "inset" &&
              "before:hidden sm:rounded-2xl sm:border sm:before:rounded-[calc(var(--radius-2xl)-1px)] sm:**:data-[slot=sheet-footer]:rounded-b-[calc(var(--radius-2xl)-1px)]",
            className
          )}
          data-slot="sheet-popup"
          onPointerCancel={finishDrag}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finishDrag}
          style={{
            ...(typeof style === "object" ? style : undefined),
            ...(dragTransform ? { transform: dragTransform } : undefined),
          }}
          {...props}>
          <SheetPrimitive.Close aria-hidden="true" className="sr-only" ref={closeTriggerRef} tabIndex={-1} />
          {displayHandle && (
            <div
              className="flex shrink-0 cursor-grab items-center justify-center pt-3 pb-1 active:cursor-grabbing"
              data-sheet-handle="">
              <span aria-hidden="true" className="h-1.5 w-11 rounded-full bg-foreground/20" />
            </div>
          )}
          {children}
          {showCloseButton && (
            <SheetPrimitive.Close
              aria-label="Kapat"
              className="absolute end-3 top-3 rounded-full bg-foreground/[0.06] hover:bg-foreground/[0.11]"
              render={<Button size="icon-sm" variant="ghost" />}
              {...closeProps}>
              <XIcon />
            </SheetPrimitive.Close>
          )}
        </SheetPrimitive.Popup>
      </SheetViewport>
    </SheetPortal>
  );
}

function SheetHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 p-6 in-[[data-slot=sheet-popup]:has([data-slot=sheet-panel])]:pb-3 max-sm:pb-4",
        className
      )}
      data-sheet-handle=""
      data-slot="sheet-header"
      {...props}
    />
  );
}

function SheetFooter({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & {
  variant?: "default" | "bare";
}) {
  return (
    <div
      className={cn(
        "flex flex-col-reverse gap-2 px-6 sm:flex-row sm:justify-end",
        variant === "default" && "border-t border-border/70 bg-muted/45 py-4",
        variant === "bare" && "in-[[data-slot=sheet-popup]:has([data-slot=sheet-panel])]:pt-3 pt-4 pb-6",
        className
      )}
      data-slot="sheet-footer"
      {...props}
    />
  );
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      className={cn("type-title-3 text-foreground", className)}
      data-slot="sheet-title"
      {...props}
    />
  );
}

function SheetDescription({ className, ...props }: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      className={cn("type-footnote text-muted-foreground", className)}
      data-slot="sheet-description"
      {...props}
    />
  );
}

function SheetPanel({
  className,
  scrollFade = true,
  ...props
}: React.ComponentProps<"div"> & { scrollFade?: boolean }) {
  return (
    <ScrollArea scrollFade={scrollFade}>
      <div
        className={cn(
          "p-6 in-[[data-slot=sheet-popup]:has([data-slot=sheet-header])]:pt-1 in-[[data-slot=sheet-popup]:has([data-slot=sheet-footer]:not(.border-t))]:pb-1",
          className
        )}
        data-slot="sheet-panel"
        {...props}
      />
    </ScrollArea>
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetPortal,
  SheetClose,
  SheetBackdrop,
  SheetBackdrop as SheetOverlay,
  SheetPopup,
  SheetPopup as SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
  SheetPanel,
};
