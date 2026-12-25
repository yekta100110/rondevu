"use client";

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

// The form's own submit button decides the bar's state: while it is disabled there is nothing to save,
// so the translucent save bar retreats with a critically damped spring and rises when dirty (docs/design-system.md §12, §18.4).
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
  const [hasDisabledSubmit, setHasDisabledSubmit] = useState(false);
  const withStatus = !!onReset;

  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const sync = () => {
      const submitBtn = el.querySelector<HTMLButtonElement>('button[type="submit"]');
      setHasDisabledSubmit(Boolean(submitBtn?.disabled));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["disabled"] });
    return () => observer.disconnect();
  }, [children]);

  return (
    <m.div
      ref={barRef}
      initial={false}
      animate={
        hasDisabledSubmit
          ? reducedMotion
            ? { opacity: 0.58 }
            : { opacity: 0.58, y: 6, scale: 0.99 }
          : reducedMotion
            ? { opacity: 1 }
            : { opacity: 1, y: 0, scale: 1 }
      }
      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
      className={classNames(
        "material-regular mt-4 flex items-center gap-2 rounded-2xl border border-[var(--hairline)] px-4 py-3 shadow-[var(--elev-md)]",
        sticky && "sticky bottom-4 z-10",
        align === "end" && "justify-end",
        className
      )}>
      {withStatus && !hasDisabledSubmit && (
        <>
          <span data-save-dirty className="vibrant-text type-footnote mr-auto" role="status">
            {t("set_unsaved_changes")}
          </span>
          <Button
            data-save-dirty
            type="button"
            color="minimal"
            size="sm"
            onClick={() => {
              triggerHaptic("light");
              onReset();
            }}
            data-testid="section-bottom-actions-reset">
            {t("set_discard_changes")}
          </Button>
        </>
      )}
      {children}
    </m.div>
  );
};

export default SectionBottomActions;
