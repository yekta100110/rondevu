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
import type { FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HomeContent } from "../home-content";
import { fmtMinutes } from "./HomePreview";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "./motion";

export function GoogleMeetIcon({ className = "size-4 shrink-0" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path
        d="M14.5 11.2V7.6A1.6 1.6 0 0 0 12.9 6H5.6A1.6 1.6 0 0 0 4 7.6v8.8A1.6 1.6 0 0 0 5.6 18h7.3a1.6 1.6 0 0 0 1.6-1.6v-3.6l3.9 3.1a.8.8 0 0 0 1.3-.62V8.72a.8.8 0 0 0-1.3-.62l-3.9 3.1Z"
        fill="#00832D"
      />
      <path d="M14.5 11.2V7.6A1.6 1.6 0 0 0 12.9 6H9.5v6h5v-.8Z" fill="#0066DA" />
      <path d="M9.5 6H5.6A1.6 1.6 0 0 0 4 7.6V12h5.5V6Z" fill="#EA4335" />
      <path d="M4 12v4.4A1.6 1.6 0 0 0 5.6 18h3.9v-6H4Z" fill="#FFBA00" />
      <path d="M9.5 12v6h3.4a1.6 1.6 0 0 0 1.6-1.6V12h-5Z" fill="#00AC47" />
      <path d="M14.5 11.2l3.9-3.1a.8.8 0 0 1 1.3.62v6.56a.8.8 0 0 1-1.3.62l-3.9-3.1v-1.6Z" fill="#00AC47" />
    </svg>
  );
}

function isGoogleMeetLocation(where: string) {
  return where.toLowerCase().includes("google meet");
}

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
  "tactile group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 type-callout font-medium text-[var(--brand-fg)] transition-[background-color] duration-150 hover:bg-[color-mix(in_oklab,var(--brand)_88%,black)] dark:hover:bg-[color-mix(in_oklab,var(--brand)_92%,white)] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)]";
const ghostButtonClass =
  "tactile inline-flex h-10 items-center gap-2 rounded-lg px-3 font-medium text-sm text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground";
const outlineButtonClass =
  "tactile inline-flex h-10 items-center justify-center rounded-xl border border-border bg-card px-4 font-medium text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const inputClass =
  "h-10 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-foreground focus-visible:ring-2 focus-visible:ring-ring/20 aria-invalid:border-destructive disabled:bg-muted/50 disabled:text-muted-foreground";

type Copy = (typeof DEMO_COPY)["tr" | "en"];

