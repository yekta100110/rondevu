"use client";

import { Reveal, triggerHaptic, WordsIn } from "@rondevu/ui/components/fluid";
import { ArrowRightIcon } from "lucide-react";
import type { HomeContent } from "../home-content";
import { outlineButtonClass, primaryButtonClass } from "./MarketingHeader";

export function Hero({ content, ctaHref }: { content: HomeContent; ctaHref: string }) {
  const { hero } = content;

  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-title">
      <div className="relative mx-auto max-w-6xl px-4 pt-28 pb-10 sm:px-6 sm:pt-32 sm:pb-12 lg:pt-36 lg:pb-16">
        <div className="relative mx-auto grid max-w-2xl justify-items-center gap-5 text-center">
          <h1 id="hero-title" className="type-display max-w-[22ch] text-balance text-foreground">
            <WordsIn text={hero.title} delay={0.06} />
          </h1>
          <Reveal delay={0.24}>
            <p className="type-body text-pretty mx-auto max-w-[48ch] text-muted-foreground sm:text-[1.0625rem]">
              {hero.subtitle}
            </p>
          </Reveal>
          <Reveal delay={0.32} className="flex flex-wrap justify-center gap-2.5 pt-1">
            <a href={ctaHref} onClick={() => triggerHaptic("selection")} className={primaryButtonClass}>
              {hero.primary}
              <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </a>
            <a href="#nasil" onClick={() => triggerHaptic("selection")} className={outlineButtonClass}>
              {hero.secondary}
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
