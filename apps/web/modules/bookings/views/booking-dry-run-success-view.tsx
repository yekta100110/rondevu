"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { motion } from "framer-motion";
import { useEffect } from "react";

export default function DryRunSuccessful() {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();

  useEffect(() => {
    triggerHaptic("success");
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
      <Reveal className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-[var(--elev-md)] sm:p-10">
        <div className="mb-5 flex justify-center">
          <svg viewBox="0 0 48 48" className="size-12 text-foreground" aria-hidden="true">
            <motion.circle
              cx="24"
              cy="24"
              r="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
              style={{ rotate: -90, transformOrigin: "center" }}
            />
            <motion.path
              d="M15.5 24.5 L21.5 30.5 L33 18.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.snappy, delay: 0.25 }}
            />
          </svg>
        </div>
        <h1 className="type-title-2 mb-3 text-foreground" data-testid="dry-run-success-msg">
          {t("booking_dry_run_successful")}
        </h1>
        <p className="type-body text-muted-foreground">{t("booking_dry_run_successful_description")}</p>
      </Reveal>
    </div>
  );
}
