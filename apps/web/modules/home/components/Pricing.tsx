"use client";

import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, motion } from "framer-motion";
import { CheckIcon } from "lucide-react";
import { useState } from "react";
import type { HomeContent } from "../home-content";
import type { PlanTierPricing, Translations } from "../i18n/home-translations";
import { outlineButtonClass, primaryButtonClass } from "./MarketingHeader";

type BillingPeriod = "monthly" | "yearly";
export type SignupPlanSlug = "monthly" | "yearly" | "pro-monthly" | "pro-yearly";

export const signupHref = (plan: SignupPlanSlug) => `/signup?plan=${plan}`;

function PlanCard({
  tier,
  period,
  yearlyNote,
  features,
  cta,
  href,
  emphasized,
  reducedMotion,
}: {
  tier: PlanTierPricing;
  period: BillingPeriod;
  yearlyNote: string;
  features: string[];
  cta: string;
  href: string;
  emphasized: boolean;
  reducedMotion: boolean;
}) {
  const info = tier[period];

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
      whileInView={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
      className={`flex flex-col gap-6 rounded-2xl border bg-card p-6 sm:p-8 ${
        emphasized
          ? "border-foreground/25 shadow-[var(--elev-md)]"
          : "border-border shadow-[var(--elev-sm)]"
      }`}>
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3">
          <div className="flex items-center gap-2">
            <p className="type-title-3">{tier.name}</p>
            <span className="type-micro rounded-md border border-border px-2 py-0.5 font-medium text-muted-foreground">
              {tier.badge}
            </span>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={period}
              className="type-caption font-mono text-muted-foreground"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
              {period === "yearly" ? yearlyNote : ""}
            </motion.span>
          </AnimatePresence>
        </div>
        <p className="type-callout text-muted-foreground">{tier.description}</p>
      </div>

      <div className="flex items-baseline gap-1.5">
        <span className="relative inline-flex overflow-hidden font-semibold text-4xl tracking-[-0.036em] sm:text-5xl">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={info.price}
              className="tnum"
              initial={reducedMotion ? { opacity: 0 } : { y: "100%", opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
              {info.price}
            </motion.span>
          </AnimatePresence>
        </span>
        <span className="type-callout text-muted-foreground">{info.period}</span>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={period}
          className="type-caption tnum -mt-3 font-mono text-muted-foreground"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
          {info.trial}
        </motion.p>
      </AnimatePresence>

      <div className="h-px bg-border" />

      <ul className="type-callout grid flex-1 gap-2.5">
        {features.map((line) => (
          <li key={line} className="flex gap-2.5">
            <CheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{line}</span>
          </li>
        ))}
      </ul>

      <a
        href={href}
        onClick={() => triggerHaptic("selection")}
        className={`${emphasized ? primaryButtonClass : outlineButtonClass} w-full`}>
        {cta}
      </a>
    </motion.div>
  );
}

export function PricingPlans({
  content,
  prices,
  features,
  chooseHref,
  headingId,
  detailHref,
}: {
  content: HomeContent["pricing"];
  prices: Translations["pricing"];
  features: string[];
  /** Plan buttons lead to signup, which carries the plan on to card checkout. */
  chooseHref: (plan: SignupPlanSlug) => string;
  headingId?: string;
  detailHref?: string;
}) {
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const { reducedMotion } = useAccessibilityPrefs();

  return (
    <div className="grid gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <FluidSegmentedControl<BillingPeriod>
          id={headingId ? `${headingId}-pill` : "pricing-plan-pill"}
          ariaLabel={content.title}
          value={period}
          onChange={setPeriod}
          options={[
            { value: "monthly", label: content.monthlyLabel },
            { value: "yearly", label: content.yearlyLabel, badge: content.yearlyNote },
          ]}
        />
        {detailHref && (
          <a
            href={detailHref}
            onClick={() => triggerHaptic("selection")}
            className="tactile type-callout w-fit font-medium text-foreground underline-offset-4 hover:underline">
            {content.detailLink}
          </a>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <PlanCard
          tier={prices.plus}
          period={period}
          yearlyNote={content.yearlyNote}
          features={features}
          cta={content.cta}
          href={chooseHref(period === "yearly" ? "yearly" : "monthly")}
          emphasized={false}
          reducedMotion={reducedMotion}
        />
        <PlanCard
          tier={prices.pro}
          period={period}
          yearlyNote={content.yearlyNote}
          features={content.proIncluded}
          cta={content.cta}
          href={chooseHref(period === "yearly" ? "pro-yearly" : "pro-monthly")}
          emphasized={true}
          reducedMotion={reducedMotion}
        />
      </div>

      <p className="type-caption max-w-[60ch] text-muted-foreground">{content.planNote}</p>
    </div>
  );
}
