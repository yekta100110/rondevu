"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { Button } from "@rondevu/ui/components/button";
import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

const POLL_INTERVAL_MS = 3000;
// Webhooks usually land within seconds; after this many polls we pull from Polar directly.
const POLLS_BEFORE_SYNC = 3;
const MAX_POLLS = 20;

export default function BillingSuccessView({
  continueHref = "/event-types",
  isOnboarding = false,
}: {
  continueHref?: string;
  isOnboarding?: boolean;
}) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const [polls, setPolls] = useState(0);
  const syncedRef = useRef(false);
  const hapticFiredRef = useRef(false);
  const sync = trpc.viewer.billing.sync.useMutation();

  const gaveUp = polls >= MAX_POLLS;
  const { data: status } = trpc.viewer.billing.getStatus.useQuery(undefined, {
    refetchInterval: (query) => (query.state.data?.hasAccess || gaveUp ? false : POLL_INTERVAL_MS),
  });
  const hasAccess = Boolean(status?.hasAccess || sync.data?.hasAccess);
  const current = sync.data?.hasAccess ? sync.data : status;
  const isTrial = hasAccess && current?.status === "trialing";
  const trialMessageKey =
    current?.plan === "YEARLY" ? "land_billing_success_trial_yearly" : "land_billing_success_trial_monthly";

  useEffect(() => {
    if (hasAccess && !hapticFiredRef.current) {
      hapticFiredRef.current = true;
      triggerHaptic("success");
    }
  }, [hasAccess]);

  useEffect(() => {
    if (hasAccess || gaveUp) return;
    const timer = setTimeout(() => setPolls((count) => count + 1), POLL_INTERVAL_MS);
    return () => clearTimeout(timer);
  }, [polls, hasAccess, gaveUp]);

  useEffect(() => {
    if (hasAccess || syncedRef.current || polls < POLLS_BEFORE_SYNC) return;
    syncedRef.current = true;
    sync.mutate();
  }, [polls, hasAccess, sync]);

  const title = isTrial
    ? t("land_billing_success_title_trial")
    : hasAccess
      ? t("plan_billing_success_title")
      : t("land_billing_success_title_pending");
  const message = isTrial
    ? t(trialMessageKey)
    : hasAccess
      ? t("plan_billing_success_active")
      : gaveUp
        ? t("plan_billing_success_slow")
        : t("plan_billing_success_pending");

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
      <Reveal className="flex w-full max-w-md flex-col gap-5 rounded-2xl border border-border bg-card p-7 shadow-[var(--elev-md)] sm:p-8">
        {hasAccess && (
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
        )}
        <div className="grid gap-2">
          <h1 className="type-title-2 text-foreground">{title}</h1>
          <p className="type-body text-muted-foreground" aria-live="polite">
            {message}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button href={continueHref} color={hasAccess ? "primary" : "secondary"}>
            {isOnboarding ? t("land_billing_success_continue") : t("plan_billing_go_to_dashboard")}
          </Button>
          <Button href="/settings/my-account/billing" color="secondary">
            {t("plan_billing_go_to_billing")}
          </Button>
        </div>
      </Reveal>
    </main>
  );
}
