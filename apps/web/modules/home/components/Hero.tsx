"use client";

import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
  WordsIn,
} from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import { ArrowDownIcon, ArrowRightIcon } from "lucide-react";
import type { HomeContent } from "../home-content";
import { LiveProductStage } from "./LiveProductStage";
import { primaryButtonClass } from "./MarketingHeader";

export function Hero({
  content,
  locale,
  ctaHref,
}: {
  content: HomeContent;
  locale: "tr" | "en";
  ctaHref: string;
}) {
  const { hero } = content;
  const { reducedMotion } = useAccessibilityPrefs();

  return (
    <section className="relative" aria-labelledby="hero-title">
      <div className="mx-auto max-w-6xl px-4 pt-24 pb-16 sm:px-6 sm:pt-28 lg:pt-32 lg:pb-24">
        <div className="mb-10 grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-end lg:gap-10">
          <h1 id="hero-title" className="type-display max-w-[20ch] text-balance text-foreground">
            <WordsIn text={hero.title} delay={0.04} />
          </h1>

          <Reveal delay={0.18} className="grid gap-5">
            <p className="type-body text-pretty text-muted-foreground sm:text-[1.0625rem]">{hero.subtitle}</p>
            <div className="flex flex-wrap items-center gap-4">
              <a href={ctaHref} onClick={() => triggerHaptic("selection")} className={primaryButtonClass}>
                {hero.primary}
                <ArrowRightIcon
                  className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </a>
              <a
                href="#urun"
                onClick={() => triggerHaptic("selection")}
                className="tactile type-callout inline-flex min-h-[40px] items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground">
                <span>{hero.secondary}</span>
                <ArrowDownIcon className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </Reveal>
        </div>

        <m.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.default, delay: 0.24 }}>
          <LiveProductStage content={content.stage} locale={locale} />
        </m.div>
      </div>
    </section>
  );
}
