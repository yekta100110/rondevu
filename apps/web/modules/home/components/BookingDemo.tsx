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
import { SPRINGS } from "./motion";

/** Warm anthracite accent for the light-canvas homepage booking demo. */
const DEMO_BRAND = "#18181B";

/** Sample prices in the same shape as EventType.metadata.displayPrice, so the demo renders like the real page. */
const DEMO_PRICES: Record<string, DisplayPrice> = {
  cilt: { amount: 1200, currency: "TRY", discount: { kind: "percent", value: 25 } },
  kas: { amount: 450, currency: "TRY" },
  danisma: { amount: 0, currency: "TRY" },
};

const DEMO_COPY = {
  tr: {
    bio: "Cilt bakımı ve kaş tasarımı. Randevunuzu seçin, onay SMS ile gelsin.",
    firstFree: "İlk uygun",
    tomorrow: "Yarın",
    free: "Ücretsiz",
    percentOff: (v: number) => `%${v} indirim`,
    sendCode: "Kod gönder",
    codeSent: (phone: string) => `${phone} numarasına 6 haneli kod gönderdik.`,
    codeHint: "Örnek akış: herhangi 6 rakam yazın.",
    codeLabel: "SMS kodu",
    changeNumber: "Numarayı değiştir",
    fee: "Ücret",
    payAtVenue: "Ödeme işletmede yapılır.",
    builtWith: "rOndevu ile oluşturuldu",
    weekdays: ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"],
    timezoneTag: "TR · 24s",
  },
  en: {
    bio: "Facial care and brow design. Pick a time and get your confirmation by SMS.",
    firstFree: "First free",
    tomorrow: "Tomorrow",
    free: "Free",
    percentOff: (v: number) => `${v}% off`,
    sendCode: "Send code",
    codeSent: (phone: string) => `We sent a 6-digit code to ${phone}.`,
    codeHint: "Sample flow: type any 6 digits.",
    codeLabel: "SMS code",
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

const pane = {
  initial: { opacity: 0, x: 16, filter: "blur(4px)" },
  animate: { opacity: 1, x: 0, filter: "blur(0px)" },
  exit: { opacity: 0, x: -16, filter: "blur(4px)" },
  transition: SPRINGS.default,
};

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
  // Align grid to Monday (matching the real DatePicker layout) and render 3 full weeks.
  const dayOfWeek = (today.getDay() + 6) % 7; // Monday = 0, Sunday = 6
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

const pill = SPRINGS.default;
const brandButtonClass =
  "tactile group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 type-callout font-medium text-[var(--brand-fg)] transition-[background-color] duration-150 hover:bg-[#27272A] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18181B]";
const ghostButtonClass =
  "inline-flex h-10 items-center gap-2 rounded-lg px-3 font-medium text-sm text-[#52525B] transition-colors hover:bg-black/[0.05] hover:text-[#141416]";
const lightOutlineButtonClass =
  "tactile inline-flex h-10 items-center justify-center rounded-xl border border-black/[0.14] bg-white px-4 font-medium text-sm text-[#141416] transition-colors hover:bg-[#F4F4F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18181B]";
const inputClass =
  "h-10 w-full rounded-lg border border-black/[0.14] bg-white px-3 text-sm text-[#141416] outline-none transition-[border-color,box-shadow] placeholder:text-[#A1A1AA] focus-visible:border-[#18181B] focus-visible:ring-2 focus-visible:ring-[#18181B]/15 aria-invalid:border-red-600 disabled:bg-[#F4F4F5] disabled:text-[#52525B]";

type Copy = (typeof DEMO_COPY)["tr" | "en"];

function Stepper({ steps, step }: { steps: string[]; step: number }) {
  return (
    <ol className="flex items-center gap-2 text-sm">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
          <span
            className={`relative grid size-6 place-items-center rounded-full border font-sans text-[11px] font-medium tnum transition-colors duration-300 ${
              i <= step ? "border-[var(--brand)]" : "border-black/[0.14] text-[#52525B]"
            } ${i === step ? "text-[var(--brand-fg)]" : i < step ? "text-[var(--brand-ink)]" : ""}`}>
            {i === step && (
              <motion.span layoutId="demo-step" className="absolute inset-0 rounded-full bg-[var(--brand)]" />
            )}
            <span className="relative">{i < step ? <CheckIcon className="size-3" /> : i + 1}</span>
          </span>
          <span
            className={`hidden sm:inline ${i === step ? "font-medium text-[#141416]" : "text-[#52525B]"}`}>
            {s}
          </span>
          {i < steps.length - 1 && (
            <span className="relative h-px w-5 overflow-hidden bg-black/[0.10] sm:w-8">
              <motion.span
                className="absolute inset-0 origin-left bg-[var(--brand)]"
                animate={{ scaleX: i < step ? 1 : 0 }}
                transition={SPRINGS.reposition}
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
    return <span className="shrink-0 font-sans text-sm font-medium tnum text-[#141416]">{copy.free}</span>;
  const active = isDiscountActive(price);
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
      {active && <s className="font-sans text-[#52525B] text-xs tnum">{formatLira(price.amount, locale)}</s>}
      <span className="font-sans font-semibold text-sm tnum text-[#141416]">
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
      className={`inline-flex w-fit rounded-md bg-[#F4F4F5] px-1.5 py-1 font-sans text-[11px] font-medium text-[#18181B] leading-none tnum ring-1 ring-inset ring-black/[0.08] ${className}`}>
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
              className={`grid h-11 w-9 place-items-center rounded-lg border bg-white font-mono text-lg text-[#141416] tnum transition-colors ${
                active ? "border-[#18181B] shadow-[0_0_0_1px_#18181B]" : "border-black/[0.14]"
              }`}>
              {value[i] ? (
                <motion.span initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  {value[i]}
                </motion.span>
              ) : active ? (
                <span className="h-5 w-px animate-pulse bg-[#141416]" />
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
  const [step, setStep] = useState(0);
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

  // Dates are built on the client so server and browser render the same markup.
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
      setCodeSent(true);
      return;
    }
    if (code.length === 6) setDone(true);
  };

  const reset = () => {
    setDone(false);
    setStep(0);
    setTime(null);
    setName("");
    setPhone("");
    setCode("");
    setCodeSent(false);
    setTried(false);
  };

  const servicePrice = priceOf(service.id);

  return (
    <div
      data-demo-surface="light"
      className="grid w-full gap-5 rounded-2xl bg-[#F6F5F2] p-3 text-[#141416] shadow-[0_24px_80px_-20px_rgba(0,0,0,0.65)] ring-1 ring-white/10 sm:p-4"
      style={
        {
          "--brand": DEMO_BRAND,
          "--brand-fg": "#FAFAFA",
          "--brand-ink": "#18181B",
          "--brand-tint": "rgba(24, 24, 27, 0.05)",
        } as CSSProperties
      }>
      <header className="overflow-hidden rounded-xl border border-black/[0.09] bg-white">
        <div
          className="relative h-10 border-black/[0.06] border-b bg-gradient-to-r from-[#ECEAE4] via-[#F2F0EB] to-[#E6E4DD] sm:h-12"
          aria-hidden="true">
          <div className="absolute inset-0 opacity-[0.22] [background-image:radial-gradient(#18181B_1px,transparent_1px)] [background-size:14px_14px]" />
        </div>
        <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#18181B] font-semibold text-base text-[#FAFAFA] ring-1 ring-black/10 sm:size-14">
            {content.host.initials}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-xl text-[#141416] tracking-tight">{content.host.name}</p>
            <p className="text-[#52525B] text-sm">{content.host.role}</p>
          </div>
          {firstFree && (
            <span className="inline-flex items-center gap-2 self-start rounded-full border border-black/[0.08] bg-[#F4F4F5] px-3 py-1 font-sans text-xs text-[#141416] sm:self-center">
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full rounded-full bg-[#10B981] opacity-60 motion-safe:animate-ping" />
                <span className="relative inline-flex size-1.5 rounded-full bg-[#10B981]" />
              </span>
              <span className="text-[#52525B]">{copy.firstFree}:</span>
              <span className="font-medium tnum">{firstFree}</span>
            </span>
          )}
        </div>
        <p className="border-black/[0.07] border-t px-5 py-3 text-[#52525B] text-sm sm:px-6">{copy.bio}</p>
      </header>

      {!done && (
        <div className="px-1">
          <Stepper steps={content.steps} step={step} />
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-black/[0.09] bg-white">
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div
              key="done"
              className="grid justify-items-start gap-5 p-6 sm:p-8"
              initial={{ opacity: 0, scale: 0.98, filter: "blur(6px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={SPRINGS.default}>
              <svg viewBox="0 0 48 48" className="size-12 text-[#18181B]" aria-hidden="true">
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
                <p className="font-semibold text-2xl text-[#141416] tracking-tight">{content.doneTitle}</p>
                <p className="text-[#52525B]">{content.doneBody}</p>
              </div>
              <dl className="grid w-full grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-black/[0.09] border-t pt-5 text-sm">
                <dt className="text-[#52525B]">{content.doneService}</dt>
                <dd className="font-medium text-[#141416]">{service.name}</dd>
                <dt className="text-[#52525B]">{content.doneTime}</dt>
                <dd className="tnum text-[#141416]">{when}</dd>
                <dt className="text-[#52525B]">{content.doneWhere}</dt>
                <dd className="text-[#141416]">{service.where}</dd>
                <dt className="text-[#52525B]">{copy.fee}</dt>
                <dd>
                  <span className="inline-flex flex-wrap items-baseline gap-2">
                    <DemoPrice price={servicePrice} copy={copy} locale={dateLocale} />
                    <span className="text-[#52525B] text-xs">{copy.payAtVenue}</span>
                  </span>
                </dd>
              </dl>
              <button type="button" onClick={reset} className={lightOutlineButtonClass}>
                {content.again}
              </button>
            </motion.div>
          ) : step === 0 ? (
            <motion.div key="s0" {...pane} className="grid gap-2.5 p-4 sm:p-6">
              <LayoutGroup>
                {content.services.map((s) => {
                  const on = s.id === serviceId;
                  const price = priceOf(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setServiceId(s.id);
                        setTime(null);
                      }}
                      aria-pressed={on}
                      className={`relative flex items-center gap-4 rounded-xl border px-4 py-4 text-left transition-[border-color,background-color,box-shadow] duration-200 ${
                        on
                          ? "border-[#18181B] bg-[#18181B]/[0.03] shadow-[0_0_0_1px_#18181B]"
                          : "border-black/[0.09] bg-white hover:border-black/[0.24]"
                      }`}>
                      <span
                        className={`relative grid size-4 shrink-0 place-items-center rounded-full border ${
                          on ? "border-[#18181B]" : "border-black/[0.28]"
                        }`}>
                        {on && (
                          <motion.span
                            layoutId="demo-svc"
                            className="size-2 rounded-full bg-[#18181B]"
                            transition={pill}
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-[#141416]">{s.name}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-4 text-[#52525B] text-sm">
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
                <button type="button" className={brandButtonClass} onClick={() => setStep(1)}>
                  {content.next}
                  <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>
              </div>
            </motion.div>
          ) : step === 1 ? (
            <motion.div key="s1" {...pane} className="grid md:grid-cols-[auto_minmax(0,1fr)]">
              <div className="border-black/[0.09] border-b p-4 sm:p-5 md:border-r md:border-b-0">
                <div className="mb-3 flex items-center justify-between px-1">
                  <p className="type-callout font-semibold text-[#141416]">{monthHeading}</p>
                </div>
                <LayoutGroup>
                  <div className="grid grid-cols-7 gap-1.5">
                    {copy.weekdays.map((weekday) => (
                      <span
                        key={weekday}
                        className="pb-1 text-center font-sans text-xs font-medium text-[#52525B]">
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
                            setDay(d);
                            setTime(null);
                          }}
                          aria-pressed={on}
                          className={`relative grid size-10 place-items-center rounded-lg border font-sans text-sm tnum transition-colors duration-150 ${
                            closed
                              ? "cursor-default border-transparent bg-transparent text-[#A1A1AA]"
                              : on
                                ? "border-[#18181B] font-medium text-[#FAFAFA]"
                                : "border-transparent bg-[#F4F4F5] font-medium text-[#141416] hover:border-[#18181B]/40"
                          }`}>
                          {on && (
                            <motion.span
                              layoutId="demo-day"
                              className="absolute inset-0 rounded-[7px] bg-[#18181B]"
                              transition={pill}
                            />
                          )}
                          <span className="relative">{d.getDate()}</span>
                          {isToday && (
                            <span
                              aria-hidden="true"
                              className={`absolute bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full ${
                                on ? "bg-[#FAFAFA]" : "bg-[#18181B]"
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
                  <p className="font-semibold text-sm text-[#141416]">
                    {day
                      ? day.toLocaleDateString(dateLocale, { day: "numeric", month: "long", weekday: "long" })
                      : content.pickDay}
                  </p>
                  <span className="shrink-0 font-sans text-xs text-[#52525B] tnum">{copy.timezoneTag}</span>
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
                          onClick={() => setTime(m)}
                          aria-pressed={time === m}
                          className={`relative min-h-11 rounded-lg border font-sans text-sm font-medium tnum transition-colors duration-150 sm:min-h-10 ${
                            time === m
                              ? "border-[#18181B] text-[#FAFAFA]"
                              : "border-black/[0.10] bg-white text-[#141416] hover:border-[#18181B]/50"
                          }`}>
                          {time === m && (
                            <motion.span
                              layoutId="demo-slot"
                              className="absolute inset-0 rounded-[7px] bg-[#18181B]"
                              transition={pill}
                            />
                          )}
                          <span className="relative">{fmtMinutes(m)}</span>
                        </motion.button>
                      ))}
                    </AnimatePresence>
                  </div>
                </LayoutGroup>
                {day && slots.length === 0 && <p className="text-[#52525B] text-sm">{content.dayFull}</p>}
                <div className="flex justify-between pt-3">
                  <button type="button" onClick={() => setStep(0)} className={ghostButtonClass}>
                    <ArrowLeftIcon className="size-4" />
                    {content.back}
                  </button>
                  <button
                    type="button"
                    disabled={time === null}
                    onClick={() => setStep(2)}
                    className={brandButtonClass}>
                    {content.next}
                    <ArrowRightIcon className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.form key="s2" {...pane} className="grid gap-6 p-4 sm:p-6" noValidate onSubmit={submit}>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.09] bg-[#F4F4F5]/70 px-4 py-3 text-sm">
                <span className="min-w-0 text-[#141416]">
                  <span className="font-medium">{service.name}</span> · <span className="tnum">{when}</span>
                </span>
                <span className="flex items-center gap-3">
                  <DemoPrice price={servicePrice} copy={copy} locale={dateLocale} />
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="font-medium text-[#141416] underline-offset-4 hover:underline">
                    {content.change}
                  </button>
                </span>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                  <label htmlFor="demo-name" className="font-medium text-[#141416] text-sm">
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
                  <label htmlFor="demo-phone" className="font-medium text-[#141416] text-sm">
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
                    className={`text-sm ${tried && phoneBad ? "text-red-600" : "text-[#52525B]"}`}>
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
                    transition={SPRINGS.default}
                    className="overflow-hidden">
                    <div className="grid gap-3 rounded-xl border border-black/[0.12] bg-[#F6F5F2] p-4">
                      <p className="flex items-center gap-2 text-[#141416] text-sm">
                        <SmartphoneIcon className="size-4 shrink-0 text-[#18181B]" />
                        <span>{copy.codeSent(phone.trim())}</span>
                      </p>
                      <DemoOtp value={code} onChange={setCode} label={copy.codeLabel} />
                      <p className="text-[#52525B] text-xs">{copy.codeHint}</p>
                      <button
                        type="button"
                        className="justify-self-start text-[#52525B] text-xs underline-offset-4 hover:text-[#141416] hover:underline"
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
                <button type="button" onClick={() => setStep(1)} className={ghostButtonClass}>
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
      <p className="text-center text-[#52525B] text-xs">
        {copy.builtWith} · {content.demoNote}
      </p>
    </div>
  );
}
