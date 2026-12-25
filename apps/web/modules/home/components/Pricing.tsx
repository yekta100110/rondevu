"use client";

import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, m } from "framer-motion";
import { ArrowRightIcon, CheckIcon, MessageCircleIcon } from "lucide-react";
import { useState } from "react";
import type { HomeContent } from "../home-content";
import type { Translations } from "../i18n/home-translations";
import { primaryButtonClass } from "./MarketingHeader";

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
    <div className="overflow-hidden rounded-2xl border border-[var(--hairline)] bg-card shadow-[var(--elev-sm)]">
      {/* Top Ledger Bar: Period Switch + Net Price + Single Primary CTA */}
      <div className="grid gap-6 border-[var(--hairline)] border-b p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <FluidSegmentedControl<BillingPeriod>
              id={headingId ? `${headingId}-pill` : "pricing-plan-pill"}
              ariaLabel={content.title}
              value={period}
              onChange={setPeriod}
              className="[&>button]:min-h-[40px] sm:[&>button]:min-h-[34px]"
              options={[
                { value: "monthly", label: content.monthlyLabel },
                { value: "yearly", label: content.yearlyLabel },
              ]}
            />
            {isYearly && info.savingsNote && (
              <span className="type-footnote font-medium text-muted-foreground">{info.savingsNote}</span>
            )}
          </div>

          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="relative inline-flex overflow-hidden font-semibold text-[2.75rem] text-foreground leading-none tracking-[-0.035em] sm:text-[3.25rem]">
              <AnimatePresence mode="popLayout" initial={false}>
                <m.span
                  key={period}
                  className="tnum"
                  initial={reducedMotion ? { opacity: 0 } : { y: "70%", opacity: 0 }}
                  animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { y: "-70%", opacity: 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                  {info.price}
                </m.span>
              </AnimatePresence>
            </span>
            <span className="type-callout text-muted-foreground">{info.period}</span>
          </div>

          <p className="type-footnote max-w-[54ch] text-pretty text-muted-foreground">{info.trial}</p>
        </div>

        <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center lg:flex-col lg:items-end">
          <a
            href={chooseHref(isYearly ? "yearly" : "monthly")}
            onClick={() => triggerHaptic("selection")}
            className={`${primaryButtonClass} h-11 px-6`}>
            {content.cta}
            <ArrowRightIcon
              className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
          {detailHref && (
            <a
              href={detailHref}
              onClick={() => triggerHaptic("selection")}
              className="tactile type-footnote px-1 py-1 text-center font-medium text-muted-foreground transition-colors hover:text-foreground lg:text-right">
              {content.detailLink}
            </a>
          )}
        </div>
      </div>

      {/* Bottom Ledger Inventory: 2-Column Complete Feature List */}
      <div className="p-6 sm:p-8">
        <h3 className="type-callout mb-5 font-semibold text-foreground">{content.includedTitle}</h3>
        <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {features.map((item) => (
            <li key={item} className="type-footnote flex items-start gap-2.5 text-foreground/90">
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Direct Founder / Support Contact Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-[var(--hairline)] border-t bg-foreground/[0.02] px-6 py-4 text-muted-foreground text-xs sm:px-8">
        <p className="max-w-[58ch]">{content.planNote}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{content.contactPrefix}</span>
          <a href="tel:+905521191987" className="tnum font-medium font-mono text-foreground hover:underline">
            0552 119 19 87
          </a>
          <span>·</span>
          <a href="mailto:destek@rondevu.org" className="font-medium text-foreground hover:underline">
            destek@rondevu.org
          </a>
          <span>·</span>
          <a
            href="https://wa.me/905521191987"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium text-foreground hover:underline">
            <MessageCircleIcon className="size-3.5" aria-hidden="true" />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>
    </div>
  );
}
