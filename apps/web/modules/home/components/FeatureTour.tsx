"use client";

import { finalAmount, formatLira } from "@rondevu/lib/displayPrice";
import { AnimatePresence, LayoutGroup, motion, useInView } from "framer-motion";
import {
  CalendarDaysIcon,
  CheckIcon,
  ClockIcon,
  CodeIcon,
  FlagIcon,
  MapPinIcon,
  MinusIcon,
  PlusIcon,
  RepeatIcon,
  TagIcon,
  VideoIcon,
} from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { FeatureChapter, FeatureTour as FeatureTourContent } from "../home-content";
import { StatusBadge } from "./HomePreview";
import { ease, Reveal, usePrefersReducedMotion } from "./motion";

type Locale = "tr" | "en";
const spring = { type: "spring", stiffness: 500, damping: 38 } as const;
const sectionTitle = "text-balance font-semibold text-4xl tracking-[-0.04em] sm:text-5xl";
const chapterTitle = "text-balance font-semibold text-3xl tracking-[-0.04em] sm:text-4xl";

/** Steps a scene forward once it scrolls into view; reduced motion jumps straight to the end. */
function useStaged(ref: RefObject<HTMLElement | null>, stages: number, stepMs = 750) {
  const inView = useInView(ref as RefObject<Element>, { once: true, margin: "-120px" });
  const reduced = usePrefersReducedMotion();
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!inView) return;
    if (reduced) {
      setStage(stages);
      return;
    }
    let i = 0;
    const id = setInterval(() => {
      i += 1;
      setStage(i);
      if (i >= stages) clearInterval(id);
    }, stepMs);
    return () => clearInterval(id);
  }, [inView, reduced, stages, stepMs]);
  return stage;
}

function Frame({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
      <div className="flex items-center justify-between gap-3 border-border border-b px-4 py-3">
        <span className="font-medium text-sm">{title}</span>
        {meta && <span className="truncate font-mono text-muted-foreground text-xs">{meta}</span>}
      </div>
      <div className="grid gap-4 p-4 sm:p-5">{children}</div>
    </div>
  );
}

function Segmented<T extends string | number>({
  id,
  value,
  options,
  onChange,
  label,
  format = (v) => String(v),
}: {
  id: string;
  value: T;
  options: readonly T[];
  onChange: (v: T) => void;
  label: string;
  format?: (v: T) => string;
}) {
  return (
    <LayoutGroup id={id}>
      <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-border p-0.5">
        {options.map((o) => (
          <button
            key={String(o)}
            type="button"
            role="radio"
            aria-checked={o === value}
            onClick={() => onChange(o)}
            className={`relative inline-flex h-7 min-w-9 items-center justify-center rounded-md px-2.5 font-mono text-xs tabular-nums transition-colors duration-150 ${
              o === value ? "text-background" : "text-muted-foreground hover:text-foreground"
            }`}>
            {o === value && (
              <motion.span layoutId={`${id}-pill`} className="absolute inset-0 rounded-md bg-foreground" transition={spring} />
            )}
            <span className="relative">{format(o)}</span>
          </button>
        ))}
      </div>
    </LayoutGroup>
  );
}

