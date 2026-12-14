"use client";

import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRightIcon, BellIcon, CalendarCheckIcon, ClockIcon, LinkIcon } from "lucide-react";
import { useEffect, useState } from "react";
import type { HomeContent } from "../home-content";
import { BookingDemo } from "./BookingDemo";
import { outlineButtonClass, primaryButtonClass } from "./MarketingHeader";

const FLOW_ICONS = [ClockIcon, LinkIcon, CalendarCheckIcon, BellIcon] as const;

export function BookingShowcase({
  content,
  locale,
}: {
  content: HomeContent["booking"];
  locale: "tr" | "en";
}) {
  return (
    <section
      className="mx-auto grid max-w-6xl items-start gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-28"
      aria-labelledby="randevu-title">
      <Reveal onView className="grid gap-5 lg:sticky lg:top-28">
        <h2 id="randevu-title" className="type-title-1">
          {content.title}
        </h2>
        <p className="type-body text-muted-foreground sm:text-lg">{content.body}</p>
      </Reveal>
      <Reveal onView delay={0.08}>
        <BookingDemo content={content} locale={locale} />
      </Reveal>
    </section>
  );
}

export function Flow({ content }: { content: HomeContent["how"] }) {
  const [active, setActive] = useState(0);
  const [seen, setSeen] = useState(false);
  const [paused, setPaused] = useState(false);
  const { reducedMotion } = useAccessibilityPrefs();
  const steps = content.steps;

  useEffect(() => {
    if (!seen || paused || reducedMotion) return;
    const id = setInterval(() => setActive((a) => (a + 1) % steps.length), 2400);
    return () => clearInterval(id);
  }, [seen, paused, reducedMotion, steps.length]);

  return (
    <section
      id="nasil"
      className="scroll-mt-16 border-border border-y bg-muted/30"
      aria-labelledby="nasil-title">
      <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Reveal onView className="mb-14 max-w-2xl">
          <h2 id="nasil-title" className="type-title-1">
            {content.title}
          </h2>
        </Reveal>
        <motion.ol
          className="relative grid gap-8 md:grid-cols-4 md:gap-6"
          onViewportEnter={() => setSeen(true)}
          viewport={{ once: true }}>
          <div className="absolute top-5 right-[12.5%] left-[12.5%] hidden h-px bg-border md:block">
            <motion.div
              className="absolute inset-y-0 left-0 bg-foreground"
              animate={{ width: `${(active / Math.max(1, steps.length - 1)) * 100}%` }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
            />
          </div>
          {steps.map((s, i) => {
            const on = i <= active;
            const Icon = FLOW_ICONS[i] ?? BellIcon;
            return (
              <li
                key={s.title}
                className="relative grid grid-cols-[40px_1fr] items-start gap-x-4 gap-y-1 md:grid-cols-1 md:justify-items-center md:text-center">
                <motion.button
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setPaused(true);
                    setActive(i);
                  }}
                  aria-current={i === active ? "step" : undefined}
                  aria-label={`${i + 1}. ${s.title}`}
                  className={`tactile relative z-10 grid size-10 place-items-center rounded-full border transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    on
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-card text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  }`}
                  animate={{ scale: !reducedMotion && i === active ? 1.08 : 1 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                  <Icon className="size-4" aria-hidden="true" />
                </motion.button>
                <div className="grid gap-1 md:mt-4">
                  <h3 className="type-callout font-medium text-foreground">{s.title}</h3>
                  <p className="type-footnote text-muted-foreground">{s.body}</p>
                  <AnimatePresence mode="wait">
                    <motion.p
                      key={on ? "on" : "off"}
                      className={`type-caption font-mono ${on ? "text-foreground" : "text-muted-foreground/60"}`}
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
                      {on ? s.meta : content.waiting}
                    </motion.p>
                  </AnimatePresence>
                </div>
              </li>
            );
          })}
        </motion.ol>
      </div>
    </section>
  );
}

export function Faq({
  content,
  headingLevel = "h2",
}: {
  content: HomeContent["faq"];
  headingLevel?: "h1" | "h2";
}) {
  const Heading = headingLevel;
  const { reducedMotion } = useAccessibilityPrefs();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section
      id="sss"
      className="mx-auto grid max-w-6xl scroll-mt-24 gap-12 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:py-28"
      aria-labelledby="sss-title">
      <Reveal onView>
        <Heading id="sss-title" className="type-title-1">
          {content.title}
        </Heading>
      </Reveal>
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--elev-sm)]">
        {content.items.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q} className="px-5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => {
                  triggerHaptic("selection");
                  setOpenIndex(isOpen ? null : idx);
                }}
                className="tactile type-callout flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <span>{item.q}</span>
                <motion.span
                  animate={{ rotate: isOpen ? 45 : 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                  className="shrink-0 text-muted-foreground text-xl leading-none"
                  aria-hidden="true">
                  +
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                    className="overflow-hidden">
                    <p className="type-body max-w-[56ch] pb-4 text-muted-foreground">{item.a}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Closing({
  content,
  pricingHref,
  ctaHref,
}: {
  content: HomeContent["cta"];
  pricingHref: string;
  ctaHref: string;
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  return (
    <section className="relative overflow-hidden border-border border-t" aria-labelledby="son-title">
      <div className="mx-auto grid max-w-6xl justify-items-center gap-8 px-4 pt-28 pb-10 text-center sm:px-6">
        <Reveal onView>
          <h2 id="son-title" className="type-title-1 sm:text-6xl">
            {content.title}
          </h2>
        </Reveal>
        <Reveal onView delay={0.05}>
          <p className="type-body text-muted-foreground sm:text-lg">{content.body}</p>
        </Reveal>
        <Reveal onView delay={0.1} className="flex flex-wrap justify-center gap-2.5">
          <a href={ctaHref} onClick={() => triggerHaptic("selection")} className={primaryButtonClass}>
            {content.button}
            <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </a>
          <a href={pricingHref} onClick={() => triggerHaptic("selection")} className={outlineButtonClass}>
            {content.secondary}
          </a>
        </Reveal>
        <motion.div
          aria-hidden="true"
          className="mt-16 select-none font-semibold text-[22vw] text-border leading-[0.8] tracking-[-0.07em] lg:text-[260px]"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 36 }}
          whileInView={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}>
          rOndevu
        </motion.div>
      </div>
    </section>
  );
}
