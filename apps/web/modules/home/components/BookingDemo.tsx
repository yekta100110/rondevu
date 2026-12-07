"use client";

import type { DisplayPrice } from "@rondevu/lib/displayPrice";
import { finalAmount, formatLira, isDiscountActive } from "@rondevu/lib/displayPrice";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  ClockIcon,
  MapPinIcon,
  SmartphoneIcon,
} from "lucide-react";
import type { CSSProperties, FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HomeContent } from "../home-content";
import { fmtMinutes } from "./HomePreview";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "./motion";

/** Dark-first high-contrast brand accent for the homepage booking demo. */
const DEMO_BRAND = "#F4F4F2";

/** Sample prices in the same shape as EventType.metadata.displayPrice, so the demo renders like the real page. */
const DEMO_PRICES: Record<string, DisplayPrice> = {
  cilt: { amount: 1200, currency: "TRY", discount: { kind: "percent", value: 25 } },
  kas: { amount: 450, currency: "TRY" },
  danisma: { amount: 0, currency: "TRY" },
};

const DEMO_COPY = {
  tr: {
    bio: "Cilt bakımı ve kaş tasarımı. Randevunuzu seçin, onay ve hatırlatma mesajı zamanında gelsin.",
    firstFree: "İlk uygun",
    tomorrow: "Yarın",
    free: "Ücretsiz",
    percentOff: (v: number) => `%${v} indirim`,
    sendCode: "Kod gönder",
    codeSent: (phone: string) => `${phone} numarasına 6 haneli onay kodu gönderdik.`,
    codeHint: "Örnek akış: herhangi 6 rakam yazın.",
    codeLabel: "Onay kodu",
    changeNumber: "Numarayı değiştir",
    fee: "Ücret",
    payAtVenue: "Ödeme işletmede yapılır.",
    builtWith: "rOndevu ile oluşturuldu",
    weekdays: ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"],
    timezoneTag: "TR · 24s",
  },
  en: {
    bio: "Facial care and brow design. Pick a time and receive timely reminders.",
    firstFree: "First free",
    tomorrow: "Tomorrow",
    free: "Free",
    percentOff: (v: number) => `${v}% off`,
    sendCode: "Send code",
    codeSent: (phone: string) => `We sent a 6-digit code to ${phone}.`,
    codeHint: "Sample flow: type any 6 digits.",
    codeLabel: "Verification code",
    changeNumber: "Change number",
    fee: "Price",
    payAtVenue: "You pay at the business.",
    builtWith: "Made with rOndevu",
    weekdays: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"],
    timezoneTag: "TRT · 24h",
  },
} as const;

const BASE_SLOTS = [540, 585, 630, 675, 780, 825, 870, 915, 960, 1050, 1095];
const CLOSE = 1170;
const PHONE_RE = /^(\+?90)?0?5\d{9}$/;

/** Deterministic fake availability so the demo looks lived-in without touching real data. */
function slotsFor(date: Date, duration: number, now: Date) {
  if (date.getDay() === 0) return [];
  const isToday = date.toDateString() === now.toDateString();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const seed = date.getDate() + date.getMonth() * 31;
  return BASE_SLOTS.filter((m, j) => {
    if (m + duration > CLOSE) return false;
    if (isToday) return m > nowMin + 30;
    return (seed * 5 + j * 3) % 4 !== 0;
  });
}

function buildCalendarDays(today: Date) {
  const dayOfWeek = (today.getDay() + 6) % 7;
  const start = new Date(today);
  start.setDate(today.getDate() - dayOfWeek);
  const grid: Date[] = [];
  for (let i = 0; i < 21; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    grid.push(d);
  }
  return grid;
}

function formatMonthHeading(date: Date, dateLocale: string) {
  const formatted = date.toLocaleDateString(dateLocale, { month: "long", year: "numeric" });
  return formatted.charAt(0).toLocaleUpperCase(dateLocale) + formatted.slice(1);
}

const pill = SPRINGS.snappy;
const brandButtonClass =
  "tactile group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#F4F4F2] px-4 type-callout font-medium text-[#121214] transition-[background-color] duration-150 hover:bg-white disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F4F2]";
const ghostButtonClass =
  "tactile inline-flex h-10 items-center gap-2 rounded-lg px-3 font-medium text-sm text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#F4F4F2]";
