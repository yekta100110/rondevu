"use client";

import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
  WordsIn,
} from "@rondevu/ui/components/fluid";
import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { HomeContent } from "../home-content";
import { type DayRange, DayRing } from "./DayRing";
import { fmtMinutes, HomePreview } from "./HomePreview";
import { outlineButtonClass, primaryButtonClass } from "./MarketingHeader";

const DEMO_SLOTS = [540, 585, 630, 675, 780, 825, 870, 915, 960, 1050, 1095];
const DEMO_LENGTH = 45;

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
  const [selected, setSelected] = useState<DayRange | null>(null);
  const [pulse, setPulse] = useState(0);
  const [isBooked, setIsBooked] = useState(false);

  // The ring books itself: holds a free slot, confirms it, then moves to the next one.
  useEffect(() => {
    if (reducedMotion) return;
    let i = 0;
    const id = setInterval(() => {
      if (i % 2 === 0) {
        const start = DEMO_SLOTS[(i / 2) % DEMO_SLOTS.length];
        setSelected({ start, end: start + DEMO_LENGTH });
        setIsBooked(false);
      } else {
        setPulse((p) => p + 1);
        setIsBooked(true);
      }
      i++;
    }, 3600);
    return () => clearInterval(id);
  }, [reducedMotion]);

  const frame = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: frame, offset: ["start end", "start 0.3"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.97, 1]);
  const rotateX = useTransform(scrollYProgress, [0, 1], [5, 0]);

  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-title">
      <div className="relative mx-auto max-w-6xl px-4 pt-24 sm:px-6 sm:pt-28 lg:pt-32">
        <DayRing
          selected={selected}
          pulse={pulse}
          booked={content.preview.appointments}
          className="pointer-events-none absolute top-[280px] left-1/2 size-[760px] max-w-none -translate-x-1/2 -translate-y-1/2 text-foreground opacity-30 dark:opacity-25 sm:top-[290px] sm:size-[920px]"
        />
        <div className="relative mx-auto grid max-w-2xl justify-items-center gap-5 text-center">
          <h1
            id="hero-title"
            className="max-w-[22ch] font-semibold text-[clamp(1.875rem,3.4vw,3rem)] text-balance leading-[1.12] tracking-[-0.028em] text-foreground">
            <WordsIn text={hero.title} delay={0.06} />
          </h1>
          <Reveal delay={0.24}>
            <p className="mx-auto max-w-[48ch] text-[0.9375rem] leading-[1.58] text-muted-foreground sm:text-[1.0625rem]">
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

        <div id="urun" className="relative mt-10 scroll-mt-24 pb-16 [perspective:1600px] sm:mt-12 lg:pb-24">
          <p className="mb-3 text-center text-[11px] text-muted-foreground/65 tnum">
            {selected
              ? `${hero.ringTomorrow} ${fmtMinutes(selected.start)} – ${fmtMinutes(selected.end)} · ${
                  isBooked ? hero.ringBooked : hero.ringFree
                }`
              : hero.ringIdle}
          </p>
          <motion.div
            ref={frame}
            style={reducedMotion ? undefined : { scale, rotateX, transformOrigin: "50% 0%" }}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24, filter: "blur(6px)" }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay: 0.38 }}
            className="relative">
            <HomePreview content={content.preview} locale={locale} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