function Chapter({
  id,
  chapter,
  flip = false,
  children,
}: {
  id: string;
  chapter: FeatureChapter;
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="border-border border-t">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:min-h-[80vh] lg:grid-cols-2 lg:gap-16 lg:py-24">
        <Reveal onView className={`grid content-center gap-5 ${flip ? "lg:order-2" : ""}`}>
          <h3 id={`${id}-title`} className={chapterTitle}>
            {chapter.title}
          </h3>
          <p className="max-w-[48ch] text-lg text-muted-foreground">{chapter.body}</p>
          <ul className="grid gap-2.5 border-border border-t pt-5 text-sm">
            {chapter.points.map((point) => (
              <li key={point} className="flex gap-2.5">
                <CheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal onView delay={0.1} className={flip ? "lg:order-1" : ""}>
          {/* Sample interface built from the real panel; it never reads account data. */}
          <div role="group" aria-label={chapter.title}>
            {children}
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function SeriesScene({ content, locale }: { content: FeatureTourContent["series"]["ui"]; locale: Locale }) {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useStaged(ref, 8, 420);
  const [every, setEvery] = useState<1 | 2>(1);
  const [count, setCount] = useState(12);
  const dates = useMemo(() => {
    const base = Date.UTC(2026, 11, 1, 18, 0);
    return Array.from({ length: 4 }, (_, i) =>
      new Date(base + i * every * 7 * 86400000).toLocaleDateString(locale === "tr" ? "tr-TR" : "en-GB", {
        weekday: "short",
        day: "numeric",
        month: "short",
        timeZone: "UTC",
      })
    );
  }, [every, locale]);
  const booked = Math.min(5, Math.max(0, stage - 3));

  return (
    <div ref={ref} className="grid gap-4">
      <Frame title={content.tab} meta="18:00 · 50 dk">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-medium text-sm">
            <RepeatIcon className="size-4" />
            {content.toggle}
          </span>
          <span className="relative h-5 w-9 rounded-full bg-foreground">
            <span className="absolute top-0.5 right-0.5 size-4 rounded-full bg-background" />
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">{content.every}</span>
          <Segmented id="series-every" value={every} options={[1, 2] as const} onChange={setEvery} label={content.every} />
          <span className="text-muted-foreground">{content.weeks},</span>
          <span className="text-muted-foreground">{content.upTo}</span>
          <span className="inline-flex items-center rounded-lg border border-border">
            <button
              type="button"
              onClick={() => setCount((c) => Math.max(4, c - 1))}
              className="grid size-7 place-items-center text-muted-foreground hover:text-foreground"
              aria-label={`${content.sessions} −`}>
              <MinusIcon className="size-3.5" />
            </button>
            <span className="w-7 text-center font-mono text-xs tabular-nums">{count}</span>
            <button
              type="button"
              onClick={() => setCount((c) => Math.min(24, c + 1))}
              className="grid size-7 place-items-center text-muted-foreground hover:text-foreground"
              aria-label={`${content.sessions} +`}>
              <PlusIcon className="size-3.5" />
            </button>
          </span>
          <span className="text-muted-foreground">{content.sessions}</span>
        </div>
        <ol className="divide-y divide-border rounded-lg border border-border">
          {dates.map((date, i) => (
            <li key={`${every}-${date}`} className="flex items-center gap-3 px-3 py-2 text-sm">
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className="flex-1" suppressHydrationWarning>
                {date}
              </span>
              <span className="font-mono text-muted-foreground text-xs tabular-nums">18:00</span>
              <span className="w-12 text-right">
                <AnimatePresence>
                  {stage > i && (
                    <motion.span
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.3, ease }}
                      className="inline-flex h-5 items-center gap-1 rounded-md border border-border px-1.5 font-mono text-[11px]">
                      <CheckIcon className="size-3" />
                      {content.reminder}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            </li>
          ))}
          <li className="px-3 py-2 font-mono text-muted-foreground text-xs tabular-nums">
            + {count - dates.length} {content.more}
          </li>
        </ol>
      </Frame>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium text-sm">{content.group}</p>
          <p className="text-muted-foreground text-xs">{content.groupWhen}</p>
        </div>
        <div className="flex gap-1" title={content.seatsTotal}>
          {Array.from({ length: 8 }, (_, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed seat positions
              key={i}
              className={`size-2.5 rounded-full border transition-colors duration-300 ${
                i < booked ? "border-foreground bg-foreground" : "border-border"
              }`}
            />
          ))}
        </div>
        <span className="font-mono text-xs tabular-nums">
          {8 - booked} {content.seatsLeft}
        </span>
      </div>
    </div>
  );
}

const CAL_SLOTS = ["10:00", "11:00", "13:00", "14:00", "15:00", "16:00"];

function CalendarScene({ content }: { content: FeatureTourContent["calendar"]["ui"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useStaged(ref, 3, 900);
  return (
    <div ref={ref} className="grid gap-4">
      <Frame title={content.day} meta={content.source}>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <ul className="grid gap-1.5">
            {CAL_SLOTS.map((slot) => {
              const busy = slot === "14:00" && stage >= 2;
              const booked = slot === "11:00" && stage >= 3;
              return (
                <li
                  key={slot}
                  className={`flex h-9 items-center justify-between rounded-lg border px-3 text-sm transition-colors duration-300 ${
                    booked
                      ? "border-foreground bg-foreground text-background"
                      : busy
                        ? "border-border border-dashed text-muted-foreground"
                        : "border-border"
                  }`}>
                  <span className={`font-mono tabular-nums ${busy ? "line-through" : ""}`}>{slot}</span>
                  <span className="font-mono text-[11px]">
                    {booked ? content.booked : busy ? content.busy : content.open}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="relative min-h-40 rounded-lg border border-border bg-[repeating-linear-gradient(0deg,transparent_0_35px,var(--border)_35px_36px)]">
            <AnimatePresence>
              {stage >= 1 && (
                <motion.div
                  initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.5, ease }}
                  className="absolute inset-x-2 top-[48%] grid h-[30%] content-center gap-0.5 rounded-md border border-foreground/40 bg-accent px-2.5">
                  <span className="truncate font-medium text-xs">{content.privateEvent}</span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">13:45 – 15:00</span>
                </motion.div>
              )}
            </AnimatePresence>
            <span className="absolute top-2 left-2.5 inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
              <CalendarDaysIcon className="size-3" />
              {content.source}
            </span>
          </div>
        </div>
      </Frame>
      <AnimatePresence>
        {stage >= 3 && (
          <motion.div
            initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={{ duration: 0.5, ease }}
            className="grid gap-3 rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium text-sm">{content.booked}</p>
                <p className="text-muted-foreground text-xs">{content.bookedWho}</p>
              </div>
              <StatusBadge status="confirmed" label={content.written} />
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
              <VideoIcon className="size-4 shrink-0" />
              <span className="font-medium">{content.location}</span>
              <span className="truncate font-mono text-muted-foreground text-xs">rondevu.org/video/4f2k</span>
              <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11px]">
                <CheckIcon className="size-3" />
                {content.linkAdded}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ControlScene({ content }: { content: FeatureTourContent["control"]["ui"] }) {
  const [decision, setDecision] = useState<"pending" | "approved" | "declined">("pending");
  return (
    <div className="grid gap-4">
      <Frame title={content.request}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className={`font-medium text-sm ${decision === "declined" ? "text-muted-foreground line-through" : ""}`}>
            {content.requestWho}
          </p>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={decision}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease }}>
              {decision === "declined" ? (
                <span className="inline-flex h-5 items-center gap-1.5 rounded-md border border-border px-1.5 font-mono text-[11px] text-muted-foreground line-through">
                  <span className="size-1.5 rounded-full bg-muted-foreground/50" />
                  {content.declined}
                </span>
              ) : (
                <StatusBadge
                  status={decision === "approved" ? "confirmed" : "pending"}
                  label={decision === "approved" ? content.approved : content.pending}
                />
              )}
            </motion.span>
          </AnimatePresence>
        </div>
        <div className="flex flex-wrap gap-2">
          {decision === "pending" ? (
            <>
              <button
                type="button"
                onClick={() => setDecision("approved")}
                className="inline-flex h-8 items-center rounded-md bg-primary px-3 font-medium text-primary-foreground text-xs transition-transform duration-150 active:scale-[.97]">
                {content.approve}
              </button>
              <button
                type="button"
                onClick={() => setDecision("declined")}
                className="inline-flex h-8 items-center rounded-md border border-border px-3 font-medium text-xs transition-[background-color,transform] duration-150 hover:bg-accent active:scale-[.97]">
                {content.decline}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setDecision("pending")}
              className="inline-flex h-8 items-center rounded-md border border-border px-3 font-medium text-xs transition-colors duration-150 hover:bg-accent">
              {content.undo}
            </button>
          )}
        </div>
      </Frame>
      <Frame title={content.rulesTitle}>
        <dl className="grid divide-y divide-border text-sm">
          {content.rules.map((rule) => (
            <div key={rule.label} className="flex items-center justify-between gap-4 py-2 first:pt-0 last:pb-0">
              <dt className="text-muted-foreground">{rule.label}</dt>
              <dd className="font-mono text-xs tabular-nums">{rule.value}</dd>
            </div>
          ))}
        </dl>
      </Frame>
    </div>
  );
}

const OTP = "482913";

function ClientScene({ content }: { content: FeatureTourContent["client"]["ui"] }) {
  const ref = useRef<HTMLDivElement>(null);
  const stage = useStaged(ref, OTP.length + 1, 260);
  const [rows, setRows] = useState(content.rows);
  const verified = stage > OTP.length;
  const toggleNoShow = (client: string) =>
    setRows((list) => list.map((r) => (r.client === client ? { ...r, noShows: r.noShows + 1 } : r)));

  return (
    <div ref={ref} className="grid gap-4">
      <Frame title={content.phone} meta={content.codeSent}>
        <div className="flex h-10 items-center rounded-lg border border-border px-3 font-mono text-sm tabular-nums">
          {content.phoneValue}
        </div>
        <div className="grid gap-2">
          <span className="text-muted-foreground text-xs">{content.code}</span>
          <div className="flex gap-1.5">
            {OTP.split("").map((digit, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed code positions
                key={i}
                className={`grid size-10 place-items-center rounded-lg border font-mono text-base tabular-nums transition-colors duration-200 ${
                  stage > i ? "border-foreground" : "border-border"
                }`}>
                <AnimatePresence>
                  {stage > i && (
                    <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
                      {digit}
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
            ))}
          </div>
        </div>
        <p
          className={`inline-flex items-center gap-1.5 text-sm transition-opacity duration-300 ${
            verified ? "opacity-100" : "opacity-0"
          }`}>
          <CheckIcon className="size-4" />
          {content.verified}
        </p>
      </Frame>
      <div className="grid gap-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
          <span>{content.smsFrom} · SMS</span>
          <span className="tabular-nums">{content.sms.length}/160</span>
        </div>
        <p className="rounded-lg bg-muted px-3 py-2.5 text-sm">{content.sms}</p>
      </div>
      <Frame title={content.bookingsTitle}>
        <ul className="grid divide-y divide-border">
          {rows.map((row) => (
            <li key={row.client} className="flex flex-wrap items-center gap-2 py-2 first:pt-0 last:pb-0">
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-medium">{row.client}</span>
                <span className="ml-2 font-mono text-muted-foreground text-xs tabular-nums">{row.time}</span>
              </span>
              <button
                type="button"
                onClick={() => toggleNoShow(row.client)}
                className={`inline-flex h-6 items-center gap-1 rounded-md border px-1.5 font-mono text-[11px] tabular-nums transition-colors duration-150 ${
                  row.noShows > 0 ? "border-foreground" : "border-border text-muted-foreground hover:text-foreground"
                }`}>
                {content.noShow}
                {row.noShows > 0 && ` (${row.noShows})`}
              </button>
              <span className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-muted-foreground text-xs">
                <FlagIcon className="size-3" />
                {content.report}
              </span>
            </li>
          ))}
        </ul>
      </Frame>
    </div>
  );
}

const DURATIONS = [30, 45, 60] as const;
const LIST_PRICE: Record<(typeof DURATIONS)[number], number> = { 30: 600, 45: 900, 60: 1150 };

function PageScene({ content, locale }: { content: FeatureTourContent["page"]["ui"]; locale: Locale }) {
  const [duration, setDuration] = useState<(typeof DURATIONS)[number]>(45);
  const numberLocale = locale === "tr" ? "tr-TR" : "en-US";
  const price = { amount: LIST_PRICE[duration], currency: "TRY" as const, discount: { kind: "percent" as const, value: 15 } };
  const final = finalAmount(price);
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-foreground bg-card p-4 sm:p-5">
        <div className="flex items-start justify-between gap-4">
          <span className="font-medium">{content.service}</span>
          <span className="flex items-baseline gap-2">
            <s className="font-mono text-muted-foreground text-xs tabular-nums">{formatLira(price.amount, numberLocale)}</s>
            <span className="relative inline-flex overflow-hidden font-medium font-mono text-sm tabular-nums">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={final}
                  initial={{ y: "100%", opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: "-100%", opacity: 0 }}
                  transition={{ duration: 0.3, ease }}>
                  {formatLira(final, numberLocale)}
                </motion.span>
              </AnimatePresence>
            </span>
          </span>
        </div>
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-sm">
          <span className="inline-flex items-center gap-1">
            <ClockIcon className="size-3.5" />
            {duration} {content.minutes}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPinIcon className="size-3.5" />
            {content.where}
          </span>
        </span>
        <span className="inline-flex w-fit items-center gap-1 rounded bg-muted px-1.5 py-1 font-mono text-[10px] leading-none">
          <TagIcon className="size-3" />
          {content.discount} · {content.until}
        </span>
      </div>
      <Frame title={content.duration}>
        <Segmented
          id="page-duration"
          value={duration}
          options={DURATIONS}
          onChange={setDuration}
          label={content.duration}
          format={(v) => `${v} ${content.minutes}`}
        />
        <div className="grid gap-1.5">
          <span className="font-medium text-sm">{content.question}</span>
          <span className="flex h-10 items-center rounded-lg border border-border px-3 text-muted-foreground text-sm">
            {content.answer}
          </span>
        </div>
      </Frame>
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <CodeIcon className="size-4 shrink-0" />
        <span className="font-medium text-sm">{content.embed}</span>
        <code className="ml-auto truncate font-mono text-[11px] text-muted-foreground">
          {'<script src="…/embed/embed.js">'}
        </code>
      </div>
    </div>
  );
}

function TeamScene({ content }: { content: FeatureTourContent["team"]["ui"] }) {
  const [choice, setChoice] = useState<string>("any");
  const assigned = choice === "any" ? content.staff[0] : content.staff.find((s) => s.name === choice);
  const options = [{ name: "any", initials: "", role: content.anyHint }, ...content.staff];
  return (
    <div className="grid gap-4">
      <Frame title={content.step} meta={content.when}>
        <LayoutGroup id="team-choice">
          <div role="radiogroup" aria-label={content.step} className="grid gap-2">
            {options.map((option) => {
              const on = option.name === choice;
              const isAny = option.name === "any";
              return (
                <button
                  key={option.name}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setChoice(option.name)}
                  className={`relative flex items-center gap-3 rounded-lg border p-3 text-left transition-colors duration-150 ${
                    on ? "border-foreground" : "border-border hover:border-foreground/30"
                  }`}>
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-full border font-medium text-xs ${
                      isAny ? "border-border border-dashed text-muted-foreground" : "border-border bg-muted"
                    }`}>
                    {isAny ? "?" : option.initials}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="truncate font-medium text-sm">{isAny ? content.any : option.name}</span>
                    <span className="truncate text-muted-foreground text-xs">{option.role}</span>
                  </span>
                  {on && (
                    <motion.span
                      layoutId="team-check"
                      transition={spring}
                      className="ml-auto grid size-4 place-items-center rounded-full bg-foreground text-background">
                      <CheckIcon className="size-3" />
                    </motion.span>
                  )}
                </button>
              );
            })}
          </div>
        </LayoutGroup>
      </Frame>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
        <span className="text-muted-foreground">{content.assigned}</span>
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={assigned?.name}
            initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
            transition={{ duration: 0.3, ease }}
            className="font-medium">
            {assigned?.name}
            <span className="ml-2 font-mono text-muted-foreground text-xs tabular-nums">{content.when}</span>
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}

export function FeatureTour({ content, locale }: { content: FeatureTourContent; locale: Locale }) {
  return (
    <div id="ozellikler" className="scroll-mt-16">
      <div className="mx-auto max-w-6xl px-4 pt-24 pb-4 sm:px-6">
        <Reveal onView className="grid max-w-2xl gap-4">
          <h2 className={sectionTitle}>{content.title}</h2>
          <p className="text-lg text-muted-foreground">{content.subtitle}</p>
        </Reveal>
      </div>
      <Chapter id="ozellik-seri" chapter={content.series}>
        <SeriesScene content={content.series.ui} locale={locale} />
      </Chapter>
      <Chapter id="ozellik-takvim" chapter={content.calendar} flip>
        <CalendarScene content={content.calendar.ui} />
      </Chapter>
      <Chapter id="ozellik-kontrol" chapter={content.control}>
        <ControlScene content={content.control.ui} />
      </Chapter>
      <Chapter id="ozellik-danisan" chapter={content.client} flip>
        <ClientScene content={content.client.ui} />
      </Chapter>
      <Chapter id="ozellik-sayfa" chapter={content.page}>
        <PageScene content={content.page.ui} locale={locale} />
      </Chapter>
      <Chapter id="ozellik-ekip" chapter={content.team} flip>
        <TeamScene content={content.team.ui} />
      </Chapter>
    </div>
  );
}
