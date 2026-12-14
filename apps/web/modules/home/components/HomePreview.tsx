"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BellIcon,
  CalendarCheckIcon,
  CalendarIcon,
  ChartNoAxesColumnIcon,
  ClockIcon,
  CreditCardIcon,
  ExternalLinkIcon,
  LayersIcon,
  LayoutDashboardIcon,
  MailIcon,
  MapPinIcon,
  PlusIcon,
  SearchIcon,
  UserCheckIcon,
  UsersIcon,
  VideoIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { DemoAppointment, HomeContent } from "../home-content";
import { Wordmark } from "./BrandLogo";
import { CountUp, REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "./motion";

type PreviewTab = "today" | "bookings" | "customers" | "stats" | "cash" | "event-types";

const WORKSPACE_TABS: { id: PreviewTab; urlPath: string }[] = [
  { id: "today", urlPath: "rondevu.org/bugun" },
  { id: "bookings", urlPath: "rondevu.org/bookings/upcoming" },
  { id: "customers", urlPath: "rondevu.org/musteriler" },
  { id: "stats", urlPath: "rondevu.org/istatistik" },
  { id: "cash", urlPath: "rondevu.org/kasa" },
];

const SETUP_TABS: Partial<Record<number, { id: PreviewTab; urlPath: string }>> = {
  0: { id: "event-types", urlPath: "rondevu.org/event-types" },
};

const T0 = 540;
const T1 = 1080;
const PX = 46 / 60;
const SIDEBAR_ICONS = [
  [LayoutDashboardIcon, CalendarIcon, UserCheckIcon, ChartNoAxesColumnIcon, CreditCardIcon],
  [LayersIcon, ClockIcon, UsersIcon],
] as const;
const NOTE_ICONS = [CalendarCheckIcon, MailIcon, BellIcon] as const;

const CARD_SURFACE =
  "rounded-xl border border-white/[0.08] bg-[#19191D] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]";

export const fmtMinutes = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export function StatusBadge({ status, label }: { status: DemoAppointment["status"]; label: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 font-medium font-sans text-[12px] leading-[1.35] tracking-[0.005em] antialiased ${
        status === "done" ? "text-zinc-400" : status === "pending" ? "text-amber-200/95" : "text-zinc-100"
      }`}>
      <span
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${
          status === "confirmed"
            ? "bg-emerald-400"
            : status === "done"
              ? "bg-zinc-500"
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
          className="absolute inset-x-0 border-white/[0.06] border-t"
          style={{ top: 12 + (m - T0) * PX, left: 64 }}>
          <span className="absolute -top-2 -left-14 font-sans text-[11.5px] text-zinc-500 tabular-nums antialiased">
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
            className={`tactile group/ev absolute right-3 left-[68px] z-[1] flex items-center gap-3 overflow-hidden rounded-lg border pr-3 pl-4 text-left transition-[transform,border-color,background-color] duration-150 active:scale-[0.985] ${
              a.block
                ? "cursor-default border-white/[0.08] border-dashed bg-[repeating-linear-gradient(-45deg,rgba(255,255,255,0.03)_0_6px,transparent_6px_12px)] text-zinc-500"
                : on
                  ? "border-white/35 bg-white/[0.09] text-zinc-50 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                  : "border-white/[0.08] bg-[#151518] text-zinc-200 hover:border-white/20 hover:bg-white/[0.05]"
            }`}
            style={{ top: 12 + (a.start - T0) * PX + 2, height: (a.end - a.start) * PX - 4 }}>
            <span
              className={`absolute inset-y-2 left-1.5 w-[3px] rounded-full transition-colors ${
                on ? "bg-white" : a.block ? "bg-transparent" : "bg-white/20 group-hover/ev:bg-white/45"
              }`}
            />
            <span className="min-w-0 flex-1 truncate text-[13px] leading-none">
              <span className="font-medium">{a.client}</span>
              {a.service && <span className="text-zinc-400"> · {a.service}</span>}
            </span>
            <span className="hidden shrink-0 font-sans text-[12px] text-zinc-400 tabular-nums antialiased sm:inline">
              {fmtMinutes(a.start)} – {fmtMinutes(a.end)}
            </span>
          </motion.button>
        );
      })}
      {nowTop !== null && now !== null && (
        <motion.div
          className="pointer-events-none absolute right-3 left-14 h-0 border-white/80 border-t"
          animate={{ top: nowTop }}
          transition={{ duration: 1, ease: "linear" }}>
          <span className="absolute -top-[3.5px] -left-[3px] size-1.5 rounded-full bg-white" />
          <span className="absolute -top-2 -left-[54px] bg-[#19191D] px-1 font-medium font-sans text-[11.5px] text-zinc-200 tabular-nums antialiased">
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
          <p className="font-semibold text-[22px] text-zinc-50 leading-tight tracking-[-0.02em]">
            {content.today}
          </p>
          <p className="min-h-5 text-[13px] text-zinc-400">{dateLabel}</p>
        </div>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-50 px-3 font-medium text-[#121214] text-xs shadow-[0_1px_2px_rgba(0,0,0,0.4)]">
          <PlusIcon className="size-3.5" />
          {content.newBooking}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {content.stats.map((s, i) => (
          <div key={s.label} className={`grid gap-1 px-4 py-3 ${CARD_SURFACE}`}>
            <span className="text-[12px] text-zinc-400">{s.label}</span>
            <CountUp
              to={stats[i].to}
              format={stats[i].format}
              className="font-semibold text-xl text-zinc-50 tabular-nums tracking-[-0.02em] sm:text-[22px]"
            />
            <span className="truncate text-[11.5px] text-zinc-500">{s.sub}</span>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_292px]">
        <div className={`overflow-hidden ${CARD_SURFACE}`}>
          <div className="flex items-center justify-between border-white/[0.07] border-b px-4 py-2.5">
            <span className="font-medium text-[13px] text-zinc-200">{content.timeline}</span>
            <span className="font-sans text-[12px] text-zinc-400 tabular-nums antialiased">
              09:00 – 18:00
            </span>
          </div>
          <Timeline items={content.appointments} selected={selected} onSelect={setSelected} />
        </div>
        <div className={`hidden p-4 lg:block ${CARD_SURFACE}`}>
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
                <p className="font-semibold text-[17px] text-zinc-50 tracking-[-0.015em]">
                  {appointment.client}
                </p>
                <p className="text-[13px] text-zinc-400">{appointment.service}</p>
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-white/[0.08] border-t pt-3.5 font-sans text-[12.5px] tabular-nums antialiased">
                <dt className="text-zinc-500">{content.time}</dt>
                <dd className="font-medium text-zinc-100">
                  {fmtMinutes(appointment.start)} – {fmtMinutes(appointment.end)}
                </dd>
                <dt className="text-zinc-500">{content.duration}</dt>
                <dd className="font-medium text-zinc-100">
                  {appointment.end - appointment.start} {content.minutes}
                </dd>
              </dl>
              <p className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-[13px] text-zinc-300 leading-relaxed">
                {appointment.note}
              </p>
              <div className="flex flex-wrap gap-2">
                {appointment.status === "pending" && (
                  <span className="inline-flex h-7 items-center rounded-md bg-zinc-50 px-2.5 font-medium text-[#121214] text-xs">
                    {content.confirm}
                  </span>
                )}
                <span className="inline-flex h-7 items-center rounded-md border border-white/[0.12] bg-white/[0.04] px-2.5 font-medium text-xs text-zinc-200">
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
          <p className="font-semibold text-[22px] text-zinc-50 leading-tight tracking-[-0.02em]">
            {isEn ? "Bookings" : "Randevular"}
          </p>
          <p className="text-[13px] text-zinc-400">
            {isEn ? "Upcoming, pending, and past visits" : "Yaklaşan, onay bekleyen ve geçmiş randevular"}
          </p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-xl border border-white/[0.08] bg-[#19191D] p-1 text-xs">
          <span className="rounded-lg bg-zinc-50 px-2.5 py-1 font-medium text-[#121214] tabular-nums">
            {isEn ? "Upcoming · 5" : "Yaklaşan · 5"}
          </span>
          <span className="px-2.5 py-1 text-zinc-400 tabular-nums">
            {isEn ? "Pending · 1" : "Bekleyen · 1"}
          </span>
          <span className="px-2.5 py-1 text-zinc-400">{isEn ? "Past" : "Geçmiş"}</span>
        </div>
      </div>

      <div className="grid gap-2.5">
        {rows.map((row) => (
          <div
            key={row.time + row.client}
            className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${CARD_SURFACE}`}>
            <div className="flex items-center gap-3.5">
              <span className="rounded-lg border border-white/[0.08] bg-[#121214] px-2.5 py-1 font-medium font-sans text-[12px] text-zinc-200 tabular-nums antialiased">
                {row.time}
              </span>
              <div>
                <p className="font-medium text-sm text-zinc-100">{row.client}</p>
                <p className="font-sans text-[12px] text-zinc-400 antialiased">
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

function EventTypesPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const services = isEn
    ? [
        {
          title: "Initial Assessment",
          slug: "/duru-klinik/ilk-gorusme",
          duration: "45 min",
          price: "₺1.200",
          mode: "inPerson" as const,
          modeLabel: "In person",
        },
        {
          title: "Online Follow-up",
          slug: "/duru-klinik/online-kontrol",
          duration: "30 min",
          price: "₺850",
          mode: "online" as const,
          modeLabel: "Online video",
        },
        {
          title: "Deep Skincare Session",
          slug: "/duru-klinik/cilt-bakimi",
          duration: "60 min",
          price: "₺1.650",
          mode: "inPerson" as const,
          modeLabel: "In person",
        },
        {
          title: "Quick Check-in",
          slug: "/duru-klinik/kisa-kontrol",
          duration: "20 min",
          price: "Free",
          mode: "online" as const,
          modeLabel: "Phone / Online",
        },
      ]
    : [
        {
          title: "İlk Değerlendirme Görüşmesi",
          slug: "/duru-klinik/ilk-gorusme",
          duration: "45 dk",
          price: "₺1.200",
          mode: "inPerson" as const,
          modeLabel: "Yüz yüze",
        },
        {
          title: "Online Kontrol Seansı",
          slug: "/duru-klinik/online-kontrol",
          duration: "30 dk",
          price: "₺850",
          mode: "online" as const,
          modeLabel: "Online görüşme",
        },
        {
          title: "Kapsamlı Bakım & Uygulama",
          slug: "/duru-klinik/kapsamli-bakim",
          duration: "60 dk",
          price: "₺1.650",
          mode: "inPerson" as const,
          modeLabel: "Yüz yüze",
        },
        {
          title: "Kısa Ön Görüşme",
          slug: "/duru-klinik/on-gorusme",
          duration: "20 dk",
          price: "Ücretsiz",
          mode: "online" as const,
          modeLabel: "Telefon / Online",
        },
      ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-[22px] text-zinc-50 leading-tight tracking-[-0.02em]">
            {isEn ? "Booking Types" : "Randevu Türleri"}
          </p>
          <p className="text-[13px] text-zinc-400">
            {isEn
              ? "Share booking links with duration, price, and location rules"
              : "Süre, ücret ve konum kurallarıyla paylaşılabilir randevu bağlantıları"}
          </p>
        </div>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-50 px-3 font-medium text-[#121214] text-xs">
          <PlusIcon className="size-3.5" />
          {isEn ? "New" : "Yeni"}
        </span>
      </div>

      <div className="grid gap-2.5">
        {services.map((s) => (
          <div
            key={s.slug}
            className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 ${CARD_SURFACE}`}>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="truncate font-medium text-sm text-zinc-100">{s.title}</p>
                <span className="hidden font-mono text-[11.5px] text-zinc-500 sm:inline">{s.slug}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-zinc-400">
                <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#121214] px-2 py-0.5 tabular-nums">
                  <ClockIcon className="size-3 text-zinc-400" />
                  {s.duration}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#121214] px-2 py-0.5">
                  {s.mode === "online" ? (
                    <VideoIcon className="size-3 text-zinc-400" />
                  ) : (
                    <MapPinIcon className="size-3 text-zinc-400" />
                  )}
                  {s.modeLabel}
                </span>
                <span className="font-medium text-zinc-200 tabular-nums">{s.price}</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-flex h-5 w-9 items-center justify-end rounded-full bg-emerald-500/85 p-0.5">
                <span className="size-4 rounded-full bg-white shadow-sm" />
              </span>
              <span className="inline-flex size-7 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-400">
                <ExternalLinkIcon className="size-3.5" />
              </span>
            </div>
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
        <p className="font-semibold text-[22px] text-zinc-50 leading-tight tracking-[-0.02em]">
          {isEn ? "Insights" : "İstatistik"}
        </p>
        <p className="text-[13px] text-zinc-400">
          {isEn ? "Last 30 days performance" : "Son 30 günlük işletme özeti"}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className={`grid gap-1 px-4 py-3 ${CARD_SURFACE}`}>
            <span className="font-sans text-[12px] text-zinc-400 antialiased">{k.label}</span>
            <span className="font-semibold text-xl text-zinc-50 tabular-nums tracking-[-0.02em]">
              {k.value}
            </span>
            <span className="truncate font-sans text-[11.5px] text-zinc-500 antialiased">{k.sub}</span>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        <div className={`p-4 ${CARD_SURFACE}`}>
          <div className="mb-4 flex items-center justify-between">
            <span className="font-medium text-sm text-zinc-200">
              {isEn ? "14-day booking trend" : "14 günlük randevu trendi"}
            </span>
            <span className="font-sans text-[12px] text-zinc-400 tabular-nums antialiased">42</span>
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
                  idx === TREND_BARS.length - 1 ? "bg-zinc-100" : "bg-white/20"
                }`}
              />
            ))}
          </div>
        </div>
        <div className={`grid content-start gap-3 p-4 ${CARD_SURFACE}`}>
          <span className="font-medium text-sm text-zinc-200">
            {isEn ? "Top services" : "En yoğun hizmetler"}
          </span>
          {topServices.map((s) => (
            <div key={s.name} className="grid gap-1.5">
              <div className="flex items-center justify-between font-sans text-[12px] antialiased">
                <span className="font-medium text-zinc-200">{s.name}</span>
                <span className="text-zinc-400 tabular-nums">
                  {s.count} · {s.total}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div className="h-full rounded-full bg-zinc-200" style={{ width: `${s.share}%` }} />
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
          <p className="font-semibold text-[22px] text-zinc-50 leading-tight tracking-[-0.02em]">
            {isEn ? "Customers" : "Müşteriler"}
          </p>
          <p className="text-[13px] text-zinc-400">
            {isEn
              ? "Visit history, loyalty stamps, and notes"
              : "Ziyaret geçmişi, sadakat puanları ve notlar"}
          </p>
        </div>
        <div className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#19191D] px-3 text-xs text-zinc-400">
          <SearchIcon className="size-3.5" />
          <span>{isEn ? "Search client or phone..." : "Müşteri veya telefon ara..."}</span>
        </div>
      </div>

      <div className="grid gap-2.5">
        {rows.map((r) => (
          <div
            key={r.name}
            className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${CARD_SURFACE}`}>
            <div className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-white/[0.08] font-semibold text-xs text-zinc-100">
                {r.name
                  .split(" ")
                  .map((p) => p[0])
                  .join("")}
              </span>
              <div>
                <p className="font-medium text-sm text-zinc-100">{r.name}</p>
                <p className="text-xs text-zinc-400 tabular-nums">
                  {r.visits} {isEn ? "visits" : "ziyaret"} · {isEn ? "Loyalty" : "Sadakat"} {r.loyalty}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-medium font-sans text-[12px] text-zinc-400 antialiased">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />
                {r.tag}
              </span>
              <span className="font-sans font-semibold text-sm text-zinc-100 tabular-nums antialiased">
                {r.spend}
              </span>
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
        <p className="font-semibold text-[22px] text-zinc-50 leading-tight tracking-[-0.02em]">
          {isEn ? "Cash Register" : "Kasa"}
        </p>
        <p className="text-[13px] text-zinc-400">
          {isEn ? "Daily intake, fixed expenses, and net profit" : "Günlük gelir, sabit giderler ve net kasa"}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className={`px-4 py-3 ${CARD_SURFACE}`}>
          <p className="text-xs text-zinc-400">{isEn ? "Income" : "Gelir"}</p>
          <p className="mt-1 font-semibold text-lg text-zinc-50 tabular-nums sm:text-xl">₺48.400</p>
        </div>
        <div className={`px-4 py-3 ${CARD_SURFACE}`}>
          <p className="text-xs text-zinc-400">{isEn ? "Expense" : "Gider"}</p>
          <p className="mt-1 font-semibold text-lg text-zinc-50 tabular-nums sm:text-xl">₺12.150</p>
        </div>
        <div className="rounded-xl border border-emerald-400/20 bg-[#19191D] px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <p className="text-xs text-zinc-400">{isEn ? "Net Cash" : "Net Kasa"}</p>
          <p className="mt-1 font-semibold text-emerald-400 text-lg tabular-nums sm:text-xl">₺36.250</p>
        </div>
      </div>
      <div className="grid gap-2">
        {entries.map((entry) => (
          <div
            key={entry.title}
            className={`flex items-center justify-between gap-3 px-4 py-3 ${CARD_SURFACE}`}>
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`size-2 shrink-0 rounded-full ${
                  entry.kind === "income" ? "bg-emerald-400" : "bg-zinc-500"
                }`}
              />
              <div className="min-w-0">
                <p className="truncate font-medium text-sm text-zinc-100">{entry.title}</p>
                <p className="text-xs text-zinc-500">{entry.method}</p>
              </div>
            </div>
            <span
              className={`shrink-0 font-sans font-semibold text-sm tabular-nums antialiased ${
                entry.kind === "income" ? "text-emerald-400" : "text-zinc-400"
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
      className="pointer-events-none absolute -right-2 -bottom-6 z-10 w-[276px] sm:-right-6 sm:bottom-10"
      aria-live="polite">
      <AnimatePresence mode="popLayout">
        <motion.div
          key={i}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.94, filter: "blur(6px)" }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96, filter: "blur(6px)" }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
          className="flex items-center gap-3 rounded-2xl border border-white/[0.12] bg-[#18181B]/90 p-3 text-zinc-100 shadow-[0_20px_48px_-16px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-xl">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-50 text-[#121214]">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-sm text-zinc-50">{note.title}</span>
            <span className="block truncate text-xs text-zinc-400 tabular-nums">{note.body}</span>
          </span>
          <span className="ml-auto self-start font-sans text-[11.5px] text-zinc-500 antialiased">{now}</span>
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

  const allTabs = [...WORKSPACE_TABS, ...(SETUP_TABS[0] ? [SETUP_TABS[0]] : [])];
  const activeUrl = allTabs.find((t) => t.id === activeTab)?.urlPath ?? content.url;
  const workspaceItems = content.sidebar[0]?.items ?? [];
  const setupItems = content.sidebar[1]?.items ?? [];
  const mobileTabs: { id: PreviewTab; label: string }[] = [
    ...WORKSPACE_TABS.map((tab, idx) => ({ id: tab.id, label: workspaceItems[idx]?.label ?? tab.id })),
    ...(SETUP_TABS[0]
      ? [
          {
            id: SETUP_TABS[0].id,
            label: setupItems[0]?.label ?? (locale === "en" ? "Booking Types" : "Randevu Türleri"),
          },
        ]
      : []),
  ];

  return (
    <figure aria-label={content.caption} className="relative">
      <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-[#121214] text-[#F4F4F2] shadow-[0_32px_80px_-28px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.08)]">
        {/* Window chrome */}
        <div className="flex items-center border-white/[0.07] border-b bg-[#161619]/90 px-4 py-2.5 backdrop-blur-md">
          <span className="flex gap-1.5" aria-hidden="true">
            <i className="size-2.5 rounded-full bg-white/15" />
            <i className="size-2.5 rounded-full bg-white/15" />
            <i className="size-2.5 rounded-full bg-white/15" />
          </span>
          <span className="mx-auto rounded-md border border-white/[0.08] bg-[#121214]/90 px-3 py-0.5 font-sans text-[12px] text-zinc-400 antialiased">
            {activeUrl}
          </span>
          <span className="hidden items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[11px] text-zinc-500 sm:inline-flex">
            ⌘K
          </span>
        </div>

        {/* Mobile tab switcher */}
        <div className="flex gap-1 overflow-x-auto border-white/[0.07] border-b bg-[#141414] px-3 py-2 md:hidden">
          {mobileTabs.map((tab) => {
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
                className={`tactile shrink-0 rounded-lg px-3 py-1.5 font-medium text-xs transition-colors active:scale-[0.97] ${
                  active
                    ? "bg-zinc-50 text-[#121214]"
                    : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
                }`}>
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex h-[520px] md:h-[600px] lg:h-[620px]">
          {/* Real rOndevu dark sidebar (#141414) */}
          <aside className="hidden h-full w-56 shrink-0 flex-col border-white/[0.07] border-r bg-[#141414] md:flex">
            <div className="flex h-14 items-center px-4 border-white/[0.06] border-b">
              <Wordmark className="h-[22px] w-auto text-zinc-50" />
            </div>
            <div className="grid flex-1 content-start gap-5 p-2.5 pt-3.5">
              {content.sidebar.map((group, g) => (
                <div key={group.label} className="grid gap-0.5">
                  <span className="px-2.5 pb-1 font-medium text-[11px] text-zinc-500 uppercase tracking-[0.06em]">
                    {group.label}
                  </span>
                  {group.items.map((item, i) => {
                    const Icon = SIDEBAR_ICONS[g]?.[i] ?? LayoutDashboardIcon;
                    const tabMeta = g === 0 ? WORKSPACE_TABS[i] : SETUP_TABS[i];
                    if (!tabMeta) {
                      return (
                        <div
                          key={item.label}
                          aria-disabled="true"
                          className="flex h-8 cursor-default items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] text-zinc-500 opacity-75">
                          <Icon className="size-4 shrink-0" />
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
                        className={`tactile relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-left text-[13.5px] transition-[color,transform] duration-150 active:scale-[0.98] ${
                          active ? "font-medium text-zinc-50" : "text-zinc-400 hover:text-zinc-200"
                        }`}>
                        {active && (
                          <motion.span
                            layoutId="home-preview-nav-pill"
                            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                            className="absolute inset-0 rounded-lg bg-white/[0.09] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                          />
                        )}
                        <Icon className="relative z-10 size-4 shrink-0" />
                        <span className="relative z-10 flex-1 truncate">{item.label}</span>
                        {item.badge && (
                          <span className="relative z-10 rounded-md bg-white/[0.1] px-1.5 py-0.5 font-medium font-sans text-[11px] text-zinc-200 tabular-nums antialiased">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            {/* Workspace profile footer */}
            <div className="border-white/[0.07] border-t p-2.5">
              <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/[0.1] font-semibold text-[11px] text-zinc-100">
                  DK
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[12.5px] text-zinc-100">Duru Klinik</p>
                  <p className="truncate font-mono text-[10.5px] text-zinc-500">rondevu.org/duru-klinik</p>
                </div>
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-emerald-400" />
              </div>
            </div>
          </aside>

          {/* Main workspace canvas (#121214) */}
          <div className="h-full min-w-0 flex-1 overflow-y-auto overscroll-contain bg-[#121214] p-4 md:p-6">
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
                ) : activeTab === "customers" ? (
                  <CustomersPreviewBody locale={locale} />
                ) : activeTab === "stats" ? (
                  <StatsPreviewBody locale={locale} />
                ) : activeTab === "cash" ? (
                  <CashPreviewBody locale={locale} />
                ) : (
                  <EventTypesPreviewBody locale={locale} />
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
