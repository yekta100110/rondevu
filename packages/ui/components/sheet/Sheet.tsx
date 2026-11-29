"use client";

import * as SheetPrimitives from "@radix-ui/react-dialog";
import classNames from "@rondevu/ui/classNames";
import * as React from "react";
import {
  capturePointerSafely,
  DRAG_HYSTERESIS_PX,
  nearestSnapPoint,
  projectMomentum,
  releasePointerSafely,
  rubberband,
  triggerHaptic,
  useVelocityTracker,
} from "../../lib/fluid-motion";
import { Button } from "../button";
import { useStage } from "../fluid/stage-context";

const Sheet = (props: React.ComponentPropsWithoutRef<typeof SheetPrimitives.Root>) => {
  const stage = useStage();
  React.useEffect(() => {
    if (props.open === undefined || !stage) return;
    stage.setDepth(props.open ? 0.85 : 0);
    return () => stage.setDepth(0);
  }, [props.open, stage]);

  return <SheetPrimitives.Root {...props} />;
};
Sheet.displayName = "Sheet";

const SheetTrigger = React.forwardRef<
  React.ElementRef<typeof SheetPrimitives.Trigger>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitives.Trigger>
>(({ className, ...props }, ref) => {
  return <SheetPrimitives.Trigger ref={ref} className={classNames(className)} {...props} />;
});
SheetTrigger.displayName = "Sheet.Trigger";

const SheetClose = React.forwardRef<
  React.ElementRef<typeof SheetPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitives.Close>
>(({ className, ...props }, ref) => {
  return <SheetPrimitives.Close ref={ref} className={classNames(className)} {...props} />;
});
SheetClose.displayName = "Sheet.Close";

const SheetPortal = SheetPrimitives.Portal;
SheetPortal.displayName = "SheetPortal";

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitives.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitives.Overlay>
>(({ className, ...props }, forwardedRef) => {
  return (
    <SheetPrimitives.Overlay
      ref={forwardedRef}
      className={classNames(
        "fixed inset-0 z-50 overflow-y-auto bg-[var(--scrim)] backdrop-blur-[3px]",
        "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 duration-200",
        className
      )}
      {...props}
    />
  );
});
SheetOverlay.displayName = "SheetOverlay";

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitives.Content>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitives.Content> & {
    hideOverlay?: boolean;
    side?: "right" | "bottom";
  }
