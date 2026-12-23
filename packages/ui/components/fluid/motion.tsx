"use client";

import { animate, domMax, LazyMotion, MotionConfig, m, useInView, useMotionValue } from "framer-motion";
import * as React from "react";
import { REDUCED_TRANSITION, SPRINGS, useAccessibilityPrefs } from "../../lib/fluid-motion";

/**
 * Root Apple Design Motion configuration (§4, §14.1).
 * Provides LazyMotion features (domMax for layoutId springs) for `m.*` fluid components,
 * enforces critically damped default springs, and honors OS reduced-motion preference.
 */
export function MotionProvider({
  children,
  strict = false,
}: {
  children: React.ReactNode;
  strict?: boolean;
}) {
  return (
    <LazyMotion features={domMax} strict={strict}>
      <MotionConfig reducedMotion="user" transition={SPRINGS.default}>
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}

/**
 * Materializes children in once using critically damped springs.
 * Degrades to a crisp opacity cross-fade under prefers-reduced-motion (§14).
 */
export function Reveal({
  children,
  delay = 0,
  y = 14,
  className,
  onView = false,
  margin = "-24px",
}: {
  children: React.ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  onView?: boolean;
  margin?: string;
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  const hidden = reducedMotion ? { opacity: 0 } : { opacity: 0, y, filter: "blur(6px)" };
  const shown = reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" };
  const transition = reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay };

  if (onView) {
    return (
      <m.div
        className={className}
        initial={hidden}
        whileInView={shown}
        viewport={{ once: true, margin, amount: "some" }}
        transition={transition}>
        {children}
      </m.div>
    );
  }

  return (
    <m.div className={className} initial={hidden} animate={shown} transition={transition}>
      {children}
    </m.div>
  );
}

/**
 * Splits a headline into words that materialize smoothly with critically damped springs.
 */
export function WordsIn({
  text,
  className,
  delay = 0,
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  const words = text.split(" ");
  if (reducedMotion) {
    return <span className={className}>{text}</span>;
  }
  return (
    <span className={className}>
      {words.map((w, i) => (
        <m.span
          key={`${w}-${i}`}
          className="inline-block whitespace-pre"
          initial={{ opacity: 0, y: "0.28em", filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ ...SPRINGS.reposition, delay: delay + i * 0.045 }}>
          {w + (i < words.length - 1 ? " " : "")}
        </m.span>
      ))}
    </span>
  );
}

/** Counts smoothly to a numeric value using an interruptible critically damped spring. */
export function CountUp({
  to,
  format = (v: number) => String(v),
  className,
}: {
  to: number;
  format?: (v: number) => string;
  className?: string;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const { reducedMotion } = useAccessibilityPrefs();
  const mv = useMotionValue(reducedMotion ? to : 0);
  const [displayText, setDisplayText] = React.useState(() => format(reducedMotion ? to : 0));

  React.useEffect(() => {
    const unsub = mv.on("change", (latest) => {
      setDisplayText(format(Math.round(latest)));
    });
    return unsub;
  }, [mv, format]);

  React.useEffect(() => {
    if (!inView) return;
    if (reducedMotion) {
      mv.set(to);
      setDisplayText(format(Math.round(to)));
      return;
    }
    const ctrl = animate(mv, to, SPRINGS.reposition);
    return () => ctrl.stop();
  }, [inView, mv, to, reducedMotion, format]);

  return (
    <span ref={ref} className={className}>
      {displayText}
    </span>
  );
}
