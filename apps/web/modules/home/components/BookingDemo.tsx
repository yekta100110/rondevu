"use client";

import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import type { DisplayPrice } from "@rondevu/lib/displayPrice";
import { finalAmount, formatLira, isDiscountActive } from "@rondevu/lib/displayPrice";
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, ClockIcon, MapPinIcon, SmartphoneIcon } from "lucide-react";
import type { CSSProperties, FormEvent } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { HomeContent } from "../home-content";
import { fmtMinutes } from "./HomePreview";
import { outlineButtonClass } from "./MarketingHeader";
import { ease } from "./motion";

/** A made-up business colour: the real booking page uses the owner's own brand colour. */
const DEMO_BRAND = "#0f766e";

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
  },
} as const;

const BASE_SLOTS = [540, 585, 630, 675, 780, 825, 870, 915, 960, 1050, 1095];
const CLOSE = 1170;
const PHONE_RE = /^(\+?90)?0?5\d{9}$/;

const pane = {
  initial: { opacity: 0, x: 16, filter: "blur(4px)" },
  animate: { opacity: 1, x: 0, filter: "blur(0px)" },
  exit: { opacity: 0, x: -16, filter: "blur(4px)" },
  transition: { duration: 0.35, ease },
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


const pill = { type: "spring", stiffness: 500, damping: 38 } as const;
const brandButtonClass =
  "group inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 text-sm font-medium text-[var(--brand-fg)] transition-[background-color,transform] duration-150 hover:bg-[color-mix(in_oklab,var(--brand)_88%,black)] active:scale-[.97] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const ghostButtonClass =
  "inline-flex h-10 items-center gap-2 rounded-lg px-3 font-medium text-sm transition-colors hover:bg-accent";
const inputClass =
  "h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive";

type Copy = (typeof DEMO_COPY)["tr" | "en"];

function Stepper({ steps, step }: { steps: string[]; step: number }) {
  return (
    <ol className="flex items-center gap-2 text-sm">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
          <span
            className={`relative grid size-6 place-items-center rounded-full border font-mono text-[11px] transition-colors duration-300 ${
              i <= step ? "border-[var(--brand)]" : "border-border text-muted-foreground"
            } ${i === step ? "text-[var(--brand-fg)]" : i < step ? "text-[var(--brand-ink)]" : ""}`}>
            {i === step && (
              <motion.span layoutId="demo-step" className="absolute inset-0 rounded-full bg-[var(--brand)]" />
            )}
            <span className="relative">{i < step ? <CheckIcon className="size-3" /> : i + 1}</span>
          </span>
          <span className={`hidden sm:inline ${i === step ? "font-medium text-foreground" : "text-muted-foreground"}`}>
            {s}
          </span>
          {i < steps.length - 1 && (
            <span className="relative h-px w-5 overflow-hidden bg-border sm:w-8">
              <motion.span
                className="absolute inset-0 origin-left bg-[var(--brand)]"
                animate={{ scaleX: i < step ? 1 : 0 }}
                transition={{ duration: 0.5, ease }}
              />
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

function DemoPrice({ price, copy, locale }: { price: DisplayPrice; copy: Copy; locale: string }) {
  if (price.amount === 0) return <span className="shrink-0 font-mono text-sm tabular-nums">{copy.free}</span>;
  const active = isDiscountActive(price);
  return (
    <span className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-baseline sm:gap-2">
      {active && (
        <s className="font-mono text-muted-foreground text-xs tabular-nums">{formatLira(price.amount, locale)}</s>
      )}
      <span className="font-medium font-mono text-sm tabular-nums">{formatLira(finalAmount(price), locale)}</span>
    </span>
  );
}

function DemoDiscount({ price, copy, className = "" }: { price: DisplayPrice; copy: Copy; className?: string }) {
  if (!price.discount || !isDiscountActive(price) || price.discount.kind !== "percent") return null;
  return (
    <span
      className={`inline-flex w-fit rounded bg-[color-mix(in_oklab,var(--brand)_12%,transparent)] px-1.5 py-1 font-mono text-[10px] text-[var(--brand-ink)] leading-none ${className}`}>
      {copy.percentOff(price.discount.value)}
    </span>
  );
}

function DemoOtp({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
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
              className={`grid h-11 w-9 place-items-center rounded-md border bg-background font-mono text-lg tabular-nums transition-colors ${
                active ? "border-[var(--brand)] shadow-[0_0_0_1px_var(--brand)]" : "border-border"
              }`}>
              {value[i] ? (
                <motion.span initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  {value[i]}
                </motion.span>
              ) : active ? (
                <span className="h-5 w-px animate-pulse bg-foreground" />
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
  const [days, setDays] = useState<Date[]>([]);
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
    const list: Date[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      list.push(d);
    }
    setNow(new Date());
    setDays(list);
    setDay(list.find((d) => d.getDay() !== 0) ?? list[0]);
  }, []);

  const service = content.services.find((s) => s.id === serviceId) ?? content.services[0];
  const priceOf = (id: string): DisplayPrice => DEMO_PRICES[id] ?? { amount: 0, currency: "TRY" };
  const slots = useMemo(
    () => (day && now ? slotsFor(day, service.duration, now) : []),
    [day, now, service.duration]
  );
  const firstFree = useMemo(() => {
    if (!now || days.length < 2) return null;
    const tomorrow = days[1];
    const first = slotsFor(tomorrow.getDay() === 0 ? days[2] : tomorrow, service.duration, now)[0];
    return first === undefined ? null : `${copy.tomorrow} ${fmtMinutes(first)}`;
  }, [now, days, service.duration, copy.tomorrow]);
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
      className="grid w-full gap-6 [--brand-fg:oklch(0.985_0_0)] [--brand-ink:var(--brand)] dark:[--brand-ink:color-mix(in_oklab,var(--brand)_55%,white)]"
      style={{ "--brand": DEMO_BRAND } as CSSProperties}>
      <header className="overflow-hidden rounded-xl border bg-card">
        <div className="relative h-16 bg-[var(--brand)] sm:h-20" aria-hidden="true">
          <div className="absolute inset-0 opacity-[0.14] [background-image:radial-gradient(var(--brand-fg)_1px,transparent_1px)] [background-size:14px_14px]" />
        </div>
        <div className="flex flex-col gap-3 px-5 pb-4 sm:flex-row sm:items-end sm:px-6">
          <span className="-mt-8 grid size-16 shrink-0 place-items-center rounded-full bg-foreground font-medium text-background text-lg ring-4 ring-card">
            {content.host.initials}
          </span>
          <div className="min-w-0 flex-1 sm:pb-1">
            <p className="font-semibold text-xl tracking-tight">{content.host.name}</p>
            <p className="text-muted-foreground text-sm">{content.host.role}</p>
          </div>
          {firstFree && (
            <span className="inline-flex items-center gap-2 self-start rounded-full border px-3 py-1 text-xs sm:mb-1 sm:self-end">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full rounded-full bg-[var(--brand)] opacity-50 motion-safe:animate-ping" />
                <span className="relative inline-flex size-2 rounded-full bg-[var(--brand)]" />
              </span>
              {copy.firstFree}: <span className="font-mono tabular-nums">{firstFree}</span>
            </span>
          )}
        </div>
        <p className="border-t px-5 py-3 text-muted-foreground text-sm sm:px-6">{copy.bio}</p>
      </header>

      {!done && <Stepper steps={content.steps} step={step} />}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <AnimatePresence mode="wait" initial={false}>
          {done ? (
            <motion.div
              key="done"
              className="grid justify-items-start gap-5 p-6 sm:p-8"
              initial={{ opacity: 0, scale: 0.98, filter: "blur(6px)" }}
              animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
              transition={{ duration: 0.5, ease }}>
              <svg viewBox="0 0 48 48" className="size-12 text-[var(--brand-ink)]" aria-hidden="true">
                <motion.circle
                  cx="24"
                  cy="24"
                  r="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.8, ease }}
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
                  transition={{ duration: 0.4, ease, delay: 0.6 }}
                />
              </svg>
              <div>
                <p className="font-semibold text-2xl tracking-tight">{content.doneTitle}</p>
                <p className="text-muted-foreground">{content.doneBody}</p>
              </div>
              <dl className="grid w-full grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-border border-t pt-5 text-sm">
                <dt className="text-muted-foreground">{content.doneService}</dt>
                <dd>{service.name}</dd>
                <dt className="text-muted-foreground">{content.doneTime}</dt>
                <dd className="tabular-nums">{when}</dd>
                <dt className="text-muted-foreground">{content.doneWhere}</dt>
                <dd>{service.where}</dd>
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
            <motion.div key="s0" {...pane} className="grid gap-2 p-4 sm:p-6">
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
                      className={`relative flex items-center gap-4 rounded-lg border px-4 py-4 text-left transition-[border-color,background-color,box-shadow] duration-200 ${
                        on
                          ? "border-[var(--brand)] bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] shadow-[0_0_0_1px_var(--brand)]"
                          : "border-border hover:border-foreground/30"
                      }`}>
                      <span
                        className={`relative grid size-4 shrink-0 place-items-center rounded-full border ${
                          on ? "border-[var(--brand)]" : "border-foreground/40"
                        }`}>
                        {on && (
                          <motion.span
                            layoutId="demo-svc"
                            className="size-2 rounded-full bg-[var(--brand)]"
                            transition={pill}
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{s.name}</span>
                        <span className="flex flex-wrap gap-x-4 text-muted-foreground text-sm">
                          <span className="inline-flex items-center gap-1">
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
              <div className="border-border border-b p-4 md:border-r md:border-b-0">
                <LayoutGroup>
                  <div className="grid grid-cols-7 gap-1">
                    {days.slice(0, 7).map((d) => (
                      <span key={`h-${d.getDay()}`} className="text-center font-mono text-[11px] text-muted-foreground">
                        {d.toLocaleDateString(dateLocale, { weekday: "narrow" })}
                      </span>
                    ))}
                    {days.map((d) => {
                      const on = day?.toDateString() === d.toDateString();
                      const closed = d.getDay() === 0;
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
                          className={`relative grid size-10 place-items-center rounded-md font-mono text-sm tabular-nums transition-colors duration-150 ${
                            closed
                              ? "text-muted-foreground/40 line-through"
                              : on
                                ? "text-[var(--brand-fg)]"
                                : "hover:bg-accent"
                          }`}>
                          {on && (
                            <motion.span
                              layoutId="demo-day"
                              className="absolute inset-0 rounded-md bg-[var(--brand)]"
                              transition={pill}
                            />
                          )}
                          <span className="relative">{d.getDate()}</span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>
              </div>
              <div className="grid content-start gap-3 p-4 sm:p-6">
                <p className="font-medium text-sm">
                  {day
                    ? day.toLocaleDateString(dateLocale, { day: "numeric", month: "long", weekday: "long" })
                    : content.pickDay}
                </p>
                <LayoutGroup>
                  <div className="grid grid-cols-3 gap-2">
                    <AnimatePresence mode="popLayout">
                      {slots.map((m, j) => (
                        <motion.button
                          key={`${day?.toDateString()}-${m}`}
                          type="button"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.3, ease, delay: j * 0.02 }}
                          onClick={() => setTime(m)}
                          aria-pressed={time === m}
                          className={`relative h-10 rounded-md border font-mono text-sm transition-colors duration-150 ${
                            time === m
                              ? "border-[var(--brand)] text-[var(--brand-fg)]"
                              : "border-border hover:border-[var(--brand)]/60"
                          }`}>
                          {time === m && (
                            <motion.span
                              layoutId="demo-slot"
                              className="absolute inset-0 rounded-[5px] bg-[var(--brand)]"
                              transition={pill}
                            />
                          )}
                          <span className="relative tabular-nums">{fmtMinutes(m)}</span>
                        </motion.button>
                      ))}
                    </AnimatePresence>
                  </div>
                </LayoutGroup>
                {day && slots.length === 0 && <p className="text-muted-foreground text-sm">{content.dayFull}</p>}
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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-4 py-3 text-sm">
                <span className="min-w-0">
                  <span className="font-medium">{service.name}</span> · <span className="tabular-nums">{when}</span>
                </span>
                <span className="flex items-center gap-3">
                  <DemoPrice price={servicePrice} copy={copy} locale={dateLocale} />
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="font-medium underline-offset-4 hover:underline">
                    {content.change}
                  </button>
                </span>
              </div>
              <div className="grid gap-6 sm:grid-cols-2">
                <div className="grid content-start gap-2">
                  <label htmlFor="demo-name" className="font-medium text-sm">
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
                  <label htmlFor="demo-phone" className="font-medium text-sm">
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
                    className={`${inputClass} font-mono tabular-nums`}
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
                    transition={{ duration: 0.35, ease }}
                    className="overflow-hidden">
                    <div className="grid gap-3 rounded-lg border border-[var(--brand)]/40 bg-[color-mix(in_oklab,var(--brand)_5%,transparent)] p-4">
                      <p className="flex items-center gap-2 text-sm">
                        <SmartphoneIcon className="size-4 shrink-0 text-[var(--brand-ink)]" />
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
      <p className="text-center text-muted-foreground text-xs">
        {copy.builtWith} · {content.demoNote}
      </p>
    </div>
  );
}
