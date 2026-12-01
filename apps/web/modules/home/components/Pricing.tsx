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
import type { Translations } from "../i18n/home-translations";
import { primaryButtonClass } from "./MarketingHeader";

type Plan = "monthly" | "yearly";

export const signupHref = (plan: Plan) => `/signup?plan=${plan}`;

/**
 * Both plans carry the same features, so one card with a billing switch tells the truth better than
 * two near-identical cards.
 */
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
  chooseHref: (plan: Plan) => string;
  headingId?: string;
  detailHref?: string;
}) {
  const [plan, setPlan] = useState<Plan>("monthly");
  const { reducedMotion } = useAccessibilityPrefs();
  const info = prices[plan];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-start">
      <div className="grid gap-4">
        <FluidSegmentedControl<Plan>
          id={headingId ? `${headingId}-pill` : "pricing-plan-pill"}
          ariaLabel={content.title}
          value={plan}
          onChange={setPlan}
          options={[
            { value: "monthly", label: content.monthlyLabel },
            { value: "yearly", label: content.yearlyLabel, badge: content.yearlyNote },
          ]}
        />
        <p className="type-body max-w-[44ch] text-muted-foreground">{content.planNote}</p>
        {detailHref && (
          <a
            href={detailHref}
            onClick={() => triggerHaptic("selection")}
            className="tactile type-callout w-fit font-medium text-foreground underline-offset-4 hover:underline">
            {content.detailLink}
          </a>
        )}
      </div>

      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
        whileInView={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
        className="flex flex-col gap-6 rounded-2xl border border-foreground/20 bg-card p-6 shadow-[var(--elev-md)] sm:p-8">
        <div className="flex items-baseline justify-between gap-4">
          <p className="type-title-3">{info.name}</p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={plan}
              className="type-caption font-mono text-muted-foreground"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
              {plan === "yearly" ? content.yearlyNote : ""}
            </motion.span>
          </AnimatePresence>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="relative inline-flex overflow-hidden font-semibold text-5xl tracking-[-0.036em]">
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
            key={plan}
            className="type-caption tnum -mt-3 font-mono text-muted-foreground"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
            {info.trial}
          </motion.p>
        </AnimatePresence>
        <div className="h-px bg-border" />
        <ul className="type-callout grid gap-2.5">
          {features.map((line) => (
            <li key={line} className="flex gap-2.5">
              <CheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
        <a
          href={chooseHref(plan)}
          onClick={() => triggerHaptic("selection")}
          className={`${primaryButtonClass} w-full`}>
          {content.cta}
        </a>
      </motion.div>
    </div>
  );
}
