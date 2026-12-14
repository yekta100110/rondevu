"use client";

import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
  WordsIn,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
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
    }, 2600);
    return () => clearInterval(id);
  }, [reducedMotion]);

  const frame = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: frame, offset: ["start end", "start 0.3"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.97, 1]);
  const rotateX = useTransform(scrollYProgress, [0, 1], [5, 0]);

  return (
    <section className="relative overflow-hidden" aria-labelledby="hero-title">
      <div className="relative mx-auto max-w-6xl px-4 pt-28 sm:px-6 lg:pt-[8.5rem]">
        <DayRing
          selected={selected}
          pulse={pulse}
          booked={content.preview.appointments}
          className="pointer-events-none absolute top-[340px] left-1/2 size-[880px] max-w-none -translate-x-1/2 -translate-y-1/2 text-foreground opacity-75 sm:top-[320px] sm:size-[1040px]"
        />
        <div className="relative mx-auto grid max-w-3xl justify-items-center gap-7 text-center">
          <h1 id="hero-title" className="type-display">
            <WordsIn text={hero.title} delay={0.06} />
          </h1>
          <Reveal delay={0.28}>
            <p className="type-body mx-auto max-w-[46ch] text-muted-foreground sm:text-lg">{hero.subtitle}</p>
          </Reveal>
          <Reveal delay={0.36} className="flex flex-wrap justify-center gap-2.5">
            <a href={ctaHref} onClick={() => triggerHaptic("selection")} className={primaryButtonClass}>
              {hero.primary}
              <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
            </a>
            <a href="#nasil" onClick={() => triggerHaptic("selection")} className={outlineButtonClass}>
              {hero.secondary}
            </a>
          </Reveal>
          <Reveal delay={0.44}>
            <AnimatePresence mode="wait">
              <motion.p
                key={selected ? `${selected.start}-${isBooked}` : "idle"}
                className="type-caption tnum font-mono text-muted-foreground"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                {selected
                  ? `${hero.ringTomorrow} ${fmtMinutes(selected.start)} – ${fmtMinutes(selected.end)} · ${
                      isBooked ? hero.ringBooked : hero.ringFree
                    }`
                  : hero.ringIdle}
              </motion.p>
            </AnimatePresence>
          </Reveal>
        </div>

        <div id="urun" className="relative mt-14 scroll-mt-24 pb-16 [perspective:1600px] sm:mt-20 lg:pb-24">
          <motion.div
            ref={frame}
            style={reducedMotion ? undefined : { scale, rotateX, transformOrigin: "50% 0%" }}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 32, filter: "blur(6px)" }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay: 0.45 }}
            className="relative">
            <HomePreview content={content.preview} locale={locale} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}