const darkOutlineButtonClass =
  "tactile inline-flex h-10 items-center justify-center rounded-xl border border-white/[0.14] bg-white/[0.03] px-4 font-medium text-sm text-[#F4F4F2] transition-colors hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F4F4F2]";
const inputClass =
  "h-10 w-full rounded-lg border border-white/[0.12] bg-[#121214] px-3 text-sm text-[#F4F4F2] outline-none transition-[border-color,box-shadow] placeholder:text-[#71717A] focus-visible:border-[#F4F4F2] focus-visible:ring-2 focus-visible:ring-white/15 aria-invalid:border-red-500 disabled:bg-white/[0.04] disabled:text-[#A1A1AA]";

type Copy = (typeof DEMO_COPY)["tr" | "en"];

function Stepper({ steps, step }: { steps: string[]; step: number }) {
  const { reducedMotion } = useAccessibilityPrefs();
  return (
    <ol className="flex items-center gap-2 text-sm">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
          <span
            className={`relative grid size-6 place-items-center rounded-full border font-sans text-[11px] font-medium tnum transition-colors duration-300 ${
              i === step
                ? "border-[#F4F4F2] text-[#121214]"
                : i < step
                  ? "border-white/40 text-[#F4F4F2]"
                  : "border-white/[0.16] text-[#A1A1AA]"
            }`}>
            {i === step && (
              <motion.span
                layoutId="demo-step"
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="absolute inset-0 rounded-full bg-[#F4F4F2]"
              />
            )}
            <span className="relative">{i < step ? <CheckIcon className="size-3" /> : i + 1}</span>
          </span>
          <span
            className={`hidden sm:inline ${i === step ? "font-medium text-[#F4F4F2]" : "text-[#A1A1AA]"}`}>
            {s}
          </span>
          {i < steps.length - 1 && (
            <span className="relative h-px w-5 overflow-hidden bg-white/[0.10] sm:w-8">
              <motion.span
                className="absolute inset-0 origin-left bg-[#F4F4F2]"
                animate={{ scaleX: i < step ? 1 : 0 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
              />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function DemoPrice({ price, copy, locale }: { price: DisplayPrice; copy: Copy; locale: string }) {
  if (price.amount === 0)
    return <span className="shrink-0 font-sans text-sm font-medium tnum text-[#F4F4F2]">{copy.free}</span>;
  const active = isDiscountActive(price);
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
      {active && <s className="font-sans text-[#A1A1AA] text-xs tnum">{formatLira(price.amount, locale)}</s>}
      <span className="font-sans font-semibold text-sm tnum text-[#F4F4F2]">
        {formatLira(finalAmount(price), locale)}
      </span>
    </span>
  );
}

function DemoDiscount({
  price,
  copy,
  className = "",
}: {
  price: DisplayPrice;
  copy: Copy;
  className?: string;
}) {
  if (!price.discount || !isDiscountActive(price) || price.discount.kind !== "percent") return null;
  return (
    <span
      className={`inline-flex w-fit rounded-md bg-emerald-500/12 px-1.5 py-1 font-sans text-[11px] font-medium text-emerald-300 leading-none tnum ring-1 ring-inset ring-emerald-500/25 ${className}`}>
      {copy.percentOff(price.discount.value)}
    </span>
  );
}

function DemoOtp({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [focus, setFocus] = useState(false);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the real input inside receives keyboard focus
    // biome-ignore lint/a11y/noStaticElementInteractions: click only forwards focus to the input
    <div className="relative w-fit" onClick={() => ref.current?.focus()}>
      <input
        ref={ref}
        aria-label={label}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={value}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        className="absolute inset-0 opacity-0"
      />
      <div className="flex gap-2" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => {
          const active = focus && i === Math.min(value.length, 5);
          return (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: fixed six cells
              key={i}
              className={`grid h-11 w-9 place-items-center rounded-lg border bg-[#121214] font-mono text-lg text-[#F4F4F2] tnum transition-colors ${
                active ? "border-[#F4F4F2] shadow-[0_0_0_1px_#F4F4F2]" : "border-white/[0.12]"
              }`}>
              {value[i] ? (
                <motion.span initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  {value[i]}
                </motion.span>
              ) : active ? (
                <span className="h-5 w-px animate-pulse bg-[#F4F4F2]" />
              ) : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function BookingDemo({ content, locale }: { content: HomeContent["booking"]; locale: "tr" | "en" }) {
  const dateLocale = locale === "tr" ? "tr-TR" : "en-GB";
  const copy = DEMO_COPY[locale];
  const { reducedMotion } = useAccessibilityPrefs();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [serviceId, setServiceId] = useState(content.services[0].id);
  const [calendarDays, setCalendarDays] = useState<Date[]>([]);
  const [todayStart, setTodayStart] = useState<Date | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const [day, setDay] = useState<Date | null>(null);
  const [time, setTime] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);

  const goStep = (next: number) => {
    triggerHaptic("selection");
    setDirection(next >= step ? 1 : -1);
    setStep(next);
  };

  useEffect(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const grid = buildCalendarDays(today);
    const currentNow = new Date();
    setTodayStart(today);
    setNow(currentNow);
    setCalendarDays(grid);
    const firstAvailable = grid.find(
      (d) =>
        d >= today && d.getDay() !== 0 && slotsFor(d, content.services[0].duration, currentNow).length > 0
    );
    setDay(firstAvailable ?? grid.find((d) => d >= today && d.getDay() !== 0) ?? today);
  }, [content.services]);

  const service = content.services.find((s) => s.id === serviceId) ?? content.services[0];
  const priceOf = (id: string): DisplayPrice => DEMO_PRICES[id] ?? { amount: 0, currency: "TRY" };
  const slots = useMemo(
    () => (day && now ? slotsFor(day, service.duration, now) : []),
    [day, now, service.duration]
  );
  const firstFree = useMemo(() => {
    if (!now || !todayStart) return null;
    const tomorrow = new Date(todayStart);
    tomorrow.setDate(todayStart.getDate() + 1);
    const target = tomorrow.getDay() === 0 ? new Date(todayStart.getTime() + 2 * 86_400_000) : tomorrow;
    const first = slotsFor(target, service.duration, now)[0];
    return first === undefined ? null : `${copy.tomorrow} ${fmtMinutes(first)}`;
  }, [now, todayStart, service.duration, copy.tomorrow]);

  const monthHeading = useMemo(() => {
    const refDate = day ?? todayStart;
    return refDate ? formatMonthHeading(refDate, dateLocale) : "";
  }, [day, todayStart, dateLocale]);

  const phoneBad = !PHONE_RE.test(phone.replace(/[\s()-]/g, ""));
  const nameBad = name.trim().length < 2;
  const when =
    day && time !== null
      ? `${day.toLocaleDateString(dateLocale, { day: "numeric", month: "long", weekday: "long" })} · ${fmtMinutes(
          time
        )} – ${fmtMinutes(time + service.duration)}`
      : "";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (phoneBad || nameBad) return;
    if (!codeSent) {
      triggerHaptic("selection");
      setCodeSent(true);
      return;
    }
    if (code.length === 6) {
      triggerHaptic("success");
      setDone(true);
    }
  };

  const reset = () => {
    triggerHaptic("selection");
    setDone(false);
    setDirection(-1);
    setStep(0);
    setTime(null);
    setName("");
    setPhone("");
    setCode("");
    setCodeSent(false);
    setTried(false);
  };

  const servicePrice = priceOf(service.id);
  const paneMotion = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        transition: REDUCED_TRANSITION,
      }
    : {
        initial: { opacity: 0, x: direction * 18, filter: "blur(4px)" },
        animate: { opacity: 1, x: 0, filter: "blur(0px)" },
        exit: { opacity: 0, x: direction * -18, filter: "blur(4px)" },
        transition: SPRINGS.default,
      };

  return (
    <div
      data-demo-surface="dark"
      className="grid w-full gap-5 rounded-[1.5rem] border border-white/[0.09] bg-[#141414] p-3 text-[#F4F4F2] shadow-[inset_0_0.5px_0_oklch(1_0_0/11%),0_28px_80px_-24px_rgba(0,0,0,0.75)] sm:p-4"
      style={
        {
          "--brand": DEMO_BRAND,
          "--brand-fg": "#121214",
          "--brand-ink": "#F4F4F2",
          "--brand-tint": "rgba(244, 244, 242, 0.06)",
        } as CSSProperties
      }>
      <header className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#18181B] shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
        <div
          className="relative h-12 border-white/[0.07] border-b bg-gradient-to-r from-[#1E1E22] via-[#242429] to-[#1A1A1E] sm:h-14"
          aria-hidden="true">
          <div className="absolute inset-0 opacity-[0.16] [background-image:radial-gradient(#F4F4F2_1px,transparent_1px)] [background-size:14px_14px]" />
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#F4F4F2] font-semibold text-base text-[#121214] ring-1 ring-white/15 sm:size-14">
            {content.host.initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-xl text-[#F4F4F2] tracking-tight">{content.host.name}</p>
            <p className="text-[#A1A1AA] text-sm">{content.host.role}</p>
          </div>
          {firstFree && (
            <span className="inline-flex items-center gap-2 self-start rounded-full border border-white/[0.09] bg-white/[0.04] px-3 py-1 font-sans text-xs text-[#F4F4F2] sm:self-center">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full rounded-full bg-[#10B981] opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex size-1.5 rounded-full bg-[#10B981]" />
              </span>
              <span className="text-[#A1A1AA]">{copy.firstFree}:</span>
              <span className="font-medium tnum">{firstFree}</span>
            </span>
          )}
        </div>
        <p className="border-white/[0.07] border-t px-5 py-3 text-[#A1A1AA] text-sm sm:px-6">{copy.bio}</p>
      </header>

      {!done && (
        <div className="px-1">
          <Stepper steps={content.steps} step={step} />
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#18181B] shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div
              key="done"
              className="grid justify-items-start gap-5 p-6 sm:p-8"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, filter: "blur(6px)" }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
              <svg viewBox="0 0 48 48" className="size-12 text-emerald-400" aria-hidden="true">
                <motion.circle
                  cx="24"
                  cy="24"
                  r="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={SPRINGS.reposition}
                  style={{ rotate: -90, transformOrigin: "center" }}
                />
                <motion.path
                  d="M15 24.5l6 6 12-13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ ...SPRINGS.snappy, delay: 0.35 }}
                />
              </svg>
              <div>
                <p className="font-semibold text-2xl text-[#F4F4F2] tracking-tight">{content.doneTitle}</p>
                <p className="text-[#A1A1AA]">{content.doneBody}</p>
              </div>
              <dl className="grid w-full grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-white/[0.08] border-t pt-5 text-sm">
                <dt className="text-[#A1A1AA]">{content.doneService}</dt>
                <dd className="font-medium text-[#F4F4F2]">{service.name}</dd>
                <dt className="text-[#A1A1AA]">{content.doneTime}</dt>
                <dd className="tnum text-[#F4F4F2]">{when}</dd>
                <dt className="text-[#A1A1AA]">{content.doneWhere}</dt>
                <dd className="text-[#F4F4F2]">{service.where}</dd>
                <dt className="text-[#A1A1AA]">{copy.fee}</dt>
                <dd>
                  <span className="inline-flex flex-wrap items-baseline gap-2">
                    <DemoPrice price={servicePrice} copy={copy} locale={dateLocale} />
                    <span className="text-[#A1A1AA] text-xs">{copy.payAtVenue}</span>
                  </span>
                </dd>
              </dl>
              <button type="button" onClick={reset} className={darkOutlineButtonClass}>
                {content.again}
              </button>
            </motion.div>
          ) : step === 0 ? (
            <motion.div key="s0" {...paneMotion} className="grid gap-2.5 p-4 sm:p-6">
              <LayoutGroup>
                {content.services.map((s) => {
                  const on = s.id === serviceId;
                  const price = priceOf(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("selection");
                        setServiceId(s.id);
                        setTime(null);
                      }}
                      aria-pressed={on}
                      className={`tactile relative flex items-center gap-4 rounded-xl border px-4 py-4 text-left transition-[border-color,background-color,box-shadow] duration-200 ${
                        on
                          ? "border-[#F4F4F2] bg-white/[0.06] shadow-[0_0_0_1px_rgba(244,244,242,0.7)]"
                          : "border-white/[0.08] bg-[#121214]/60 hover:border-white/[0.20]"
                      }`}>
                      <span
                        className={`relative grid size-4 shrink-0 place-items-center rounded-full border ${
                          on ? "border-[#F4F4F2]" : "border-white/[0.28]"
                        }`}>
                        {on && (
                          <motion.span
                            layoutId="demo-svc"
                            className="size-2 rounded-full bg-[#F4F4F2]"
                            transition={reducedMotion ? REDUCED_TRANSITION : pill}
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-[#F4F4F2]">{s.name}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-4 text-[#A1A1AA] text-sm">
                          <span className="inline-flex items-center gap-1 tnum">
                            <ClockIcon className="size-3.5" />
                            {s.duration} {content.minutes}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPinIcon className="size-3.5" />
                            {s.where}
                          </span>
                        </span>
                        <DemoDiscount price={price} copy={copy} className="mt-2" />
                      </span>
                      <DemoPrice price={price} copy={copy} locale={dateLocale} />
                    </button>
                  );
                })}
              </LayoutGroup>
              <div className="flex justify-end pt-2">
                <button type="button" className={brandButtonClass} onClick={() => goStep(1)}>
                  {content.next}
                  <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>
              </div>
            </motion.div>
          ) : step === 1 ? (
            <motion.div key="s1" {...paneMotion} className="grid md:grid-cols-[auto_minmax(0,1fr)]">
              <div className="border-white/[0.08] border-b p-4 sm:p-5 md:border-r md:border-b-0">
                <div className="mb-3 flex items-center justify-between px-1">
                  <p className="type-callout font-semibold text-[#F4F4F2]">{monthHeading}</p>
                </div>
                <LayoutGroup>
                  <div className="grid grid-cols-7 gap-1.5">
                    {copy.weekdays.map((weekday) => (
                      <span
                        key={weekday}
                        className="pb-1 text-center font-sans text-xs font-medium text-[#A1A1AA]">
                        {weekday}
                      </span>
                    ))}
                    {calendarDays.map((d) => {
                      const on = day?.toDateString() === d.toDateString();
                      const isToday = todayStart ? d.toDateString() === todayStart.toDateString() : false;
                      const isPast = todayStart ? d < todayStart : false;
                      const closed = isPast || d.getDay() === 0;
                      return (
                        <button
                          key={d.toISOString()}
                          type="button"
                          disabled={closed}
                          onClick={() => {
                            triggerHaptic("selection");
                            setDay(d);
                            setTime(null);
                          }}
                          aria-pressed={on}
                          className={`tactile relative grid size-10 place-items-center rounded-lg border font-sans text-sm tnum transition-colors duration-150 ${
                            closed
                              ? "cursor-not-allowed border-transparent bg-transparent text-[#52525B] opacity-50"
                              : on
                                ? "border-[#F4F4F2] font-semibold text-[#121214]"
                                : "border-transparent bg-white/[0.04] font-medium text-[#F4F4F2] hover:bg-white/[0.08]"
                          }`}>
                          {on && (
                            <motion.span
                              layoutId="demo-day"
                              className="absolute inset-0 rounded-[7px] bg-[#F4F4F2]"
                              transition={reducedMotion ? REDUCED_TRANSITION : pill}
                            />
                          )}
                          <span className="relative">{d.getDate()}</span>
                          {isToday && (
                            <span
                              aria-hidden="true"
                              className={`absolute bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full ${
                                on ? "bg-[#121214]" : "bg-[#F4F4F2]"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
              </div>
              <div className="grid content-start gap-3 p-4 sm:p-6">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold text-sm text-[#F4F4F2]">
                    {day
                      ? day.toLocaleDateString(dateLocale, { day: "numeric", month: "long", weekday: "long" })
                      : content.pickDay}
                  </p>
                  <span className="shrink-0 font-sans text-xs text-[#A1A1AA] tnum">{copy.timezoneTag}</span>
                </div>
                <LayoutGroup>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    <AnimatePresence mode="popLayout">
                      {slots.map((m, j) => (
                        <motion.button
                          key={`${day?.toDateString()}-${m}`}
                          type="button"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ ...SPRINGS.snappy, delay: j * 0.015 }}
                          onClick={() => {
                            triggerHaptic("selection");
                            setTime(m);
                          }}
                          aria-pressed={time === m}
                          className={`tactile relative h-10 rounded-xl border font-mono text-sm tnum transition-colors duration-150 ${
                            time === m
                              ? "border-[#F4F4F2] font-semibold text-[#121214]"
                              : "border-white/[0.10] bg-[#121214]/70 font-medium text-[#F4F4F2] hover:border-white/[0.25]"
                          }`}>
                          {time === m && (
                            <motion.span
                              layoutId="demo-slot"
                              className="absolute inset-0 rounded-[11px] bg-[#F4F4F2]"
                              transition={reducedMotion ? REDUCED_TRANSITION : pill}
                            />
                          )}
                          <span className="relative">{fmtMinutes(m)}</span>
                        </motion.button>
                      ))}
                    </AnimatePresence>
                  </div>
                </LayoutGroup>
                {day && slots.length === 0 && <p className="text-[#A1A1AA] text-sm">{content.dayFull}</p>}
                <div className="flex justify-between pt-3">
                  <button type="button" onClick={() => goStep(0)} className={ghostButtonClass}>
                    <ArrowLeftIcon className="size-4" />
                    {content.back}
                  </button>
                  <button
                    type="button"
                    disabled={time === null}
                    onClick={() => goStep(2)}
                    className={brandButtonClass}>
                    {content.next}
                    <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="s2"
              {...paneMotion}
              className="grid gap-6 p-4 sm:p-6"
              noValidate
              onSubmit={submit}>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#121214]/70 px-4 py-3 text-sm">
                <span className="min-w-0 text-[#F4F4F2]">
                  <span className="font-medium">{service.name}</span> · <span className="tnum">{when}</span>
                </span>
                <span className="flex items-center gap-3">
                  <DemoPrice price={servicePrice} copy={copy} locale={dateLocale} />
                  <button
                    type="button"
                    onClick={() => goStep(1)}
                    className="font-medium text-[#F4F4F2] underline-offset-4 hover:underline">
                    {content.change}
                  </button>
                </span>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                  <label htmlFor="demo-name" className="font-medium text-[#F4F4F2] text-sm">
                    {content.nameLabel}
                  </label>
                  <input
                    id="demo-name"
                    autoComplete="off"
                    value={name}
                    disabled={codeSent}
                    onChange={(e) => setName(e.target.value)}
                    aria-invalid={tried && nameBad}
                    className={inputClass}
                  />
                </div>
                <div className="grid content-start gap-2">
                  <label htmlFor="demo-phone" className="font-medium text-[#F4F4F2] text-sm">
                    {content.phoneLabel}
                  </label>
                  <input
                    id="demo-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="off"
                    value={phone}
                    disabled={codeSent}
                    onChange={(e) => setPhone(e.target.value)}
                    aria-invalid={tried && phoneBad}
                    aria-describedby="demo-phone-help"
                    className={`${inputClass} font-sans tnum`}
                  />
                  <p
                    id="demo-phone-help"
                    className={`text-sm ${tried && phoneBad ? "text-red-400" : "text-[#A1A1AA]"}`}>
                    {tried && phoneBad ? content.phoneError : content.phoneHint}
                  </p>
                </div>
              </div>
              <AnimatePresence initial={false}>
                {codeSent && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                    className="overflow-hidden">
                    <div className="grid gap-3 rounded-xl border border-white/[0.10] bg-[#1F1F23] p-4">
                      <p className="flex items-center gap-2 text-[#F4F4F2] text-sm">
                        <SmartphoneIcon className="size-4 shrink-0 text-[#F4F4F2]" />
                        <span>{copy.codeSent(phone.trim())}</span>
                      </p>
                      <DemoOtp value={code} onChange={setCode} label={copy.codeLabel} />
                      <p className="text-[#A1A1AA] text-xs">{copy.codeHint}</p>
                      <button
                        type="button"
                        className="justify-self-start text-[#A1A1AA] text-xs underline-offset-4 hover:text-[#F4F4F2] hover:underline"
                        onClick={() => {
                          setCodeSent(false);
                          setCode("");
                        }}>
                        {copy.changeNumber}
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="flex justify-between">
                <button type="button" onClick={() => goStep(1)} className={ghostButtonClass}>
                  <ArrowLeftIcon className="size-4" />
                  {content.back}
                </button>
                <button type="submit" className={brandButtonClass} disabled={codeSent && code.length < 6}>
                  {codeSent ? content.confirm : copy.sendCode}
                </button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
      <p className="text-center text-[#71717A] text-xs">
        {copy.builtWith} · {content.demoNote}
      </p>
    </div>
  );
}
