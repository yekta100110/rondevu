"use client";

import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, m } from "framer-motion";
import { ArrowRightIcon, MessageCircleIcon } from "lucide-react";
import { useState } from "react";
import type { HomeContent } from "../home-content";
import { outlineButtonClass, primaryButtonClass } from "./MarketingHeader";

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
    <section id="sss" className="border-[var(--hairline)] border-t" aria-labelledby="sss-title">
      <div className="mx-auto grid max-w-6xl scroll-mt-24 gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.4fr)] lg:gap-14 lg:py-28">
        <Reveal onView>
          <Heading id="sss-title" className="type-title-1 text-foreground">
            {content.title}
          </Heading>
        </Reveal>
        <div className="divide-y divide-[var(--hairline)] overflow-hidden rounded-2xl border border-[var(--hairline)] bg-card">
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
                  <m.span
                    animate={{ rotate: isOpen ? 45 : 0 }}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                    className="shrink-0 text-muted-foreground text-xl leading-none"
                    aria-hidden="true">
                    +
                  </m.span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <m.div
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      animate={reducedMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
                      exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                      className="overflow-hidden">
                      <p className="type-body text-pretty max-w-[58ch] pb-4 text-muted-foreground">
                        {item.a}
                      </p>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function ClosingBand({
  content,
  ctaHref,
  whatsappNumber = "905521191987",
}: {
  content: HomeContent["closing"];
  ctaHref: string;
  whatsappNumber?: string;
}) {
  const cleanWhatsapp = whatsappNumber.replace(/[^\d]/g, "") || "905521191987";

  return (
    <section className="border-[var(--hairline)] border-t" aria-labelledby="son-title">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-20 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:py-24">
        <Reveal onView className="grid max-w-2xl gap-3">
          <h2 id="son-title" className="type-title-1 text-balance text-foreground">
            {content.title}
          </h2>
          <p className="type-body text-pretty text-muted-foreground sm:text-lg">{content.body}</p>
        </Reveal>

        <Reveal onView delay={0.06} className="flex flex-wrap items-center gap-3">
          <a
            href={ctaHref}
            onClick={() => triggerHaptic("selection")}
            className={`${primaryButtonClass} h-11 px-5`}>
            {content.primary}
            <ArrowRightIcon
              className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </a>
          <a
            href={`https://wa.me/${cleanWhatsapp}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => triggerHaptic("selection")}
            className={`${outlineButtonClass} h-11 px-5`}>
            <MessageCircleIcon className="size-4" aria-hidden="true" />
            {content.whatsappCta}
          </a>
        </Reveal>
      </div>
    </section>
  );
}
