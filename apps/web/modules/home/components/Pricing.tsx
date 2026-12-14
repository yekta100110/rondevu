"use client";

import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRightIcon, CheckIcon } from "lucide-react";
import { useState } from "react";
import type { HomeContent } from "../home-content";
import type { Translations } from "../i18n/home-translations";
import { outlineButtonClass, primaryButtonClass } from "./MarketingHeader";

type BillingPeriod = "monthly" | "yearly";
export type SignupPlanSlug = "monthly" | "yearly";

export const signupHref = (plan: SignupPlanSlug) => `/signup?plan=${plan}`;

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
  const [period, setPeriod] = useState<BillingPeriod>("yearly");
  const { reducedMotion } = useAccessibilityPrefs();
  const isYearly = period === "yearly";
  const tier = prices.full;
  const info = tier[period];

  return (
    <div className="grid gap-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <FluidSegmentedControl<BillingPeriod>
          id={headingId ? `${headingId}-pill` : "pricing-plan-pill"}
          ariaLabel={content.title}
          value={period}
          onChange={setPeriod}
          className="[&>button]:min-h-[40px] sm:[&>button]:min-h-[34px]"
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

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <motion.div
          layout={!reducedMotion}
          transition={SPRINGS.default}
          className="surface-card flex flex-col justify-between gap-8 rounded-[1.5rem] border border-border bg-card p-7 shadow-[var(--elev-md)] sm:p-9">
          <div className="grid gap-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="type-title-2">{tier.name}</h3>
                <p className="type-footnote mt-1 text-muted-foreground">{tier.description}</p>
              </div>
              <span className="type-caption rounded-full bg-foreground/[0.07] px-3 py-1 font-medium font-mono">
                {tier.badge}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <span className="relative inline-flex overflow-hidden font-semibold text-[2.75rem] leading-none tracking-[-0.035em] sm:text-[3.25rem]">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={period}
                    className="tnum"
                    initial={reducedMotion ? { opacity: 0 } : { y: "75%", opacity: 0 }}
                    animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { y: "-75%", opacity: 0 }}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                    {info.price}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className="type-callout text-muted-foreground">{info.period}</span>
              {isYearly && info.monthlyEquivalent && (
                <span className="tnum type-caption ml-1 font-mono text-muted-foreground">
                  {info.monthlyEquivalent}
                </span>
              )}
            </div>

            <p className="type-footnote text-muted-foreground">{info.trial}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              href={chooseHref(isYearly ? "yearly" : "monthly")}
              onClick={() => triggerHaptic("selection")}
              className={`${primaryButtonClass} w-full sm:w-auto`}>
              {content.cta}
              <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </a>
            <a
              href={detailHref ?? "/plan-bilgi"}
              onClick={() => triggerHaptic("selection")}
              className={`${outlineButtonClass} w-full sm:w-auto`}>
              {content.founderCta}
            </a>
          </div>
        </motion.div>

        <div className="surface-card flex flex-col justify-between gap-6 rounded-[1.5rem] border border-border bg-card p-7 shadow-[var(--elev-sm)] sm:p-9">
          <div className="grid gap-4">
            <h3 className="type-title-3">{content.includedTitle}</h3>
            <ul className="grid gap-3">
              {features.map((item) => (
                <li key={item} className="type-callout flex items-start gap-2.5">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-foreground/[0.08] text-foreground">
                    <CheckIcon className="size-3" aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="type-footnote rounded-xl bg-foreground/[0.04] p-4 text-muted-foreground">
            {content.contactPrefix}{" "}
            <a
              href="tel:+905521191987"
              className="tnum font-medium font-mono text-foreground hover:underline">
              0552 119 19 87
            </a>{" "}
            {content.contactOr}{" "}
            <a href="mailto:destek@rondevu.org" className="font-medium text-foreground hover:underline">
              destek@rondevu.org
            </a>
            .
          </div>
        </div>
      </div>

      <p className="type-caption max-w-[60ch] text-muted-foreground">{content.planNote}</p>
    </div>
  );
}