>(({ className, hideOverlay = false, side = "right", children, style, ...props }, forwardedRef) => {
  const tracker = useVelocityTracker(100);
  const localRef = React.useRef<HTMLDivElement | null>(null);
  const closeRef = React.useRef<HTMLButtonElement | null>(null);
  const [dragOffset, setDragOffset] = React.useState(0);
  const [dragging, setDragging] = React.useState(false);

  const dragStateRef = React.useRef<{
    pointerId: number;
    startClient: number;
    startOffset: number;
    committed: boolean;
    dimension: number;
  } | null>(null);

  const isBottom = side === "bottom";

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node;
      if (typeof forwardedRef === "function") {
        forwardedRef(node);
      } else if (forwardedRef) {
        (forwardedRef as React.MutableRefObject<HTMLDivElement | null>).current = node;
      }
    },
    [forwardedRef]
  );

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
    const el = localRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const dim = Math.max(300, isBottom ? rect.height : rect.width);

    tracker.reset();
    tracker.add(e.clientX, e.clientY);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClient: isBottom ? e.clientY : e.clientX,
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
    const d = dragStateRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const currentClient = isBottom ? e.clientY : e.clientX;
    const rawDelta = currentClient - d.startClient;

    if (!d.committed) {
      if (Math.abs(rawDelta) < DRAG_HYSTERESIS_PX) return;
      if (rawDelta < 0) {
        dragStateRef.current = null;
        return;
      }
      d.committed = true;
      d.startClient = currentClient;
      capturePointerSafely(localRef.current, e.pointerId);
      setDragging(true);
    }

    tracker.add(e.clientX, e.clientY);
    const nextRaw = d.startOffset + (currentClient - d.startClient);
    const nextVal = nextRaw < 0 ? rubberband(nextRaw, d.dimension, 0.55) : nextRaw;
    setDragOffset(nextVal);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragStateRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setDragging(false);
    releasePointerSafely(localRef.current, e.pointerId);
    if (!d.committed) return;

    const { vx, vy } = tracker.getVelocity();
    const releaseVelocity = isBottom ? vy : vx;
    const projected = dragOffset + projectMomentum(releaseVelocity, 0.998);
    const snap = nearestSnapPoint(projected, [0, d.dimension]);

    setDragOffset(0);
    if (snap >= d.dimension * 0.5 && releaseVelocity > -120) {
      triggerHaptic("light");
      closeRef.current?.click();
    }
  };

  const dragTransform =
    dragOffset !== 0
      ? isBottom
        ? `translate3d(0, ${dragOffset}px, 0)`
        : `translate3d(${dragOffset}px, 0, 0)`
      : undefined;

  const content = (
    <SheetPrimitives.Content
      ref={setRefs}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      style={{
        ...style,
        ...(dragTransform ? { transform: dragTransform } : {}),
      }}
      className={classNames(
        "material-thick border-default fixed z-50 flex flex-1 flex-col overflow-y-auto border p-5 focus:outline-none sm:p-6",
        isBottom
          ? "inset-x-0 bottom-0 max-h-[90svh] w-full rounded-t-[1.75rem] data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom"
          : "inset-x-0 inset-y-3 mx-auto w-[95vw] rounded-2xl sm:inset-x-auto sm:right-3 sm:max-w-lg data-[state=open]:animate-in data-[state=open]:slide-in-from-right data-[state=closed]:animate-out data-[state=closed]:slide-out-to-right",
        !dragging && "duration-240",
        dragging && "select-none transition-none",
        className
      )}
      {...props}>
      <SheetPrimitives.Close ref={closeRef} className="sr-only" tabIndex={-1} aria-hidden="true" />
      <div
        data-sheet-handle=""
        className="mx-auto mb-2 flex shrink-0 cursor-grab items-center justify-center py-1 active:cursor-grabbing sm:hidden">
        <span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-foreground/20" />
      </div>
      {children}
    </SheetPrimitives.Content>
  );

  return (
    <SheetPortal>
      {hideOverlay ? (
        content
      ) : (
        <>
          <SheetOverlay />
          {content}
        </>
      )}
    </SheetPortal>
  );
});
SheetContent.displayName = "SheetContent";

const SheetHeader = React.forwardRef<
  HTMLDivElement,
  React.ComponentPropsWithoutRef<"div"> & { showCloseButton?: boolean }
>(({ children, className, showCloseButton = true, ...props }, ref) => {
  return (
    <div ref={ref} data-sheet-handle="" className="flex items-start justify-between gap-x-4 pb-3" {...props}>
      <div className={classNames("mt-0.5 flex flex-col gap-y-1", className)}>{children}</div>
      {showCloseButton && (
        <SheetPrimitives.Close asChild>
          <Button
            variant="icon"
            StartIcon="x"
            color="minimal"
            aria-label="Kapat"
            className="aspect-square rounded-full bg-foreground/[0.06] p-1 hover:bg-foreground/[0.11]"
          />
        </SheetPrimitives.Close>
      )}
    </div>
  );
});
SheetHeader.displayName = "Sheet.Header";

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitives.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitives.Title>
>(({ className, ...props }, forwardedRef) => (
  <SheetPrimitives.Title
    ref={forwardedRef}
    className={classNames("type-title-3 text-emphasis", className)}
    {...props}
  />
));
SheetTitle.displayName = "SheetTitle";

const SheetBody = React.forwardRef<HTMLDivElement, React.ComponentPropsWithoutRef<"div">>(
  ({ className, ...props }, ref) => {
    return <div ref={ref} className={classNames("flex-1 overflow-y-auto py-4", className)} {...props} />;
  }
);
SheetBody.displayName = "Sheet.Body";

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitives.Description>
>(({ className, ...props }, forwardedRef) => {
  return (
    <SheetPrimitives.Description
      ref={forwardedRef}
      className={classNames("type-footnote text-subtle", className)}
      {...props}
    />
  );
});
SheetDescription.displayName = "SheetDescription";

const SheetFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => {
  return (
    <div
      className={classNames(
        "border-default flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  );
};
SheetFooter.displayName = "SheetFooter";

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
};
