"use client";

import { CheckIcon } from "@coss/ui/icons";
import classNames from "@rondevu/ui/classNames";
import { Button } from "@rondevu/ui/components/button";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, m } from "framer-motion";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

export interface SaveBarProps {
  /** True when the form has unsaved edits. */
  isDirty: boolean;
  /** True while the save mutation is in flight. */
  isSaving?: boolean;
  /** Optional explicit saved signal (increments or flips true on save success). */
  savedSignal?: number;
  /** Optional form id if submit button should target a form. */
  formId?: string;
  /** Direct save handler (when not using formId or custom action). */
  onSave?: () => void;
  /** Discard / reset handler. */
  onDiscard?: () => void;
  /** Optional custom action button(s) on the right side. */
  actionSlot?: ReactNode;
  /** Labels */
  dirtyLabel?: string;
  savedLabel?: string;
  discardLabel?: string;
  saveLabel?: string;
  savingLabel?: string;
  /** Sticky inside scroll container or fixed at viewport bottom. */
  position?: "sticky" | "fixed";
  className?: string;
  "data-testid"?: string;
}

/**
 * Shared `.material-regular` sticky SaveBar for settings and editor pages.
 * - Rises smoothly with `SPRINGS.reposition` when dirty.
 * - Shows `Kaydedildi ✓` briefly after save, then settles down cleanly.
 * - Protects against accidental tab/route switches while dirty with a gentle
 *   horizontal shake + haptic warning (second click within 2.5s proceeds).
 */
export function SaveBar({
  isDirty,
  isSaving = false,
  savedSignal,
  formId,
  onSave,
  onDiscard,
  actionSlot,
  dirtyLabel = "Kaydedilmemiş değişiklikler",
  savedLabel = "Kaydedildi ✓",
  discardLabel = "Vazgeç",
  saveLabel = "Kaydet",
  savingLabel = "Kaydediliyor...",
  position = "sticky",
  className,
  "data-testid": dataTestId = "shared-save-bar",
}: SaveBarProps) {
  const { reducedMotion } = useAccessibilityPrefs();
  const [showSaved, setShowSaved] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);
  const [guardWarning, setGuardWarning] = useState(false);

  const prevDirtyRef = useRef(isDirty);
  const prevSavingRef = useRef(isSaving);
  const prevSignalRef = useRef(savedSignal);
  const allowNextNavUntilRef = useRef(0);

  // Trigger brief "Kaydedildi ✓" confirmation when save completes or savedSignal increments
  useEffect(() => {
    const signalChanged =
      savedSignal !== undefined && prevSignalRef.current !== undefined && savedSignal !== prevSignalRef.current;
    const finishedSavingClean = prevSavingRef.current && !isSaving && !isDirty;
    const cleanedAfterDirty = prevDirtyRef.current && !isDirty && prevSavingRef.current;

    prevDirtyRef.current = isDirty;
    prevSavingRef.current = isSaving;
    prevSignalRef.current = savedSignal;

    if (signalChanged || finishedSavingClean || cleanedAfterDirty) {
      setShowSaved(true);
      setGuardWarning(false);
      triggerHaptic("success");
      const timer = window.setTimeout(() => setShowSaved(false), 1400);
      return () => window.clearTimeout(timer);
    }
  }, [isDirty, isSaving, savedSignal]);

  // Reset guard warning if user saves or discards
  useEffect(() => {
    if (!isDirty) {
      setGuardWarning(false);
    }
  }, [isDirty]);

  // Gentle shake protection on settings tab switch + beforeunload while dirty
  useEffect(() => {
    if (!isDirty) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (Date.now() < allowNextNavUntilRef.current) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const navTrigger = target.closest<HTMLElement>(
        'a[href^="/settings"], a[href^="/event-types"], a[href^="/availability"], [role="tab"]'
      );
      if (!navTrigger) return;
      // Ignore clicks inside the SaveBar itself or active tab
      if (navTrigger.getAttribute("aria-selected") === "true" || navTrigger.getAttribute("aria-current") === "page") {
        return;
      }
      if (navTrigger instanceof HTMLAnchorElement && navTrigger.href === window.location.href) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      triggerHaptic("warning");
      setShakeCount((c) => c + 1);
      setGuardWarning(true);
      allowNextNavUntilRef.current = Date.now() + 2500;
      window.setTimeout(() => {
        setGuardWarning(false);
      }, 2500);
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
    };
  }, [isDirty]);

  const isVisible = isDirty || isSaving || showSaved;

  return (
    <AnimatePresence>
      {isVisible && (
        <m.div
          key="save-bar"
          data-testid={dataTestId}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.98 }}
          animate={
            shakeCount > 0 && !reducedMotion
              ? { opacity: 1, y: 0, scale: 1, x: [0, -6, 6, -4, 3, 0] }
              : { opacity: 1, y: 0, scale: 1, x: 0 }
          }
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.98 }}
          transition={
            shakeCount > 0 && !reducedMotion
              ? { x: { duration: 0.36, ease: "easeInOut" }, default: SPRINGS.reposition }
              : reducedMotion
                ? REDUCED_TRANSITION
                : SPRINGS.reposition
          }
          className={classNames(
            "material-regular flex items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] px-4 py-3 shadow-[var(--elev-md)]",
            position === "fixed"
              ? "fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto w-[calc(100%-2rem)] max-w-[560px]"
              : "sticky bottom-4 z-30 mt-5",
            className
          )}>
          <div className="flex min-w-0 items-center gap-2" role="status" aria-live="polite">
            {showSaved && !isDirty ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground text-sm">
                <CheckIcon className="size-4 text-foreground" aria-hidden="true" />
                <span>{savedLabel}</span>
              </span>
            ) : (
              <span className="flex min-w-0 items-center gap-2 font-medium text-foreground text-sm">
                <span
                  aria-hidden="true"
                  className={classNames(
                    "size-2 shrink-0 rounded-full",
                    guardWarning ? "bg-foreground" : "bg-foreground/65"
                  )}
                />
                <span className="truncate">
                  {guardWarning ? "Önce değişiklikleri kaydedin veya vazgeçin" : dirtyLabel}
                </span>
              </span>
            )}
          </div>

          {!showSaved || isDirty ? (
            <div className="flex shrink-0 items-center gap-2">
              {onDiscard && (
                <Button
                  type="button"
                  color="minimal"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => {
                    triggerHaptic("light");
                    onDiscard();
                  }}
                  data-testid="save-bar-discard">
                  {discardLabel}
                </Button>
              )}
              {actionSlot ?? (
                <Button
                  type={formId ? "submit" : "button"}
                  form={formId}
                  color="primary"
                  size="sm"
                  loading={isSaving}
                  disabled={isSaving || !isDirty}
                  onClick={formId ? undefined : onSave}
                  data-testid="save-bar-submit">
                  {isSaving ? savingLabel : saveLabel}
                </Button>
              )}
            </div>
          ) : null}
        </m.div>
      )}
    </AnimatePresence>
  );
}

export default SaveBar;
