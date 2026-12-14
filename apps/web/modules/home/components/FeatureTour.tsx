"use client";

import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { motion } from "framer-motion";
import {
  CheckIcon,
  ClockIcon,
  MailIcon,
  MessageSquareIcon,
  PhoneIcon,
  RepeatIcon,
  ShieldCheckIcon,
  TicketPercentIcon,
  UsersIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import type { FeatureTour as FeatureTourContent } from "../home-content";
import type { Locale } from "../i18n/home-translations";

function FeatureCard({
  className = "",
  badge,
  title,
  description,
  delay = 0,
  children,
}: {
  className?: string;
  badge?: string;
  title: string;
  description: string;
  delay?: number;
  children: ReactNode;
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  const cappedDelay = Math.min(delay, 0.16);
  return (
    <motion.article
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
      whileInView={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-24px", amount: "some" }}
      transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay: cappedDelay }}
      className={`group relative flex flex-col justify-between overflow-hidden rounded-[1.5rem] border border-border bg-card p-6 transition-[transform,border-color,box-shadow] duration-200 ease-out hover:border-foreground/15 [@media(hover:hover)]:hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 sm:p-7 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/11%),var(--elev-sm)] hover:[box-shadow:inset_0_0.5px_0_oklch(1_0_0/20%),var(--elev-md)] ${className}`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-foreground/[0.035] opacity-0 blur-3xl transition-opacity duration-300 group-hover:opacity-100"
      />

      <div className="relative mb-6">{children}</div>

      <div className="relative grid gap-1.5">
        {badge ? (
          <span className="mb-0.5 inline-flex w-fit items-center gap-1.5 font-sans text-[12px] font-medium text-muted-foreground antialiased">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400/80" />
            {badge}
          </span>
        ) : null}
        <h3 className="type-title-3 text-[1.0625rem]">{title}</h3>
        <p className="type-footnote max-w-[44ch] leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </motion.article>
  );
}

function CalendarSyncStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  const rows = isEn
    ? [
        { time: "10:00", label: "Available", free: true },
        { time: "11:00", label: "Client meeting", free: false, source: "Google" },
        { time: "12:30", label: "Available", free: true },
        { time: "14:00", label: "Site visit", free: false, source: "Apple" },
      ]
    : [
        { time: "10:00", label: "Müsait", free: true },
        { time: "11:00", label: "Müşteri görüşmesi", free: false, source: "Google" },
        { time: "12:30", label: "Müsait", free: true },
        { time: "14:00", label: "Şantiye kontrolü", free: false, source: "Apple" },
      ];

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="mb-3.5 flex items-center justify-between gap-2 border-white/[0.06] border-b pb-3">
        <span className="type-caption font-medium text-foreground/90">
          {isEn ? "Thursday, Nov 14" : "14 Kasım Perşembe"}
        </span>
        <div className="type-micro flex items-center gap-3 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-foreground/70" />
            Google
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-foreground/45" />
            Apple
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-foreground/25" />
            Outlook
          </span>
        </div>
      </div>

      <div className="grid gap-2">
        {rows.map((r) => (
          <div
            key={r.time}
            className={`flex items-center gap-3 rounded-xl px-3 py-2 transition-[border-color,opacity,background-color] duration-200 ${
              r.free
                ? "border border-white/[0.07] border-l-2 border-l-emerald-400/35 bg-card/85 group-hover:border-white/[0.13] group-hover:border-l-emerald-400"
                : "border border-transparent bg-foreground/[0.03] opacity-65 group-hover:opacity-45"
            }`}>
            <span className="tnum type-caption w-11 shrink-0 font-mono text-muted-foreground">{r.time}</span>
            {r.free ? (
              <span className="flex flex-1 items-center justify-between gap-2">
                <span className="type-caption font-medium text-foreground/90">{r.label}</span>
                <span className="size-1.5 rounded-full bg-emerald-400" />
              </span>
            ) : (
              <span className="flex flex-1 items-center justify-between gap-2">
                <span className="type-caption truncate text-muted-foreground line-through decoration-foreground/25">
                  {r.label}
                </span>
                <span className="type-micro font-mono text-muted-foreground/75">{r.source}</span>
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function RemindersStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  return (
    <div className="relative flex min-h-[14.25rem] flex-col justify-center gap-3 overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="w-full rounded-2xl border border-white/[0.09] bg-card px-3.5 py-2.5 shadow-[var(--elev-sm)] transition-transform duration-200 ease-out motion-safe:group-hover:-translate-y-0.5">
        <div className="type-micro mb-1 flex items-center justify-between text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground/80">
            <MessageSquareIcon className="size-3" aria-hidden="true" />
            SMS
          </span>
          <span className="inline-flex items-center gap-1 tnum">
            <span>11:04</span>
            <CheckIcon
              className="size-3 text-muted-foreground/70 transition-[transform,color] duration-200 motion-safe:scale-[0.92] motion-safe:group-hover:scale-100 group-hover:text-emerald-400"
              aria-hidden="true"
            />
          </span>
        </div>
        <p className="type-caption leading-relaxed text-foreground/95">
          {isEn
            ? "Your appointment with Selin Aydın tomorrow at 14:30 is confirmed. Moda St. No:18."
            : "Selin Aydın ile yarın 14:30 randevunuz onaylandı. Moda Cad. No:18."}
        </p>
      </div>

      <div className="w-full rounded-2xl border border-white/[0.07] bg-card/80 px-3.5 py-2.5 transition-transform duration-200 ease-out motion-safe:group-hover:translate-y-0.5">
        <div className="type-micro mb-1 flex items-center justify-between text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 font-medium text-foreground/80">
            <MailIcon className="size-3" aria-hidden="true" />
            {isEn ? "Email" : "E-posta"}
          </span>
          <span className="inline-flex items-center gap-1 tnum">
            <span>12:30</span>
            <CheckIcon
              className="size-3 text-muted-foreground/70 transition-[transform,color] duration-200 motion-safe:scale-[0.92] motion-safe:group-hover:scale-100 group-hover:text-emerald-400"
              aria-hidden="true"
            />
          </span>
        </div>
        <p className="type-caption leading-relaxed text-foreground/90">
          {isEn
            ? "Reminder: Your 14:30 appointment today is in 2 hours."
            : "Hatırlatma: Bugün 14:30 randevunuza 2 saat kaldı."}
        </p>
      </div>
    </div>
  );
}

function TeamRosterStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  const specialists = isEn
    ? [
        { id: "nil", initials: "NÖ", name: "Nil Öztürk", role: "Color specialist", next: "10:30" },
        { id: "deniz", initials: "DA", name: "Deniz Arı", role: "Cut & styling", next: "11:15" },
        { id: "ece", initials: "EY", name: "Ece Yalın", role: "Care", next: "13:00" },
      ]
    : [
        { id: "nil", initials: "NÖ", name: "Nil Öztürk", role: "Renk uzmanı", next: "10:30" },
        { id: "deniz", initials: "DA", name: "Deniz Arı", role: "Kesim", next: "11:15" },
        { id: "ece", initials: "EY", name: "Ece Yalın", role: "Bakım", next: "13:00" },
      ];

  const [selected, setSelected] = useState<string>("deniz");
  const { reducedMotion } = useAccessibilityPrefs();

  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-3.5 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="grid gap-1.5">
        {specialists.map((person) => {
          const active = person.id === selected;
          return (
            <button
              key={person.id}
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                setSelected(person.id);
              }}
              className={`tactile relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground"
              }`}>
              {active && (
                <motion.span
                  layoutId="feature-team-active"
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                  className="absolute inset-0 rounded-xl border border-white/[0.11] bg-card shadow-[var(--elev-sm)]"
                />
              )}
              <span
                className={`type-micro relative z-10 grid size-8 shrink-0 place-items-center rounded-lg font-semibold transition-[transform,background-color] duration-200 motion-safe:group-hover:scale-[1.03] ${
                  active ? "bg-foreground text-background" : "bg-foreground/[0.07] text-foreground/80"
                }`}>
                {person.initials}
              </span>
              <span className="relative z-10 min-w-0 flex-1">
                <span className="type-caption block truncate font-medium">{person.name}</span>
                <span className="type-micro block truncate text-muted-foreground">{person.role}</span>
              </span>
              <span
                className={`tnum type-micro relative z-10 rounded-lg px-2 py-0.5 font-sans transition-colors duration-200 ${
                  active
                    ? "bg-foreground/[0.09] text-foreground group-hover:bg-foreground/[0.15]"
                    : "text-muted-foreground/75"
                }`}>
                {person.next}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ApprovalRulesStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="grid gap-3">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.09] bg-card/90 px-3.5 py-3">
          <div className="min-w-0">
            <p className="type-caption truncate font-medium text-foreground">
              {isEn ? "Burak Şahin · First consultation" : "Burak Şahin · İlk muayene"}
            </p>
            <p className="tnum type-micro mt-0.5 text-muted-foreground">
              {isEn ? "Tomorrow · 16:00 · 45 min" : "Yarın · 16:00 · 45 dk"}
            </p>
          </div>
          <span className="type-micro inline-flex shrink-0 items-center gap-1 rounded-lg bg-foreground px-2.5 py-1 font-medium text-background">
            <CheckIcon className="size-3" aria-hidden="true" />
            {isEn ? "Approve" : "Onayla"}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-xl border border-white/[0.07] bg-card/75 p-3">
            <p className="type-micro inline-flex items-center gap-1.5 text-muted-foreground">
              <ShieldCheckIcon className="size-3" aria-hidden="true" />
              {isEn ? "Approval" : "Onay kuralı"}
            </p>
            <p className="type-caption mt-1 font-medium text-foreground/90">
              {isEn ? "Manual confirm" : "Manuel onay"}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-card/75 p-3">
            <p className="type-micro inline-flex items-center gap-1.5 text-muted-foreground">
              <ClockIcon className="size-3" aria-hidden="true" />
              {isEn ? "Buffer" : "Tampon süre"}
            </p>
            <p className="tnum type-caption mt-1 font-medium text-foreground/90">
              {isEn ? "15 min after" : "15 dk ara"}
            </p>
          </div>
          <div className="rounded-xl border border-white/[0.07] bg-card/75 p-3">
            <p className="type-micro text-muted-foreground">{isEn ? "Daily cap" : "Günlük sınır"}</p>
            <p className="tnum type-caption mt-1 font-medium text-foreground/90">
              {isEn ? "Max 6 / day" : "En fazla 6 / gün"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

const GROUP_SEATS = Array.from({ length: 8 }, (_, idx) => idx < 6);

function GroupRecurringStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  const cadences = isEn
    ? [
        { id: "weekly" as const, label: "Weekly", dates: ["Nov 12", "Nov 19", "Nov 26", "Dec 3"] },
        { id: "biweekly" as const, label: "Biweekly", dates: ["Nov 12", "Nov 26", "Dec 10", "Dec 24"] },
      ]
    : [
        { id: "weekly" as const, label: "Haftalık", dates: ["12 Kas", "19 Kas", "26 Kas", "3 Ara"] },
        { id: "biweekly" as const, label: "15 günde bir", dates: ["12 Kas", "26 Kas", "10 Ara", "24 Ara"] },
      ];

  const [cadence, setCadence] = useState<"weekly" | "biweekly">("weekly");
  const { reducedMotion } = useAccessibilityPrefs();
  const activeCadence = cadences.find((item) => item.id === cadence) ?? cadences[0];

  return (
    <div className="relative flex min-h-[12.25rem] flex-col justify-between gap-3.5 overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="rounded-xl border border-white/[0.08] bg-card/85 p-3 transition-colors group-hover:border-white/[0.12]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="type-caption truncate font-medium text-foreground/95">
              {isEn ? "Pilates group session" : "Pilates grup seansı"}
            </p>
            <p className="tnum type-micro font-mono text-muted-foreground">
              {isEn ? "Tue · 19:00 · 50 min" : "Salı · 19:00 · 50 dk"}
            </p>
          </div>
          <span className="type-micro tnum inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-background/80 px-2 py-1 font-mono text-foreground/90">
            <UsersIcon className="size-3 text-muted-foreground" aria-hidden="true" />
            <span>6/8</span>
            <span className="size-1.5 rounded-full bg-emerald-400" />
          </span>
        </div>

        <div
          className="mt-2.5 grid grid-cols-8 gap-1"
          aria-label={isEn ? "6 of 8 seats filled" : "8 kişilik kontenjanın 6'sı dolu"}>
          {GROUP_SEATS.map((filled, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-colors duration-300 ${
                filled ? "bg-foreground/80" : "bg-foreground/[0.09]"
              }`}
            />
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="type-micro inline-flex items-center gap-1.5 font-medium text-muted-foreground">
            <RepeatIcon className="size-3" aria-hidden="true" />
            <span>{isEn ? "Recurring series" : "Tekrarlanan seri"}</span>
          </span>

          <div className="inline-flex items-center rounded-lg border border-white/[0.07] bg-card/70 p-0.5">
            {cadences.map((item) => {
              const active = item.id === cadence;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setCadence(item.id);
                  }}
                  className={`tactile type-micro relative rounded-md px-2 py-0.5 transition-colors ${
                    active ? "font-medium text-background" : "text-muted-foreground hover:text-foreground"
                  }`}>
                  {active && (
                    <motion.span
                      layoutId="feature-recurring-cadence"
                      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                      className="absolute inset-0 rounded-md bg-foreground"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {activeCadence.dates.map((date, idx) => (
            <div
              key={date}
              className={`rounded-lg border px-2 py-1.5 text-center transition-colors ${
                idx === 0
                  ? "border-white/[0.13] bg-card text-foreground shadow-[var(--elev-sm)]"
                  : "border-white/[0.07] bg-card/60 text-foreground/80"
              }`}>
              <span className="tnum type-micro block font-medium font-mono">{date}</span>
              <span className="tnum block font-mono text-[10px] text-muted-foreground">19:00</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const OTP_DIGITS = ["4", "8", "2", "9", "1", "6"] as const;

function PhoneOtpStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  return (
    <div className="relative flex min-h-[12.25rem] flex-col justify-center gap-4 overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-5 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="flex items-center justify-between gap-2">
        <span className="tnum type-caption font-mono text-foreground/85">+90 532 418 •• 12</span>
        <span className="tnum type-micro font-mono text-muted-foreground">01:42</span>
      </div>

      <div
        className="grid grid-cols-6 gap-2"
        aria-label={isEn ? "6-digit verification code preview" : "6 haneli doğrulama kodu önizlemesi"}>
        {OTP_DIGITS.map((digit, idx) => (
          <div
            key={idx}
            className={`tnum grid h-12 place-items-center rounded-xl border font-mono font-semibold text-base transition-all duration-300 ${
              idx === OTP_DIGITS.length - 1
                ? "border-foreground/35 bg-card text-foreground shadow-[var(--elev-sm)] group-hover:border-foreground/55"
                : "border-white/[0.08] bg-card/85 text-foreground/90"
            }`}>
            {digit}
          </div>
        ))}
      </div>
    </div>
  );
}

const LOYALTY_STAMPS = [true, true, true, true, false] as const;

function CustomerCrmStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  return (
    <div className="relative grid gap-3 overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="type-micro grid size-9 shrink-0 place-items-center rounded-xl bg-foreground/10 font-semibold text-foreground">
            ZK
          </span>
          <div className="min-w-0">
            <p className="type-caption truncate font-medium text-foreground">Zeynep Kaya</p>
            <p className="tnum type-micro font-mono text-muted-foreground">+90 532 418 •• 12</p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 font-sans text-[12px] font-medium text-foreground/90 antialiased">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400/80" />
          {isEn ? "Regular" : "Düzenli"}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/[0.07] bg-card/80 p-2.5 transition-colors duration-200 group-hover:border-white/[0.12]">
          <p className="tnum type-caption font-semibold text-foreground">8</p>
          <p className="type-micro text-muted-foreground">{isEn ? "Visits" : "Ziyaret"}</p>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-card/80 p-2.5 transition-colors duration-200 group-hover:border-white/[0.12]">
          <p className="tnum type-caption font-semibold text-foreground">₺9.600</p>
          <p className="type-micro text-muted-foreground">{isEn ? "Total" : "Toplam"}</p>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-card/80 p-2.5 transition-colors duration-200 group-hover:border-white/[0.12]">
          <p className="tnum type-caption font-semibold text-foreground">₺0</p>
          <p className="type-micro text-muted-foreground">{isEn ? "Balance" : "Bakiye"}</p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-card/65 px-3 py-2 transition-[transform,border-color] duration-200 ease-out motion-safe:group-hover:translate-x-0.5 group-hover:border-white/[0.14]">
        <p className="type-micro truncate text-muted-foreground transition-colors duration-200 group-hover:text-foreground/90">
          {isEn ? '"No allergies, prefers afternoons"' : '"Alerji yok, öğleden sonra tercih ediyor"'}
        </p>
        <div className="flex shrink-0 items-center gap-1.5 text-muted-foreground/80" aria-hidden="true">
          <span className="grid size-6 place-items-center rounded-md border border-white/[0.08] bg-background/80">
            <MessageSquareIcon className="size-3" />
          </span>
          <span className="grid size-6 place-items-center rounded-md border border-white/[0.08] bg-background/80">
            <PhoneIcon className="size-3" />
          </span>
        </div>
      </div>
    </div>
  );
}

function LoyaltyStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  return (
    <div className="relative flex min-h-[12.25rem] flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="flex items-center justify-between gap-2">
        <span className="type-caption font-medium text-foreground">
          {isEn ? "Loyalty Card" : "Sadakat Kartı"}
        </span>
        <span className="tnum type-micro font-mono text-muted-foreground">
          {isEn ? "4 / 5 visits" : "4 / 5 ziyaret"}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2">
        {LOYALTY_STAMPS.map((filled, idx) => (
          <div
            key={idx}
            className={`grid aspect-square place-items-center rounded-xl transition-[border-color,background-color,opacity] duration-200 ${
              filled
                ? "bg-foreground/90 text-background shadow-[var(--elev-sm)] group-hover:bg-foreground"
                : "border border-emerald-400/50 border-dashed bg-emerald-500/10 font-sans font-semibold text-emerald-300 text-xs tabular-nums group-hover:border-emerald-400/80 group-hover:bg-emerald-500/15"
            }`}>
            {filled ? <CheckIcon className="size-4" aria-hidden="true" /> : "%20"}
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-white/[0.07] bg-card/75 px-3 py-2 text-center">
        <p className="type-micro text-muted-foreground">
          {isEn ? "1 more visit unlocks 20% reward" : "1 ziyaret sonra %20 ödül açılır"}
        </p>
      </div>
    </div>
  );
}

function CouponStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  return (
    <div className="relative flex min-h-[12.25rem] flex-col justify-between gap-3 overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.14] border-dashed bg-card/85 px-3 py-2.5 transition-colors duration-200 group-hover:border-emerald-400/40">
        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-foreground text-xs tracking-wider">
          <TicketPercentIcon className="size-3.5 text-emerald-300" aria-hidden="true" />
          HOSGELDIN15
        </span>
        <span className="tnum type-caption font-sans font-semibold text-emerald-300 transition-colors duration-200 group-hover:text-emerald-200">
          −₺180
        </span>
      </div>

      <div className="grid gap-1.5 rounded-xl border border-white/[0.07] bg-card/70 px-3 py-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="type-micro text-muted-foreground">{isEn ? "Session total" : "Hizmet tutarı"}</span>
          <div className="flex items-baseline gap-2">
            <span className="tnum type-micro text-muted-foreground line-through">₺1.200</span>
            <span className="tnum type-title-3 text-base font-semibold text-foreground">₺1.020</span>
          </div>
        </div>
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="type-micro">{isEn ? "Redemptions" : "Kullanım"}</span>
          <span className="tnum type-micro font-mono">{isEn ? "14 / 50 used" : "14 / 50 kullanım"}</span>
        </div>
      </div>
    </div>
  );
}

function FinanceLedgerStage({ locale }: { locale: Locale }) {
  const isEn = locale === "en";
  return (
    <div className="relative grid gap-3 overflow-hidden rounded-2xl border border-white/[0.07] bg-background/85 p-4 [box-shadow:inset_0_0.5px_0_oklch(1_0_0/8%)]">
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/[0.07] bg-card/80 p-2.5">
          <p className="type-micro text-muted-foreground">{isEn ? "Income" : "Gelir"}</p>
          <p className="tnum type-caption mt-0.5 font-semibold text-foreground">₺48.400</p>
        </div>
        <div className="rounded-xl border border-white/[0.07] bg-card/80 p-2.5">
          <p className="type-micro text-muted-foreground">{isEn ? "Expense" : "Gider"}</p>
          <p className="tnum type-caption mt-0.5 font-semibold text-foreground/85">₺12.150</p>
        </div>
        <div className="origin-bottom rounded-xl border border-white/[0.14] bg-card p-2.5 shadow-[var(--elev-sm)] transition-[transform,border-color] duration-200 ease-out motion-safe:group-hover:scale-y-[1.03] group-hover:border-emerald-400/35">
          <p className="type-micro text-muted-foreground">{isEn ? "Net" : "Net"}</p>
          <p className="tnum type-caption mt-0.5 font-semibold text-emerald-300">₺36.250</p>
        </div>
      </div>

      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-card/75 px-3 py-2">
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-emerald-400" />
            <span className="type-micro truncate text-foreground/90">
              {isEn ? "Facial care · Cash" : "Cilt Bakımı · Nakit"}
            </span>
          </span>
          <span className="tnum type-micro shrink-0 font-mono font-medium text-emerald-300">+₺1.200</span>
        </div>
        <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-card/65 px-3 py-2">
          <span className="inline-flex min-w-0 items-center gap-2">
            <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground" />
            <span className="type-micro truncate text-muted-foreground">
              {isEn ? "Fixed cost · Rent" : "Sabit Gider · Kira"}
            </span>
          </span>
          <span className="tnum type-micro shrink-0 font-mono text-muted-foreground">-₺4.500</span>
        </div>
      </div>
    </div>
  );
}

export function FeatureTour({ content, locale }: { content: FeatureTourContent; locale: Locale }) {
  return (
    <section
      id="ozellikler"
      className="mx-auto max-w-6xl scroll-mt-24 px-4 py-20 sm:px-6 lg:py-24"
      aria-labelledby="ozellik-title">
      <Reveal onView className="mb-10 grid max-w-2xl gap-3">
        <h2 id="ozellik-title" className="type-title-1">
          {content.title}
        </h2>
        <p className="type-body max-w-[50ch] text-muted-foreground">{content.subtitle}</p>
      </Reveal>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-12">
        <FeatureCard
          className="lg:col-span-7"
          title={content.cards.calendarSync.title}
          description={content.cards.calendarSync.description}
          delay={0}>
          <CalendarSyncStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-5"
          title={content.cards.reminders.title}
          description={content.cards.reminders.description}
          delay={0.04}>
          <RemindersStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-5"
          title={content.cards.teamRoster.title}
          description={content.cards.teamRoster.description}
          delay={0.06}>
          <TeamRosterStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-7"
          title={content.cards.approvalRules.title}
          description={content.cards.approvalRules.description}
          delay={0.08}>
          <ApprovalRulesStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-7"
          badge={content.cards.customerCrm.badge}
          title={content.cards.customerCrm.title}
          description={content.cards.customerCrm.description}
          delay={0.1}>
          <CustomerCrmStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-5"
          badge={content.cards.loyalty.badge}
          title={content.cards.loyalty.title}
          description={content.cards.loyalty.description}
          delay={0.12}>
          <LoyaltyStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-5"
          badge={content.cards.coupons.badge}
          title={content.cards.coupons.title}
          description={content.cards.coupons.description}
          delay={0.14}>
          <CouponStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-7"
          badge={content.cards.financeLedger.badge}
          title={content.cards.financeLedger.title}
          description={content.cards.financeLedger.description}
          delay={0.16}>
          <FinanceLedgerStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-6"
          title={content.cards.groupRecurring.title}
          description={content.cards.groupRecurring.description}
          delay={0.18}>
          <GroupRecurringStage locale={locale} />
        </FeatureCard>

        <FeatureCard
          className="lg:col-span-6"
          title={content.cards.phoneOtp.title}
          description={content.cards.phoneOtp.description}
          delay={0.2}>
          <PhoneOtpStage locale={locale} />
        </FeatureCard>
      </div>
    </section>
  );
}
