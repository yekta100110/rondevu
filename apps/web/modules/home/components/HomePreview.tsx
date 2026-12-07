"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BellIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  ChartNoAxesColumnIcon,
  ClockIcon,
  LayersIcon,
  LayoutListIcon,
  MailIcon,
  PlusIcon,
  SearchIcon,
  UserRoundCogIcon,
  UsersIcon,
  WalletIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { DemoAppointment, HomeContent } from "../home-content";
import { Wordmark } from "./BrandLogo";
import { CountUp, REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "./motion";

type PreviewTab = "today" | "bookings" | "stats" | "customers" | "cash";

const WORKSPACE_TABS: { id: PreviewTab; urlPath: string }[] = [
  { id: "today", urlPath: "rondevu.org/bugun" },
  { id: "bookings", urlPath: "rondevu.org/bookings" },
  { id: "stats", urlPath: "rondevu.org/istatistik" },
  { id: "customers", urlPath: "rondevu.org/musteriler" },
  { id: "cash", urlPath: "rondevu.org/kasa" },
];

const T0 = 540;
const T1 = 1080;
const PX = 46 / 60;
const SIDEBAR_ICONS = [
  [CalendarDaysIcon, LayoutListIcon, ChartNoAxesColumnIcon, UsersIcon, WalletIcon],
  [LayersIcon, ClockIcon, UserRoundCogIcon],
] as const;
const NOTE_ICONS = [CalendarCheckIcon, MailIcon, BellIcon] as const;

export const fmtMinutes = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function StatusBadge({ status, label }: { status: DemoAppointment["status"]; label: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 font-sans font-medium text-[12px] leading-[1.35] tracking-[0.005em] antialiased ${
        status === "done"
          ? "text-muted-foreground"
          : status === "pending"
            ? "text-foreground/90"
            : "text-foreground"
      }`}>
      <span
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${
          status === "confirmed"
            ? "bg-emerald-500/90"
            : status === "done"
              ? "bg-muted-foreground/60"
              : "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset"
        }`}
      />
      {label}
    </span>
  );
}

function useNowMinute() {
  const [m, setM] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => {
      const d = new Date();
      setM(d.getHours() * 60 + d.getMinutes());
    };
    tick();
    const id = setInterval(tick, 30000);
    return () => clearInterval(id);
  }, []);
  return m;
}