function Stepper({ steps, step }: { steps: string[]; step: number }) {
  const { reducedMotion } = useAccessibilityPrefs();
  return (
    <ol className="flex items-center gap-2 text-sm">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
          <span
            className={`relative grid size-6 place-items-center rounded-full border font-sans text-[12px] font-medium tabular-nums antialiased transition-colors duration-300 ${
              i === step
                ? "border-[var(--brand)] text-[var(--brand-fg)]"
                : i < step
                  ? "border-foreground/40 text-foreground"
                  : "border-border text-muted-foreground"
            }`}>
            {i === step && (
              <motion.span
                layoutId="demo-step"
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="absolute inset-0 rounded-full bg-[var(--brand)]"
              />
            )}
            <span className="relative">{i < step ? <CheckIcon className="size-3" /> : i + 1}</span>
          </span>
          <span
            className={`hidden sm:inline ${i === step ? "font-medium text-foreground" : "text-muted-foreground"}`}>
            {s}
          </span>
          {i < steps.length - 1 && (
            <span className="relative h-px w-5 overflow-hidden bg-border sm:w-8">
              <motion.span
                className="absolute inset-0 origin-left bg-[var(--brand)]"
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
    return (
      <span className="shrink-0 font-sans text-sm font-medium tabular-nums text-foreground antialiased">
        {copy.free}
      </span>
    );
  const active = isDiscountActive(price);
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
      {active && (
        <s className="font-sans text-muted-foreground/75 text-[12px] tabular-nums antialiased">
          {formatLira(price.amount, locale)}
        </s>
      )}
      <span className="font-sans font-semibold text-sm tabular-nums text-foreground antialiased">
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
      className={`inline-flex w-fit items-center font-sans text-[12px] font-medium text-[var(--brand-ink)] leading-[1.35] tabular-nums antialiased ${className}`}>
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
              className={`grid h-11 w-9 place-items-center rounded-lg border bg-background font-sans text-lg font-medium text-foreground tabular-nums transition-colors ${
                active ? "border-[var(--brand)] shadow-[0_0_0_1px_var(--brand)]" : "border-border"
              }`}>
              {value[i] ? (
                <motion.span initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  {value[i]}
                </motion.span>
              ) : active ? (
                <span className="h-5 w-px animate-pulse bg-[var(--brand)]" />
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
      data-testid="booking-demo"
      className="grid w-full gap-5 rounded-2xl border border-border bg-background p-3 text-foreground shadow-[var(--elev-lg)] sm:p-4 [--brand:#141414] [--brand-fg:#FFFFFF] [--brand-ink:#141414] dark:[--brand:#F4F4F2] dark:[--brand-fg:#121214] dark:[--brand-ink:#F4F4F2]">
      <header className="overflow-hidden rounded-xl border border-border bg-card shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
        <div
          className="relative h-12 border-border border-b bg-gradient-to-r from-muted via-muted/70 to-card sm:h-14"
          aria-hidden="true">
          <div className="absolute inset-0 opacity-[0.14] [background-image:radial-gradient(currentColor_1px,transparent_1px)] [background-size:14px_14px]" />
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--brand)] font-semibold text-base text-[var(--brand-fg)] ring-1 ring-border sm:size-14">
            {content.host.initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-xl text-foreground tracking-tight">{content.host.name}</p>
            <p className="text-muted-foreground text-sm">{content.host.role}</p>
          </div>
          {firstFree && (
            <span className="inline-flex items-center gap-2 self-start font-sans text-[12px] text-foreground antialiased sm:self-center">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full rounded-full bg-emerald-500 opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
              </span>
              <span className="text-muted-foreground">{copy.firstFree}:</span>
              <span className="font-medium tabular-nums">{firstFree}</span>
            </span>
          )}
        </div>
        <p className="border-border border-t px-5 py-3 text-muted-foreground text-sm sm:px-6">{copy.bio}</p>
      </header>

      {!done && (
        <div className="px-1">
          <Stepper steps={content.steps} step={step} />
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div
              key="done"
              className="grid justify-items-start gap-5 p-6 sm:p-8"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, filter: "blur(6px)" }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
              <svg viewBox="0 0 48 48" className="size-12 text-emerald-500" aria-hidden="true">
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
                <p className="font-semibold text-2xl text-foreground tracking-tight">{content.doneTitle}</p>
                <p className="text-muted-foreground">{content.doneBody}</p>
              </div>
              <dl className="grid w-full grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-border border-t pt-5 text-sm">
                <dt className="text-muted-foreground">{content.doneService}</dt>
                <dd className="font-medium text-foreground">{service.name}</dd>
                <dt className="text-muted-foreground">{content.doneTime}</dt>
                <dd className="tabular-nums text-foreground">{when}</dd>
                <dt className="text-muted-foreground">{content.doneWhere}</dt>
                <dd className="inline-flex items-center gap-1.5 text-foreground">
                  {isGoogleMeetLocation(service.where) ? (
                    <GoogleMeetIcon className="size-4 shrink-0" />
                  ) : (
                    <MapPinIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <span>{service.where}</span>
                </dd>
                <dt className="text-muted-foreground">{copy.fee}</dt>
                <dd>
                  <span className="inline-flex flex-wrap items-baseline gap-2">
                    <DemoPrice price={servicePrice} copy={copy} locale={dateLocale} />
                    <span className="text-muted-foreground text-xs">{copy.payAtVenue}</span>
                  </span>
                </dd>
              </dl>
              <button type="button" onClick={reset} className={outlineButtonClass}>
                {content.again}
              </button>
            </motion.div>
          ) : step === 0 ? (
            <motion.div key="s0" {...paneMotion} className="grid gap-2.5 p-4 sm:p-6">
              <LayoutGroup>
                {content.services.map((s) => {
                  const on = s.id === serviceId;
                  const price = priceOf(s.id);
                  const isMeet = isGoogleMeetLocation(s.where);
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
                          ? "border-[var(--brand)] bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] shadow-[0_0_0_1px_var(--brand)]"
                          : "border-border bg-background/60 hover:border-foreground/25"
                      }`}>
                      <span
                        className={`relative grid size-4 shrink-0 place-items-center rounded-full border ${
                          on ? "border-[var(--brand)]" : "border-muted-foreground/40"
                        }`}>
                        {on && (
                          <motion.span
                            layoutId="demo-svc"
                            className="size-2 rounded-full bg-[var(--brand)]"
                            transition={reducedMotion ? REDUCED_TRANSITION : pill}
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-foreground">{s.name}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-4 text-muted-foreground text-sm">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <ClockIcon className="size-3.5" />
                            {s.duration} {content.minutes}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            {isMeet ? (
                              <GoogleMeetIcon className="size-4 shrink-0" />
                            ) : (
                              <MapPinIcon className="size-3.5 shrink-0" />
                            )}
                            {s.where}
                          </span>
                        </span>
                        <DemoDiscount price={price} copy={copy} className="mt-1.5" />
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
              <div className="border-border border-b p-4 sm:p-5 md:border-r md:border-b-0">
                <div className="mb-3 flex items-center justify-between px-1">
                  <p className="type-callout font-semibold text-foreground">{monthHeading}</p>
                </div>
                <LayoutGroup>
                  <div className="grid grid-cols-7 gap-1.5">
                    {copy.weekdays.map((weekday) => (
                      <span
                        key={weekday}
                        className="pb-1 text-center font-sans text-xs font-medium text-muted-foreground">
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
                          className={`tactile relative grid size-10 place-items-center rounded-lg border font-sans text-sm tabular-nums transition-colors duration-150 ${
                            closed
                              ? "cursor-not-allowed border-transparent bg-transparent text-muted-foreground/40"
                              : on
                                ? "border-[var(--brand)] font-semibold text-[var(--brand-fg)]"
                                : "border-transparent bg-muted/50 font-medium text-foreground hover:bg-accent"
                          }`}>
                          {on && (
                            <motion.span
                              layoutId="demo-day"
                              className="absolute inset-0 rounded-[7px] bg-[var(--brand)]"
                              transition={reducedMotion ? REDUCED_TRANSITION : pill}
                            />
                          )}
                          <span className="relative">{d.getDate()}</span>
                          {isToday && (
                            <span
                              aria-hidden="true"
                              className={`absolute bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full ${
                                on ? "bg-[var(--brand-fg)]" : "bg-[var(--brand)]"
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
                  <p className="font-semibold text-sm text-foreground">
                    {day
                      ? day.toLocaleDateString(dateLocale, { day: "numeric", month: "long", weekday: "long" })
                      : content.pickDay}
                  </p>
                  <span className="shrink-0 font-sans text-xs text-muted-foreground tabular-nums">
                    {copy.timezoneTag}
                  </span>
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
                          className={`tactile relative h-10 rounded-xl border font-sans text-sm tabular-nums transition-colors duration-150 ${
                            time === m
                              ? "border-[var(--brand)] font-semibold text-[var(--brand-fg)]"
                              : "border-border bg-background/70 font-medium text-foreground hover:border-foreground/30"
                          }`}>
                          {time === m && (
                            <motion.span
                              layoutId="demo-slot"
                              className="absolute inset-0 rounded-[11px] bg-[var(--brand)]"
                              transition={reducedMotion ? REDUCED_TRANSITION : pill}
                            />
                          )}
                          <span className="relative">{fmtMinutes(m)}</span>
                        </motion.button>
                      ))}
                    </AnimatePresence>
                  </div>
                </LayoutGroup>
                {day && slots.length === 0 && (
                  <p className="text-muted-foreground text-sm">{content.dayFull}</p>
                )}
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background/70 px-4 py-3 text-sm">
                <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5 text-foreground">
                  <span className="font-medium">{service.name}</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="tabular-nums">{when}</span>
                  {isGoogleMeetLocation(service.where) && (
                    <>
                      <span className="text-muted-foreground">·</span>
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <GoogleMeetIcon className="size-3.5 shrink-0" />
                        <span>{service.where}</span>
                      </span>
                    </>
                  )}
                </span>
                <span className="flex items-center gap-3">
                  <DemoPrice price={servicePrice} copy={copy} locale={dateLocale} />
                  <button
                    type="button"
                    onClick={() => goStep(1)}
                    className="font-medium text-foreground underline-offset-4 hover:underline">
                    {content.change}
                  </button>
                </span>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                  <label htmlFor="demo-name" className="font-medium text-foreground text-sm">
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
                  <label htmlFor="demo-phone" className="font-medium text-foreground text-sm">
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
                    className={`${inputClass} font-sans tabular-nums`}
                  />
                  <p
                    id="demo-phone-help"
                    className={`text-sm ${tried && phoneBad ? "text-destructive" : "text-muted-foreground"}`}>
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
                    <div className="grid gap-3 rounded-xl border border-border bg-muted/50 p-4">
                      <p className="flex items-center gap-2 text-foreground text-sm">
                        <SmartphoneIcon className="size-4 shrink-0 text-foreground" />
                        <span>{copy.codeSent(phone.trim())}</span>
                      </p>
                      <DemoOtp value={code} onChange={setCode} label={copy.codeLabel} />
                      <p className="text-muted-foreground text-xs">{copy.codeHint}</p>
                      <button
                        type="button"
                        className="justify-self-start text-muted-foreground text-xs underline-offset-4 hover:text-foreground hover:underline"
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
      <p className="text-center text-muted-foreground text-xs">
        {copy.builtWith} · {content.demoNote}
      </p>
    </div>
  );
}
