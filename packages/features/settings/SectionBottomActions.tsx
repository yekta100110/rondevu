"use client";

import { CheckIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import { Button } from "@rondevu/ui/components/button";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";

/**
 * Shared `.material-regular` sticky SaveBar wrapper for settings forms.
 * Watches the embedded submit button's disabled state to rise with `SPRINGS.reposition`
 * when dirty, briefly confirm `Kaydedildi ✓` after save, and guard accidental settings tab
 * switches with a gentle horizontal shake + haptic warning.
 */
const SectionBottomActions = ({
  align = "start",
  children,
  className,
  onReset,
  sticky = true,
}: {
  align?: "start" | "end";
  children: ReactNode;
  className?: string;
  onReset?: () => void;
  sticky?: boolean;
}) => {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const barRef = useRef<HTMLDivElement>(null);
  const [hasDisabledSubmit, setHasDisabledSubmit] = useState(true);
  const [justSaved, setJustSaved] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);
  const [guardWarning, setGuardWarning] = useState(false);
  const wasSubmittedRef = useRef(false);
  const allowNextNavUntilRef = useRef(0);
  const withStatus = !!onReset;

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;

    const sync = () => {
      const submitBtn = el.querySelector<HTMLButtonElement>('button[type="submit"]');
      const nextDisabled = Boolean(submitBtn?.disabled);
      setHasDisabledSubmit((prevDisabled) => {
        if (!prevDisabled && nextDisabled && wasSubmittedRef.current) {
          wasSubmittedRef.current = false;
          setJustSaved(true);
          triggerHaptic("success");
          window.setTimeout(() => setJustSaved(false), 1400);
        }
        return nextDisabled;
      });
    };

    const handleSubmitClick = () => {
      wasSubmittedRef.current = true;
    };

    sync();
    const submitBtn = el.querySelector<HTMLButtonElement>('button[type="submit"]');
    submitBtn?.addEventListener("click", handleSubmitClick);
    const observer = new MutationObserver(sync);
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["disabled"] });
    return () => {
      submitBtn?.removeEventListener("click", handleSubmitClick);
      observer.disconnect();
    };
  }, [children]);

  const isDirty = !hasDisabledSubmit;

  useEffect(() => {
    if (!isDirty) {
      setGuardWarning(false);
      return;
    }

    const handleDocumentClick = (e: MouseEvent) => {
      if (Date.now() < allowNextNavUntilRef.current) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const navTrigger = target.closest<HTMLElement>('a[href^="/settings"], [role="tab"]');
      if (!navTrigger) return;
      if (
        navTrigger.getAttribute("aria-selected") === "true" ||
        navTrigger.getAttribute("aria-current") === "page"
      ) {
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
      window.setTimeout(() => setGuardWarning(false), 2500);
    };

    document.addEventListener("click", handleDocumentClick, true);
    return () => document.removeEventListener("click", handleDocumentClick, true);
  }, [isDirty]);

  return (
    <m.div
      ref={barRef}
      initial={false}
      animate={
        hasDisabledSubmit && !justSaved
          ? reducedMotion
            ? { opacity: 0.56 }
            : { opacity: 0.56, y: 6, scale: 0.99, x: 0 }
          : shakeCount > 0 && !reducedMotion
            ? { opacity: 1, y: 0, scale: 1, x: [0, -6, 6, -4, 3, 0] }
            : reducedMotion
              ? { opacity: 1 }
              : { opacity: 1, y: 0, scale: 1, x: 0 }
      }
      transition={
        shakeCount > 0 && !reducedMotion
          ? { x: { duration: 0.36, ease: "easeInOut" }, default: SPRINGS.reposition }
          : reducedMotion
            ? REDUCED_TRANSITION
            : SPRINGS.reposition
      }
      className={classNames(
        "material-regular mt-4 flex items-center gap-2 rounded-2xl border border-[var(--hairline)] px-4 py-3 shadow-[var(--elev-md)]",
        sticky && "sticky bottom-4 z-20",
        align === "end" && "justify-end",
        className
      )}>
      {justSaved && !isDirty ? (
        <span
          className="type-footnote mr-auto inline-flex items-center gap-1.5 font-medium text-foreground"
          role="status">
          <CheckIcon className="size-4" aria-hidden="true" />
          Kaydedildi ✓
        </span>
      ) : withStatus && isDirty ? (
        <>
          <span data-save-dirty className="vibrant-text type-footnote mr-auto" role="status">
            {guardWarning ? "Önce değişiklikleri kaydedin veya vazgeçin" : t("set_unsaved_changes")}
          </span>
          <Button
            data-save-dirty
            type="button"
            color="minimal"
            size="sm"
            onClick={() => {
              triggerHaptic("light");
              wasSubmittedRef.current = false;
              onReset();
            }}
            data-testid="section-bottom-actions-reset">
            {t("set_discard_changes")}
          </Button>
        </>
      ) : null}
      {children}
    </m.div>
  );
};

export default SectionBottomActions;