function Timeline({
  items,
  selected,
  onSelect,
}: {
  items: DemoAppointment[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const now = useNowMinute();
  const nowTop = now === null || now < T0 || now > T1 ? null : 12 + (now - T0) * PX;
  const hours: number[] = [];
  for (let m = T0; m <= T1 - 30; m += 60) hours.push(m);
  return (
    <div className="relative pr-3 pb-3 pl-16" style={{ height: 24 + (T1 - T0) * PX }}>
      {hours.map((m) => (
        <div
          key={m}
          className="absolute inset-x-0 border-border border-t"
          style={{ top: 12 + (m - T0) * PX, left: 64 }}>
          <span className="absolute -top-2 -left-14 font-sans text-[12px] text-muted-foreground tabular-nums antialiased">
            {fmtMinutes(m)}
          </span>
        </div>
      ))}
      {items.map((a, i) => {
        const on = a.id === selected;
        return (
          <motion.button
            key={a.id}
            type="button"
            tabIndex={-1}
            disabled={a.block}
            onClick={() => {
              triggerHaptic("selection");
              onSelect(a.id);
            }}
            initial={{ opacity: 0, x: -8 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ ...SPRINGS.default, delay: 0.04 + i * 0.03 }}
            className={`tactile group/ev absolute right-3 left-[68px] z-[1] flex items-center gap-3 overflow-hidden rounded-lg border pr-3 pl-4 text-left transition-[border-color,background-color] duration-200 ${
              a.block
                ? "cursor-default border-border border-dashed bg-[repeating-linear-gradient(-45deg,var(--muted)_0_6px,transparent_6px_12px)] text-muted-foreground"
                : on
                  ? "border-foreground bg-accent"
                  : "border-border bg-card hover:border-foreground/30 hover:bg-accent"
            }`}
            style={{ top: 12 + (a.start - T0) * PX + 2, height: (a.end - a.start) * PX - 4 }}>
            <span
              className={`absolute inset-y-2 left-1.5 w-[3px] rounded-full transition-colors ${
                on
                  ? "bg-foreground"
                  : a.block
                    ? "bg-transparent"
                    : "bg-border group-hover/ev:bg-foreground/40"
              }`}
            />
            <span className="min-w-0 flex-1 truncate text-[13px] leading-none">
              <span className="font-medium">{a.client}</span>
              {a.service && <span className="text-muted-foreground"> · {a.service}</span>}
            </span>
            <span className="hidden shrink-0 font-sans text-[12px] text-muted-foreground tabular-nums antialiased sm:inline">
              {fmtMinutes(a.start)} – {fmtMinutes(a.end)}
            </span>
          </motion.button>
        );
      })}
      {nowTop !== null && now !== null && (
        <motion.div
          className="pointer-events-none absolute right-3 left-14 h-0 border-foreground border-t"
          animate={{ top: nowTop }}
          transition={{ duration: 1, ease: "linear" }}>
          <span className="absolute -top-[3.5px] -left-[3px] size-1.5 rounded-full bg-foreground" />
          <span className="absolute -top-2 -left-[54px] bg-background px-1 font-medium font-sans text-[12px] tabular-nums antialiased">
            {fmtMinutes(now)}
          </span>
        </motion.div>
      )}
    </div>
  );
}

function TodayPanelBody({ content, dateLabel }: { content: HomeContent["preview"]; dateLabel: string }) {
  const [selected, setSelected] = useState("a3");
  const appointment = content.appointments.find((a) => a.id === selected) ?? content.appointments[0];
  const f = content.statFormats;
  const stats = [
    { to: 5, format: (v: number) => `${v} ${f.bookings}` },
    {
      to: 225,
      format: (v: number) =>
        `${Math.floor(v / 60)} ${f.hours} ${String(v % 60).padStart(2, "0")} ${f.minutes}`,
    },
    { to: 82, format: (v: number) => `%${v}` },
    { to: 37, format: (v: number) => String(v) },
  ];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-semibold text-2xl tracking-tight">{content.today}</p>
          <p className="min-h-5 text-muted-foreground text-sm">{dateLabel}</p>
        </div>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 font-medium text-primary-foreground text-sm">
          <PlusIcon className="size-4" />
          {content.newBooking}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {content.stats.map((s, i) => (
          <div
            key={s.label}
            className="grid gap-1 rounded-xl border border-border bg-card px-4 py-3 shadow-[inset_0_0.5px_0_oklch(1_0_0/10%)]">
            <span className="text-muted-foreground text-sm">{s.label}</span>
            <CountUp
              to={stats[i].to}
              format={stats[i].format}
              className="font-medium text-xl tabular-nums tracking-tight sm:text-2xl"
            />
            <span className="truncate text-muted-foreground text-xs">{s.sub}</span>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
          <div className="flex items-center justify-between border-border border-b px-4 py-2.5">
            <span className="font-medium text-sm">{content.timeline}</span>
            <span className="font-sans text-[12px] text-muted-foreground tabular-nums antialiased">
              09:00 – 18:00
            </span>
          </div>
          <Timeline items={content.appointments} selected={selected} onSelect={setSelected} />
        </div>
        <div className="hidden rounded-xl border border-border bg-card p-4 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)] lg:block">
          <AnimatePresence mode="wait">
            <motion.div
              key={appointment.id}
              className="grid gap-4"
              initial={{ opacity: 0, y: 6, filter: "blur(4px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -6, filter: "blur(4px)" }}
              transition={SPRINGS.snappy}>
              <div>
                <StatusBadge status={appointment.status} label={content.status[appointment.status]} />
              </div>
              <div>
                <p className="font-medium text-lg tracking-tight">{appointment.client}</p>
                <p className="text-muted-foreground text-sm">{appointment.service}</p>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-border border-t pt-4 font-sans text-[13px] tabular-nums antialiased">
                <dt className="text-muted-foreground">{content.time}</dt>
                <dd className="font-medium text-foreground">
                  {fmtMinutes(appointment.start)} – {fmtMinutes(appointment.end)}
                </dd>
                <dt className="text-muted-foreground">{content.duration}</dt>
                <dd className="font-medium text-foreground">
                  {appointment.end - appointment.start} {content.minutes}
                </dd>
              </dl>
              <p className="rounded-md border border-border bg-muted/50 px-3 py-2.5 text-sm">
                {appointment.note}
              </p>
              <div className="flex flex-wrap gap-2">
                {appointment.status === "pending" && (
                  <span className="inline-flex h-7 items-center rounded-md bg-primary px-2.5 font-medium text-primary-foreground text-xs">
                    {content.confirm}
                  </span>
                )}
                <span className="inline-flex h-7 items-center rounded-md border border-border px-2.5 font-medium text-xs">
                  {content.reschedule}
                </span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function BookingsPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const rows = isEn
    ? [
        {
          time: "10:30",
          client: "Selin Yılmaz",
          service: "Facial care",
          staff: "Nil Öztürk",
          status: "confirmed" as const,
        },
        {
          time: "12:00",
          client: "Emre Koç",
          service: "Haircut & style",
          staff: "Deniz Arı",
          status: "confirmed" as const,
        },
        {
          time: "14:30",
          client: "Zeynep Arslan",
          service: "Hair coloring",
          staff: "Nil Öztürk",
          status: "pending" as const,
        },
        {
          time: "16:15",
          client: "Burak Şahin",
          service: "Consultation",
          staff: "Ece Yalın",
          status: "done" as const,
        },
      ]
    : [
        {
          time: "10:30",
          client: "Selin Yılmaz",
          service: "Cilt bakımı",
          staff: "Nil Öztürk",
          status: "confirmed" as const,
        },
        {
          time: "12:00",
          client: "Emre Koç",
          service: "Kesim & bakım",
          staff: "Deniz Arı",
          status: "confirmed" as const,
        },
        {
          time: "14:30",
          client: "Zeynep Arslan",
          service: "Saç boyama",
          staff: "Nil Öztürk",
          status: "pending" as const,
        },
        {
          time: "16:15",
          client: "Burak Şahin",
          service: "İlk görüşme",
          staff: "Ece Yalın",
          status: "done" as const,
        },
      ];
  const labels = isEn
    ? { confirmed: "Confirmed", pending: "Pending", done: "Completed" }
    : { confirmed: "Onaylı", pending: "Bekleyen", done: "Tamamlandı" };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-2xl tracking-tight">{isEn ? "Bookings" : "Randevular"}</p>
          <p className="text-muted-foreground text-sm">
            {isEn ? "Upcoming, pending, and past visits" : "Yaklaşan, onay bekleyen ve geçmiş randevular"}
          </p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1 text-xs">
          <span className="rounded-lg bg-foreground px-2.5 py-1 font-medium text-background tnum">
            {isEn ? "Upcoming · 5" : "Yaklaşan · 5"}
          </span>
          <span className="px-2.5 py-1 text-muted-foreground tnum">
            {isEn ? "Pending · 1" : "Bekleyen · 1"}
          </span>
          <span className="px-2.5 py-1 text-muted-foreground">{isEn ? "Past" : "Geçmiş"}</span>
        </div>
      </div>

      <div className="grid gap-2.5">
        {rows.map((row) => (
          <div
            key={row.time + row.client}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
            <div className="flex items-center gap-3.5">
              <span className="rounded-lg border border-border bg-background/80 px-2.5 py-1 font-sans text-[12px] font-medium tabular-nums antialiased">
                {row.time}
              </span>
              <div>
                <p className="font-medium text-sm">{row.client}</p>
                <p className="font-sans text-[12px] text-muted-foreground antialiased">
                  {row.service} · {row.staff}
                </p>
              </div>
            </div>
            <StatusBadge status={row.status} label={labels[row.status]} />
          </div>
        ))}
      </div>
    </div>
  );
}

const TREND_BARS = [38, 52, 46, 64, 72, 58, 84, 76, 68, 92, 81, 88, 74, 96] as const;

function StatsPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const kpis = isEn
    ? [
        { label: "Estimated revenue", value: "₺48.400", sub: "+14% vs last period" },
        { label: "Bookings", value: "42", sub: "38 completed" },
        { label: "Occupancy", value: "84%", sub: "Peak: Sat 14:00" },
        { label: "No-show rate", value: "3.2%", sub: "Reminders active" },
      ]
    : [
        { label: "Tahmini ciro", value: "₺48.400", sub: "Önceki döneme +%14" },
        { label: "Randevu", value: "42", sub: "38 tamamlandı" },
        { label: "Doluluk", value: "%84", sub: "En yoğun: Cmt 14:00" },
        { label: "Gelmeme", value: "%3,2", sub: "Hatırlatma aktif" },
      ];
  const topServices = isEn
    ? [
        { name: "Facial care", count: "18", share: 88, total: "₺21.600" },
        { name: "Hair coloring", count: "14", share: 68, total: "₺16.800" },
        { name: "Brows & lashes", count: "10", share: 48, total: "₺10.000" },
      ]
    : [
        { name: "Cilt bakımı", count: "18", share: 88, total: "₺21.600" },
        { name: "Saç boyama", count: "14", share: 68, total: "₺16.800" },
        { name: "Kaş & kirpik", count: "10", share: 48, total: "₺10.000" },
      ];

  return (
    <div className="grid gap-4">
      <div>
        <p className="font-semibold text-2xl tracking-tight">{isEn ? "Insights" : "İstatistik"}</p>
        <p className="text-muted-foreground text-sm">
          {isEn ? "Last 30 days performance" : "Son 30 günlük işletme özeti"}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="grid gap-1 rounded-xl border border-border bg-card px-4 py-3 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
            <span className="font-sans text-[12px] text-muted-foreground antialiased">{k.label}</span>
            <span className="font-semibold text-xl tabular-nums tracking-tight">{k.value}</span>
            <span className="truncate font-sans text-[12px] text-muted-foreground antialiased">{k.sub}</span>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        <div className="rounded-xl border border-border bg-card p-4 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
          <div className="mb-4 flex items-center justify-between">
            <span className="font-medium text-sm">
              {isEn ? "14-day booking trend" : "14 günlük randevu trendi"}
            </span>
            <span className="font-sans text-[12px] text-muted-foreground tabular-nums antialiased">42</span>
          </div>
          <div className="flex h-36 items-end gap-1.5">
            {TREND_BARS.map((height, idx) => (
              <motion.span
                key={idx}
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{ ...SPRINGS.default, delay: idx * 0.02 }}
                style={{ height: `${height}%`, transformOrigin: "bottom" }}
                className={`flex-1 rounded-t-md ${
                  idx === TREND_BARS.length - 1 ? "bg-foreground" : "bg-foreground/25"
                }`}
              />
            ))}
          </div>
        </div>
        <div className="grid content-start gap-3 rounded-xl border border-border bg-card p-4 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
          <span className="font-medium text-sm">{isEn ? "Top services" : "En yoğun hizmetler"}</span>
          {topServices.map((s) => (
            <div key={s.name} className="grid gap-1.5">
              <div className="flex items-center justify-between font-sans text-[12px] antialiased">
                <span className="font-medium">{s.name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {s.count} · {s.total}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-foreground/80" style={{ width: `${s.share}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function CustomersPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const rows = [
    { name: "Zeynep Kaya", visits: 8, loyalty: "4/5", spend: "₺9.600", tag: isEn ? "Regular" : "Düzenli" },
    {
      name: "Elif Karaca",
      visits: 5,
      loyalty: "5/5",
      spend: "₺6.100",
      tag: isEn ? "Reward ready" : "Ödül hazır",
    },
    { name: "Mert Aydın", visits: 3, loyalty: "3/5", spend: "₺3.450", tag: isEn ? "Active" : "Aktif" },
    { name: "Selin Yılmaz", visits: 2, loyalty: "2/5", spend: "₺2.200", tag: isEn ? "New" : "Yeni" },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-2xl tracking-tight">{isEn ? "Clients" : "Müşteriler"}</p>
          <p className="text-muted-foreground text-sm">
            {isEn
              ? "Visit history, loyalty stamps, and notes"
              : "Ziyaret geçmişi, sadakat puanları ve notlar"}
          </p>
        </div>
        <div className="inline-flex h-9 items-center gap-2 rounded-xl border border-border bg-card px-3 text-muted-foreground text-xs">
          <SearchIcon className="size-3.5" />
          <span>{isEn ? "Search client or phone..." : "Müşteri veya telefon ara..."}</span>
        </div>
      </div>

      <div className="grid gap-2.5">
        {rows.map((r) => (
          <div
            key={r.name}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
            <div className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-foreground/10 font-semibold text-xs">
                {r.name
                  .split(" ")
                  .map((p) => p[0])
                  .join("")}
              </span>
              <div>
                <p className="font-medium text-sm">{r.name}</p>
                <p className="text-muted-foreground text-xs tnum">
                  {r.visits} {isEn ? "visits" : "ziyaret"} · {isEn ? "Loyalty" : "Sadakat"} {r.loyalty}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-sans text-[12px] font-medium text-muted-foreground antialiased">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500/80" />
                {r.tag}
              </span>
              <span className="font-sans font-semibold text-sm tabular-nums antialiased">{r.spend}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CashPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const entries = isEn
    ? [
        { kind: "income", title: "Facial care · Zeynep Kaya", method: "Card", amount: "+₺1.200" },
        { kind: "income", title: "Hair coloring · Elif Karaca", method: "Cash", amount: "+₺1.850" },
        { kind: "expense", title: "Fixed cost · Studio rent", method: "Transfer", amount: "-₺4.500" },
        { kind: "expense", title: "Supplies · Skincare kit", method: "Card", amount: "-₺1.150" },
      ]
    : [
        { kind: "income", title: "Cilt bakımı · Zeynep Kaya", method: "Kart", amount: "+₺1.200" },
        { kind: "income", title: "Saç boyama · Elif Karaca", method: "Nakit", amount: "+₺1.850" },
        { kind: "expense", title: "Sabit gider · Kira", method: "Havale", amount: "-₺4.500" },
        { kind: "expense", title: "Malzeme · Bakım seti", method: "Kart", amount: "-₺1.150" },
      ];

  return (
    <div className="grid gap-4">
      <div>
        <p className="font-semibold text-2xl tracking-tight">{isEn ? "Cash Register" : "Kasa"}</p>
        <p className="text-muted-foreground text-sm">
          {isEn ? "Daily intake, fixed expenses, and net profit" : "Günlük gelir, sabit giderler ve net kasa"}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
          <p className="text-muted-foreground text-xs">{isEn ? "Income" : "Gelir"}</p>
          <p className="mt-1 font-semibold text-lg tabular-nums sm:text-xl">₺48.400</p>
        </div>
        <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
          <p className="text-muted-foreground text-xs">{isEn ? "Expense" : "Gider"}</p>
          <p className="mt-1 font-semibold text-lg tabular-nums sm:text-xl">₺12.150</p>
        </div>
        <div className="rounded-xl border border-foreground/20 bg-card px-4 py-3 shadow-[inset_0_0.5px_0_oklch(1_0_0/12%)]">
          <p className="text-muted-foreground text-xs">{isEn ? "Net Cash" : "Net Kasa"}</p>
          <p className="mt-1 font-semibold text-emerald-400 text-lg tabular-nums sm:text-xl">₺36.250</p>
        </div>
      </div>
      <div className="grid gap-2">
        {entries.map((entry) => (
          <div
            key={entry.title}
            className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  entry.kind === "income" ? "bg-emerald-400" : "bg-muted-foreground"
                }`}
              />
              <div className="min-w-0">
                <p className="truncate font-medium text-sm">{entry.title}</p>
                <p className="text-muted-foreground text-xs">{entry.method}</p>
              </div>
            </div>
            <span
              className={`shrink-0 font-sans font-semibold text-sm tabular-nums antialiased ${
                entry.kind === "income" ? "text-emerald-400" : "text-muted-foreground"
              }`}>
              {entry.amount}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Notifications({ items, now }: { items: HomeContent["preview"]["notifications"]; now: string }) {
  const [i, setI] = useState(0);
  const { reducedMotion } = useAccessibilityPrefs();
  useEffect(() => {
    if (reducedMotion) return;
    const id = setInterval(() => setI((x) => (x + 1) % items.length), 3400);
    return () => clearInterval(id);
  }, [items.length, reducedMotion]);
  const note = items[i];
  const Icon = NOTE_ICONS[i % NOTE_ICONS.length];
  return (
    <div
      className="pointer-events-none absolute -right-2 -bottom-6 z-10 w-[272px] sm:-right-6 sm:bottom-10"
      aria-live="polite">
      <AnimatePresence mode="popLayout">
        <motion.div
          key={i}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.94, filter: "blur(6px)" }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96, filter: "blur(6px)" }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
          className="material-thin flex items-center gap-3 rounded-2xl p-3 shadow-[var(--elev-lg)]">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-foreground text-background">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-sm">{note.title}</span>
            <span className="block truncate text-muted-foreground text-xs tabular-nums">{note.body}</span>
          </span>
          <span className="ml-auto self-start font-sans text-[12px] text-muted-foreground antialiased">
            {now}
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** Static sample data only: the landing page must never read real accounts. */
export function HomePreview({ content, locale }: { content: HomeContent["preview"]; locale: "tr" | "en" }) {
  const [activeTab, setActiveTab] = useState<PreviewTab>("today");
  const [dateLabel, setDateLabel] = useState("");
  const { reducedMotion } = useAccessibilityPrefs();

  useEffect(() => {
    setDateLabel(
      new Date().toLocaleDateString(locale === "tr" ? "tr-TR" : "en-GB", {
        day: "numeric",
        month: "long",
        weekday: "long",
      })
    );
  }, [locale]);

  const activeUrl = WORKSPACE_TABS.find((t) => t.id === activeTab)?.urlPath ?? content.url;
  const workspaceItems = content.sidebar[0]?.items ?? [];

  return (
    <figure aria-label={content.caption} className="relative">
      <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-[0_24px_64px_-32px_rgba(0,0,0,0.22)] dark:shadow-none">
        <div className="flex items-center border-border border-b px-4 py-2.5">
          <span className="flex gap-1.5" aria-hidden="true">
            <i className="size-2.5 rounded-full bg-border" />
            <i className="size-2.5 rounded-full bg-border" />
            <i className="size-2.5 rounded-full bg-border" />
          </span>
          <span className="mx-auto rounded-md border border-border px-3 py-0.5 font-sans text-[12px] text-muted-foreground antialiased">
            {activeUrl}
          </span>
          <span className="w-[42px]" />
        </div>

        <div className="flex gap-1 overflow-x-auto border-border border-b px-3 py-2 md:hidden">
          {WORKSPACE_TABS.map((tab, idx) => {
            const label = workspaceItems[idx]?.label ?? tab.id;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveTab(tab.id);
                }}
                className={`tactile shrink-0 rounded-lg px-3 py-1.5 font-medium text-xs transition-colors ${
                  active
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}>
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex h-[520px] md:h-[600px] lg:h-[620px]">
          <aside className="hidden h-full w-56 shrink-0 flex-col border-border border-r bg-sidebar md:flex">
            <div className="flex h-16 items-center justify-center border-sidebar-border/60 border-b">
              <Wordmark className="h-[26px] w-auto" />
            </div>
            <div className="grid gap-4 p-2 pt-3">
              {content.sidebar.map((group, g) => (
                <div key={group.label} className="grid gap-0.5">
                  <span className="px-2 pb-1 font-medium text-muted-foreground text-xs">{group.label}</span>
                  {group.items.map((item, i) => {
                    const Icon = SIDEBAR_ICONS[g]?.[i] ?? CalendarDaysIcon;
                    const tabMeta = g === 0 ? WORKSPACE_TABS[i] : undefined;
                    if (!tabMeta) {
                      return (
                        <div
                          key={item.label}
                          aria-disabled="true"
                          className="flex h-8 cursor-default items-center gap-2 rounded-md px-2 text-muted-foreground text-sm opacity-60">
                          <Icon className="size-4" />
                          <span className="flex-1 truncate">{item.label}</span>
                        </div>
                      );
                    }
                    const active = activeTab === tabMeta.id;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        aria-current={active ? "page" : undefined}
                        onClick={() => {
                          triggerHaptic("selection");
                          setActiveTab(tabMeta.id);
                        }}
                        className={`tactile relative flex h-8 items-center gap-2 rounded-md px-2 text-left text-sm transition-colors ${
                          active
                            ? "font-medium text-sidebar-accent-foreground"
                            : "text-muted-foreground hover:text-foreground"
                        }`}>
                        {active && (
                          <motion.span
                            layoutId="home-preview-nav-pill"
                            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                            className="absolute inset-0 rounded-md bg-sidebar-accent"
                          />
                        )}
                        <Icon className="relative z-10 size-4" />
                        <span className="relative z-10 flex-1 truncate">{item.label}</span>
                        {item.badge && (
                          <span className="relative z-10 font-sans text-[12px] tabular-nums antialiased">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </aside>

          <div className="h-full min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 md:p-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeTab}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, filter: "blur(4px)" }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, filter: "blur(4px)" }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
                {activeTab === "today" ? (
                  <TodayPanelBody content={content} dateLabel={dateLabel} />
                ) : activeTab === "bookings" ? (
                  <BookingsPreviewBody locale={locale} />
                ) : activeTab === "stats" ? (
                  <StatsPreviewBody locale={locale} />
                ) : activeTab === "customers" ? (
                  <CustomersPreviewBody locale={locale} />
                ) : (
                  <CashPreviewBody locale={locale} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
      <Notifications items={content.notifications} now={content.now} />
      <figcaption className="sr-only">{content.caption}</figcaption>
    </figure>
  );
}
