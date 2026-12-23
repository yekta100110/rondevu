"use client";

import { AnimatePresence, m } from "framer-motion";
import {
  ArrowUpRightIcon,
  CalendarDaysIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  DownloadIcon,
  ExternalLinkIcon,
  FilterIcon,
  GlobeIcon,
  ListIcon,
  MapPinIcon,
  MessageCircleIcon,
  PhoneIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  StarIcon,
  TicketPercentIcon,
  VideoIcon,
} from "lucide-react";
import { useState } from "react";
import type { DemoAppointment, HomeContent } from "../home-content";
import { CountUp, REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "./motion";

export type PreviewTab =
  | "today"
  | "bookings"
  | "customers"
  | "incentives-reviews"
  | "stats"
  | "cash"
  | "event-types"
  | "availability"
  | "team";

export const CARD_SURFACE = "surface-card rounded-xl";

export const fmtMinutes = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export type DemoStatus = DemoAppointment["status"] | "cancelled";

/** Zero-pill status indicator matching real dashboard `StatusBadge`. */
export function StatusBadge({ status, label }: { status: DemoStatus; label: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 font-medium font-sans text-[12px] leading-[1.35] tracking-[0.005em] antialiased ${
        status === "confirmed"
          ? "text-foreground"
          : status === "pending"
            ? "text-foreground/90"
            : "text-muted-foreground"
      } ${status === "cancelled" ? "line-through decoration-muted-foreground/50" : ""}`}>
      <span
        aria-hidden="true"
        className={`size-1.5 shrink-0 rounded-full ${
          status === "confirmed"
            ? "bg-emerald-500/90"
            : status === "done"
              ? "bg-muted-foreground/60"
              : status === "cancelled"
                ? "bg-muted-foreground/35"
                : "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset"
        }`}
      />
      {label}
    </span>
  );
}

function DemoSegmented<T extends string>({
  value,
  options,
  onChange,
  label,
  layoutId,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  layoutId: string;
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex h-7 items-center gap-0.5 rounded-lg bg-foreground/[0.06] p-0.5 dark:bg-foreground/[0.08]">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              if (!on) {
                triggerHaptic("selection");
                onChange(o.value);
              }
            }}
            className={`tactile relative h-full rounded-[7px] px-2 font-mono text-[11px] transition-colors duration-150 ${
              on ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}>
            {on && (
              <m.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-[7px] bg-card shadow-xs"
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                aria-hidden="true"
              />
            )}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const T0 = 540;
const T1 = 1080;
const PX = 42 / 60;
const DEMO_NOW_MINUTE = 855; // 14:15

function Timeline({
  items,
  selected,
  onSelect,
  nowLabel,
}: {
  items: DemoAppointment[];
  selected: string;
  onSelect: (id: string) => void;
  nowLabel: string;
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  const nowTop = 12 + (DEMO_NOW_MINUTE - T0) * PX;
  const hours: number[] = [];
  for (let m = T0; m <= T1 - 30; m += 60) hours.push(m);

  return (
    <div className="relative pr-3 pb-3 pl-14" style={{ height: 22 + (T1 - T0) * PX }}>
      {hours.map((m) => (
        <div
          key={m}
          className="absolute inset-x-0 border-border/60 border-t"
          style={{ top: 12 + (m - T0) * PX, left: 56 }}>
          <span className="type-micro tnum absolute -top-2 -left-12 font-mono text-muted-foreground">
            {fmtMinutes(m)}
          </span>
        </div>
      ))}
      {items.map((a, i) => {
        const on = a.id === selected;
        const barColor = a.block
          ? "bg-transparent"
          : a.status === "pending"
            ? "bg-[var(--signal-warn)]"
            : on
              ? "bg-foreground"
              : "bg-foreground/30 group-hover/ev:bg-foreground/60";
        return (
          <m.button
            key={a.id}
            type="button"
            disabled={a.block}
            onClick={() => {
              triggerHaptic("selection");
              onSelect(a.id);
            }}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: 0 }}
            transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.default, delay: 0.03 + i * 0.025 }}
            className={`tactile group/ev absolute right-3 left-[60px] z-[1] flex items-center gap-2.5 overflow-hidden rounded-lg border pr-2.5 pl-3.5 text-left transition-[transform,border-color,background-color] duration-150 active:scale-[0.985] ${
              a.block
                ? "cursor-default border-border/70 border-dashed bg-muted/40 text-muted-foreground"
                : on
                  ? "border-foreground/30 bg-foreground/[0.07] text-foreground shadow-[inset_0_1px_0_var(--glass-specular)]"
                  : "border-border/80 bg-background/80 text-foreground/90 hover:border-foreground/20 hover:bg-muted/50"
            }`}
            style={{ top: 12 + (a.start - T0) * PX + 2, height: (a.end - a.start) * PX - 4 }}>
            <span
              className={`absolute inset-y-1.5 left-1.5 w-[2.5px] rounded-full transition-colors ${barColor}`}
            />
            <span className="min-w-0 flex-1 truncate text-[12.5px] leading-none">
              <span className="font-medium">{a.client}</span>
              {a.service && <span className="text-muted-foreground"> · {a.service}</span>}
            </span>
            <span className="type-micro tnum hidden shrink-0 font-mono text-muted-foreground sm:inline">
              {fmtMinutes(a.start)} – {fmtMinutes(a.end)}
            </span>
          </m.button>
        );
      })}
      <div
        className="pointer-events-none absolute right-3 left-12 h-0 border-foreground/75 border-t"
        style={{ top: nowTop }}>
        <span className="absolute -top-[3.5px] -left-[3px] size-1.5 rounded-full bg-foreground" />
        <span className="type-micro tnum absolute -top-2 -left-[46px] rounded bg-card px-1 font-medium font-mono text-foreground">
          {nowLabel}
        </span>
      </div>
    </div>
  );
}

const TODAY_PERIOD_DATA = {
  today: {
    revenue: 6850,
    revSubTr: "5 randevu · +%14",
    revSubEn: "5 bookings · +14%",
    occupancy: 82,
    occSubTr: "6,5 / 8 sa",
    occSubEn: "6.5 / 8 h",
    net: 4200,
    netSubTr: "Gelir ₺5.350 · Gider ₺1.150",
    netSubEn: "Income ₺5.350 · Expense ₺1.150",
    receivable: 1200,
    recSubTr: "1 açık kayıt",
    recSubEn: "1 open balance",
  },
  week: {
    revenue: 34200,
    revSubTr: "28 randevu · +%11",
    revSubEn: "28 bookings · +11%",
    occupancy: 79,
    occSubTr: "31,5 / 40 sa",
    occSubEn: "31.5 / 40 h",
    net: 25450,
    netSubTr: "Gelir ₺30.800 · Gider ₺5.350",
    netSubEn: "Income ₺30.800 · Expense ₺5.350",
    receivable: 2400,
    recSubTr: "2 açık kayıt",
    recSubEn: "2 open balances",
  },
  month: {
    revenue: 138400,
    revSubTr: "114 randevu · +%18",
    revSubEn: "114 bookings · +18%",
    occupancy: 84,
    occSubTr: "134 / 160 sa",
    occSubEn: "134 / 160 h",
    net: 104200,
    netSubTr: "Gelir ₺126.400 · Gider ₺22.200",
    netSubEn: "Income ₺126.400 · Expense ₺22.200",
    receivable: 3650,
    recSubTr: "3 açık kayıt",
    recSubEn: "3 open balances",
  },
} as const;

export function TodayPanelBody({
  content,
  dateLabel,
  locale,
  appointments,
  onConfirmAppointment,
  onNavigate,
}: {
  content: HomeContent["preview"];
  dateLabel: string;
  locale: "tr" | "en";
  appointments: DemoAppointment[];
  onConfirmAppointment: (id: string) => void;
  onNavigate: (tab: PreviewTab) => void;
}) {
  const isEn = locale === "en";
  const { reducedMotion } = useAccessibilityPrefs();
  const [period, setPeriod] = useState<"today" | "week" | "month">("today");
  const [selected, setSelected] = useState("a4");
  const [spinning, setSpinning] = useState(false);

  const appointment = appointments.find((a) => a.id === selected) ?? appointments[0];
  const pendingCount = appointments.filter((a) => !a.block && a.status === "pending").length;
  const activeCount = appointments.filter((a) => !a.block).length;
  const d = TODAY_PERIOD_DATA[period];
  const fmtTl = (v: number) => `₺${v.toLocaleString("tr-TR")}`;

  const handleRefresh = () => {
    triggerHaptic("light");
    setSpinning(true);
    setTimeout(() => setSpinning(false), 500);
  };

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="min-w-0">
          <p className="type-title-2 text-foreground leading-tight">{content.today}</p>
          <p className="type-caption mt-0.5 flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <span>{dateLabel || (isEn ? "Monday, 14 Dec" : "14 Aralık Pazartesi")}</span>
            <span>·</span>
            <span className="tnum">
              {activeCount} {isEn ? "bookings" : "randevu"}
            </span>
            {pendingCount > 0 && (
              <>
                <span>·</span>
                <span className="tnum inline-flex items-center gap-1 text-[var(--signal-warn)]">
                  <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--signal-warn)]" />
                  {pendingCount} {isEn ? "awaiting approval" : "onay bekliyor"}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DemoSegmented
            value={period}
            onChange={setPeriod}
            label={isEn ? "Time range" : "Dönem"}
            layoutId="demo-today-period"
            options={
              isEn
                ? [
                    { value: "today", label: "Today" },
                    { value: "week", label: "This Week" },
                    { value: "month", label: "This Month" },
                  ]
                : [
                    { value: "today", label: "Bugün" },
                    { value: "week", label: "Bu Hafta" },
                    { value: "month", label: "Bu Ay" },
                  ]
            }
          />
          <button
            type="button"
            onClick={handleRefresh}
            aria-label={isEn ? "Refresh" : "Yenile"}
            className="tactile inline-flex size-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:text-foreground">
            <RefreshCwIcon className={`size-3.5 ${spinning ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onNavigate("bookings");
            }}
            className="tactile inline-flex h-7 items-center gap-1 rounded-lg bg-foreground px-2.5 font-medium text-background text-xs transition-opacity hover:opacity-90">
            <PlusIcon className="size-3.5" />
            {content.newBooking}
          </button>
        </div>
      </div>

      {/* 4 equal 3-slot KPI cards matching real /bugun */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onNavigate("stats");
          }}
          className={`tactile group/kpi relative flex min-h-[104px] flex-col justify-between p-3.5 text-left transition-colors hover:border-foreground/25 ${CARD_SURFACE}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="type-caption text-muted-foreground">
              {isEn ? "Expected Revenue" : "Beklenen Ciro"}
            </span>
            <ArrowUpRightIcon className="size-3.5 text-muted-foreground/40 transition-colors group-hover/kpi:text-foreground" />
          </div>
          <CountUp
            to={d.revenue}
            format={fmtTl}
            className="tnum font-semibold text-foreground text-lg tracking-[-0.02em] sm:text-xl"
          />
          <span className="type-micro tnum truncate text-muted-foreground">
            {isEn ? d.revSubEn : d.revSubTr}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onNavigate("availability");
          }}
          className={`tactile group/kpi relative flex min-h-[104px] flex-col justify-between overflow-hidden p-3.5 text-left transition-colors hover:border-foreground/25 ${CARD_SURFACE}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="type-caption text-muted-foreground">
              {isEn ? "Occupancy Rate" : "Doluluk Oranı"}
            </span>
            <ArrowUpRightIcon className="size-3.5 text-muted-foreground/40 transition-colors group-hover/kpi:text-foreground" />
          </div>
          <CountUp
            to={d.occupancy}
            format={(v) => (isEn ? `${v}%` : `%${v}`)}
            className="tnum font-semibold text-foreground text-lg tracking-[-0.02em] sm:text-xl"
          />
          <span className="type-micro tnum truncate text-muted-foreground">
            {isEn ? d.occSubEn : d.occSubTr}
          </span>
          <span className="absolute inset-x-0 bottom-0 h-[2px] bg-muted">
            <m.span
              className="block h-full bg-foreground"
              initial={false}
              animate={{ width: `${d.occupancy}%` }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
            />
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onNavigate("cash");
          }}
          className={`tactile group/kpi relative flex min-h-[104px] flex-col justify-between p-3.5 text-left transition-colors hover:border-foreground/25 ${CARD_SURFACE}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="type-caption text-muted-foreground">
              {isEn ? "Net Income / Expense" : "Net Gelir / Gider"}
            </span>
            <ArrowUpRightIcon className="size-3.5 text-muted-foreground/40 transition-colors group-hover/kpi:text-foreground" />
          </div>
          <CountUp
            to={d.net}
            format={fmtTl}
            className="tnum font-semibold text-foreground text-lg tracking-[-0.02em] sm:text-xl"
          />
          <span className="type-micro tnum truncate text-muted-foreground">
            {isEn ? d.netSubEn : d.netSubTr}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onNavigate("cash");
          }}
          className={`tactile group/kpi relative flex min-h-[104px] flex-col justify-between p-3.5 text-left transition-colors hover:border-foreground/25 ${CARD_SURFACE}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="type-caption inline-flex items-center gap-1.5 text-muted-foreground">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--signal-warn)]" />
              {isEn ? "Receivables" : "Alacak"}
            </span>
            <ArrowUpRightIcon className="size-3.5 text-muted-foreground/40 transition-colors group-hover/kpi:text-foreground" />
          </div>
          <CountUp
            to={d.receivable}
            format={fmtTl}
            className="tnum font-semibold text-foreground text-lg tracking-[-0.02em] sm:text-xl"
          />
          <span className="type-micro tnum truncate text-muted-foreground">
            {isEn ? d.recSubEn : d.recSubTr}
          </span>
        </button>
      </div>

      {/* 8+4 Bento: FullDayTimeline + Interactive Detail */}
      <div className="grid gap-3.5 lg:grid-cols-12">
        <div className={`overflow-hidden lg:col-span-8 ${CARD_SURFACE}`}>
          <div className="flex items-center justify-between border-border/60 border-b px-4 py-2.5">
            <span className="type-footnote font-medium text-foreground">{content.timeline}</span>
            <span className="type-micro tnum inline-flex items-center gap-1.5 font-mono text-muted-foreground">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-foreground" />
              {isEn ? "Now 14:15" : "Şimdi 14:15"}
            </span>
          </div>
          <Timeline
            items={appointments}
            selected={selected}
            onSelect={setSelected}
            nowLabel={fmtMinutes(DEMO_NOW_MINUTE)}
          />
        </div>

        <div className={`hidden p-4 lg:col-span-4 lg:block ${CARD_SURFACE}`}>
          <AnimatePresence mode="wait">
            <m.div
              key={`${appointment.id}-${appointment.status}`}
              className="grid gap-3.5"
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, filter: "blur(4px)" }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, filter: "blur(4px)" }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
              <StatusBadge status={appointment.status} label={content.status[appointment.status]} />
              <div>
                <p className="type-title-3 text-foreground">{appointment.client}</p>
                <p className="type-footnote text-muted-foreground">{appointment.service}</p>
              </div>
              <dl className="type-caption tnum grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 border-border/60 border-t pt-3">
                <dt className="text-muted-foreground">{content.time}</dt>
                <dd className="font-medium text-foreground">
                  {fmtMinutes(appointment.start)} – {fmtMinutes(appointment.end)}
                </dd>
                <dt className="text-muted-foreground">{content.duration}</dt>
                <dd className="font-medium text-foreground">
                  {appointment.end - appointment.start} {content.minutes}
                </dd>
              </dl>
              <p className="type-caption rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-muted-foreground leading-relaxed">
                {appointment.note}
              </p>
              <div className="flex flex-wrap gap-2">
                {appointment.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("success");
                      onConfirmAppointment(appointment.id);
                    }}
                    className="tactile inline-flex h-7 items-center gap-1 rounded-md bg-foreground px-2.5 font-medium text-background text-xs transition-opacity hover:opacity-90">
                    <CheckIcon className="size-3" />
                    {content.confirm}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    onNavigate("bookings");
                  }}
                  className="tactile inline-flex h-7 items-center rounded-md border border-border bg-muted/40 px-2.5 font-medium text-foreground text-xs transition-colors hover:bg-muted">
                  {content.reschedule}
                </button>
              </div>
            </m.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

type BookingFilterTab = "upcoming" | "unconfirmed" | "past" | "cancelled";

export function BookingsPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const [tab, setTab] = useState<BookingFilterTab>("upcoming");
  const [viewMode, setViewMode] = useState<"list" | "calendar">("list");

  const allRows: {
    id: string;
    time: string;
    date: string;
    client: string;
    service: string;
    staff: string;
    status: DemoStatus;
    bucket: BookingFilterTab;
  }[] = isEn
    ? [
        {
          id: "b1",
          time: "10:30",
          date: "Today",
          client: "Selin Yılmaz",
          service: "Facial care",
          staff: "Nil Öztürk",
          status: "confirmed",
          bucket: "upcoming",
        },
        {
          id: "b2",
          time: "12:00",
          date: "Today",
          client: "Emre Koç",
          service: "Haircut & style",
          staff: "Deniz Arı",
          status: "confirmed",
          bucket: "upcoming",
        },
        {
          id: "b3",
          time: "14:30",
          date: "Today",
          client: "Zeynep Arslan",
          service: "Hair coloring",
          staff: "Nil Öztürk",
          status: "pending",
          bucket: "unconfirmed",
        },
        {
          id: "b4",
          time: "16:00",
          date: "Today",
          client: "Burak Şahin",
          service: "Diet session",
          staff: "Ece Yalın",
          status: "confirmed",
          bucket: "upcoming",
        },
        {
          id: "b5",
          time: "09:00",
          date: "Yesterday",
          client: "Elif Karaca",
          service: "Facial care",
          staff: "Nil Öztürk",
          status: "done",
          bucket: "past",
        },
        {
          id: "b6",
          time: "11:15",
          date: "Yesterday",
          client: "Mert Aydın",
          service: "Consultation",
          staff: "Ece Yalın",
          status: "done",
          bucket: "past",
        },
        {
          id: "b7",
          time: "17:00",
          date: "12 Dec",
          client: "Cem Aksoy",
          service: "Haircut & style",
          staff: "Deniz Arı",
          status: "cancelled",
          bucket: "cancelled",
        },
      ]
    : [
        {
          id: "b1",
          time: "10:30",
          date: "Bugün",
          client: "Selin Yılmaz",
          service: "Cilt bakımı",
          staff: "Nil Öztürk",
          status: "confirmed",
          bucket: "upcoming",
        },
        {
          id: "b2",
          time: "12:00",
          date: "Bugün",
          client: "Emre Koç",
          service: "Kesim & bakım",
          staff: "Deniz Arı",
          status: "confirmed",
          bucket: "upcoming",
        },
        {
          id: "b3",
          time: "14:30",
          date: "Bugün",
          client: "Zeynep Arslan",
          service: "Saç boyama",
          staff: "Nil Öztürk",
          status: "pending",
          bucket: "unconfirmed",
        },
        {
          id: "b4",
          time: "16:00",
          date: "Bugün",
          client: "Burak Şahin",
          service: "Diyet görüşmesi",
          staff: "Ece Yalın",
          status: "confirmed",
          bucket: "upcoming",
        },
        {
          id: "b5",
          time: "09:00",
          date: "Dün",
          client: "Elif Karaca",
          service: "Cilt bakımı",
          staff: "Nil Öztürk",
          status: "done",
          bucket: "past",
        },
        {
          id: "b6",
          time: "11:15",
          date: "Dün",
          client: "Mert Aydın",
          service: "İlk görüşme",
          staff: "Ece Yalın",
          status: "done",
          bucket: "past",
        },
        {
          id: "b7",
          time: "17:00",
          date: "12 Ara",
          client: "Cem Aksoy",
          service: "Kesim & bakım",
          staff: "Deniz Arı",
          status: "cancelled",
          bucket: "cancelled",
        },
      ];

  const labels: Record<DemoStatus, string> = isEn
    ? { confirmed: "Confirmed", pending: "Pending", done: "Completed", cancelled: "Cancelled" }
    : { confirmed: "Onaylı", pending: "Bekleyen", done: "Tamamlandı", cancelled: "İptal" };

  const visible =
    tab === "upcoming"
      ? allRows.filter((r) => r.bucket === "upcoming" || r.bucket === "unconfirmed")
      : allRows.filter((r) => r.bucket === tab);

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="type-title-2 text-foreground leading-tight">{isEn ? "Bookings" : "Rezervasyonlar"}</p>
          <p className="type-footnote text-muted-foreground">
            {isEn
              ? "Manage upcoming, unconfirmed, and past appointments"
              : "Yaklaşan, onay bekleyen ve geçmiş rezervasyonlar"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-medium text-muted-foreground text-xs">
            <FilterIcon className="size-3" />
            {isEn ? "Filter" : "Filtre"}
          </span>
          <div className="inline-flex h-7 items-center rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                setViewMode("list");
              }}
              aria-label={isEn ? "List view" : "Liste görünümü"}
              className={`inline-flex size-6 items-center justify-center rounded-md transition-colors ${
                viewMode === "list"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}>
              <ListIcon className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                setViewMode("calendar");
              }}
              aria-label={isEn ? "Calendar view" : "Takvim görünümü"}
              className={`inline-flex size-6 items-center justify-center rounded-md transition-colors ${
                viewMode === "calendar"
                  ? "bg-muted text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}>
              <CalendarDaysIcon className="size-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <DemoSegmented
          value={tab}
          onChange={setTab}
          label={isEn ? "Booking status" : "Rezervasyon sekmesi"}
          layoutId="demo-bookings-tab"
          options={
            isEn
              ? [
                  { value: "upcoming", label: "Upcoming" },
                  { value: "unconfirmed", label: "Unconfirmed · 1" },
                  { value: "past", label: "Past" },
                  { value: "cancelled", label: "Cancelled" },
                ]
              : [
                  { value: "upcoming", label: "Yaklaşan" },
                  { value: "unconfirmed", label: "Onay bekleyen · 1" },
                  { value: "past", label: "Geçmiş" },
                  { value: "cancelled", label: "İptal" },
                ]
          }
        />
      </div>

      <div className={viewMode === "calendar" ? "grid gap-2.5 sm:grid-cols-2" : "grid gap-2"}>
        {visible.map((row) => (
          <div
            key={row.id}
            className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:border-foreground/20 ${CARD_SURFACE}`}>
            <div className="flex items-center gap-3">
              <span className="type-caption tnum rounded-lg border border-border bg-background px-2.5 py-1 font-medium font-mono text-foreground">
                {row.time}
              </span>
              <div>
                <p className="type-callout font-medium text-foreground">{row.client}</p>
                <p className="type-caption text-muted-foreground">
                  {row.date} · {row.service} · {row.staff}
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

type CustomerFilter = "all" | "regular" | "debt" | "loyalty";

export function CustomersPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const { reducedMotion } = useAccessibilityPrefs();
  const [mode, setMode] = useState<"customers" | "feedback">("customers");
  const [filter, setFilter] = useState<CustomerFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("c1");

  const clients = [
    {
      id: "c1",
      name: "Zeynep Kaya",
      phone: "0532 418 22 10",
      visits: 8,
      stamps: 4,
      totalStamps: 5,
      spend: "₺9.600",
      debt: "₺0",
      tags: ["regular", "loyalty"] as CustomerFilter[],
      note: isEn
        ? "Prefers afternoon slots. Sensitive skin product noted."
        : "Öğleden sonra saatlerini tercih ediyor. Hassas cilt ürünü kullanılıyor.",
      lastVisit: isEn ? "3 days ago" : "3 gün önce",
    },
    {
      id: "c2",
      name: "Elif Karaca",
      phone: "0535 902 14 48",
      visits: 5,
      stamps: 5,
      totalStamps: 5,
      spend: "₺6.100",
      debt: "₺0",
      tags: ["regular", "loyalty"] as CustomerFilter[],
      note: isEn
        ? "5/5 loyalty reward unlocked for next session."
        : "5/5 sadakat damgası tamamlandı; sonraki seansta %20 indirim hazır.",
      lastVisit: isEn ? "Today · 09:00" : "Bugün · 09:00",
    },
    {
      id: "c3",
      name: "Mert Aydın",
      phone: "0542 611 38 75",
      visits: 3,
      stamps: 3,
      totalStamps: 5,
      spend: "₺3.450",
      debt: "₺1.200",
      tags: ["debt"] as CustomerFilter[],
      note: isEn
        ? "₺1.200 open balance from last consultation."
        : "Son görüşmeden ₺1.200 açık bakiye kaydı bulunuyor.",
      lastVisit: isEn ? "Today · 10:30" : "Bugün · 10:30",
    },
    {
      id: "c4",
      name: "Selin Yılmaz",
      phone: "0533 774 09 61",
      visits: 2,
      stamps: 2,
      totalStamps: 5,
      spend: "₺2.200",
      debt: "₺0",
      tags: ["regular"] as CustomerFilter[],
      note: isEn ? "Verified phone via SMS OTP." : "Telefon numarasını SMS koduyla doğruladı.",
      lastVisit: isEn ? "5 days ago" : "5 gün önce",
    },
  ];

  const filtered = clients.filter((c) => {
    const matchesFilter = filter === "all" || c.tags.includes(filter);
    const q = query.trim().toLowerCase();
    const matchesQuery = !q || c.name.toLowerCase().includes(q) || c.phone.includes(q);
    return matchesFilter && matchesQuery;
  });

  const activeClient = filtered.find((c) => c.id === selectedId) ?? filtered[0] ?? clients[0];

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <p className="type-title-2 text-foreground leading-tight">{isEn ? "Customers" : "Müşteriler"}</p>
          <span className="type-micro tnum rounded-full border border-border bg-muted/60 px-2 py-0.5 font-mono text-muted-foreground">
            142
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DemoSegmented
            value={mode}
            onChange={setMode}
            label={isEn ? "Customer view" : "Müşteri görünümü"}
            layoutId="demo-customers-mode"
            options={
              isEn
                ? [
                    { value: "customers", label: "Customers" },
                    { value: "feedback", label: "Feedback" },
                  ]
                : [
                    { value: "customers", label: "Müşteriler" },
                    { value: "feedback", label: "Geri Bildirimler" },
                  ]
            }
          />
          <span className="hidden h-7 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-medium text-muted-foreground text-xs sm:inline-flex">
            <SlidersHorizontalIcon className="size-3" />
            {isEn ? "Loyalty" : "Sadakat ayarları"}
          </span>
        </div>
      </div>

      {mode === "feedback" ? (
        <div className="grid gap-2.5">
          {[
            {
              client: "Zeynep Kaya",
              rating: "5.0",
              text: isEn
                ? "WhatsApp reminder arrived right on time, zero waiting at the clinic."
                : "WhatsApp hatırlatması tam zamanında geldi, klinikte hiç beklemedim.",
            },
            {
              client: "Elif Karaca",
              rating: "5.0",
              text: isEn
                ? "Super quick booking from the link without installing any app."
                : "Uygulama indirmeden linkten 20 saniyede randevu aldım, çok rahat.",
            },
          ].map((fb) => (
            <div key={fb.client} className={`grid gap-1.5 p-3.5 ${CARD_SURFACE}`}>
              <div className="flex items-center justify-between">
                <span className="type-callout font-medium text-foreground">{fb.client}</span>
                <span className="type-caption tnum font-mono text-foreground">{fb.rating} / 5</span>
              </div>
              <p className="type-footnote text-muted-foreground">{fb.text}</p>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="relative flex h-8 min-w-[180px] flex-1 items-center gap-2 rounded-lg border border-border bg-card px-2.5 text-muted-foreground text-xs sm:max-w-[240px]">
              <SearchIcon className="size-3.5 shrink-0" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isEn ? "Search client or phone..." : "Müşteri veya telefon ara..."}
                className="w-full bg-transparent text-foreground text-xs outline-none placeholder:text-muted-foreground"
              />
            </label>
            <DemoSegmented
              value={filter}
              onChange={setFilter}
              label={isEn ? "Filter customers" : "Müşteri filtresi"}
              layoutId="demo-customers-filter"
              options={
                isEn
                  ? [
                      { value: "all", label: "All" },
                      { value: "regular", label: "Regular" },
                      { value: "debt", label: "Balance" },
                      { value: "loyalty", label: "Loyalty" },
                    ]
                  : [
                      { value: "all", label: "Tümü" },
                      { value: "regular", label: "Düzenli" },
                      { value: "debt", label: "Alacaklı" },
                      { value: "loyalty", label: "Sadakat" },
                    ]
              }
            />
          </div>

          <div className="grid gap-3 lg:grid-cols-12">
            <div className={`divide-y divide-border/60 overflow-hidden lg:col-span-7 ${CARD_SURFACE}`}>
              {filtered.map((r) => {
                const on = r.id === activeClient.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setSelectedId(r.id);
                    }}
                    className={`tactile flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                      on ? "bg-foreground/[0.06]" : "hover:bg-muted/40"
                    }`}>
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted font-semibold text-foreground text-xs">
                        {r.name
                          .split(" ")
                          .map((p) => p[0])
                          .join("")}
                      </span>
                      <div className="min-w-0">
                        <p className="type-callout truncate font-medium text-foreground">{r.name}</p>
                        <p className="type-micro tnum text-muted-foreground">
                          {r.visits} {isEn ? "visits" : "ziyaret"} · {isEn ? "Loyalty" : "Sadakat"} {r.stamps}
                          /{r.totalStamps}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="type-caption tnum font-semibold text-foreground">{r.spend}</p>
                      {r.debt !== "₺0" && (
                        <p className="type-micro tnum text-[var(--signal-warn)]">
                          {isEn ? "Due" : "Alacak"} {r.debt}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className={`hidden p-4 lg:col-span-5 lg:block ${CARD_SURFACE}`}>
              <AnimatePresence mode="wait">
                <m.div
                  key={activeClient.id}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                  className="grid gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="type-title-3 text-foreground">{activeClient.name}</p>
                      <p className="type-micro tnum font-mono text-muted-foreground">{activeClient.phone}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <span
                        title="WhatsApp"
                        className="inline-flex size-7 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                        <MessageCircleIcon className="size-3.5" />
                      </span>
                      <span
                        title={isEn ? "Call" : "Ara"}
                        className="inline-flex size-7 items-center justify-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
                        <PhoneIcon className="size-3.5" />
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-1.5 border-border/60 border-t pt-3">
                    <div className="flex items-center justify-between">
                      <span className="type-micro text-muted-foreground">
                        {isEn ? "Loyalty stamps" : "Sadakat damgaları"}
                      </span>
                      <span className="type-micro tnum font-mono text-foreground">
                        {activeClient.stamps}/{activeClient.totalStamps}
                      </span>
                    </div>
                    <div className="flex gap-1.5">
                      {Array.from({ length: activeClient.totalStamps }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-2 flex-1 rounded-full ${
                            idx < activeClient.stamps ? "bg-foreground" : "bg-muted"
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <p className="type-caption rounded-lg border border-border/70 bg-muted/40 px-3 py-2 text-muted-foreground leading-relaxed">
                    {activeClient.note}
                  </p>
                  <p className="type-micro text-muted-foreground">
                    {isEn ? "Last visit:" : "Son ziyaret:"} {activeClient.lastVisit}
                  </p>
                </m.div>
              </AnimatePresence>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const STATS_RANGES = {
  "7d": {
    rev: 14800,
    total: 16,
    completedPct: 94,
    lossPct: 2.1,
    net: 11200,
    bars: [42, 58, 66, 52, 74, 88, 92, 68, 76, 84, 79, 90, 82, 95],
  },
  "30d": {
    rev: 48400,
    total: 42,
    completedPct: 90,
    lossPct: 3.2,
    net: 36250,
    bars: [38, 52, 46, 64, 72, 58, 84, 76, 68, 92, 81, 88, 74, 96],
  },
  "90d": {
    rev: 142600,
    total: 128,
    completedPct: 92,
    lossPct: 2.8,
    net: 108400,
    bars: [48, 56, 62, 70, 65, 78, 82, 74, 86, 89, 84, 93, 88, 98],
  },
} as const;

export function StatsPreviewBody({
  locale,
  onNavigate,
}: {
  locale: "tr" | "en";
  onNavigate: (tab: PreviewTab) => void;
}) {
  const isEn = locale === "en";
  const { reducedMotion } = useAccessibilityPrefs();
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const data = STATS_RANGES[range];
  const fmtTl = (v: number) => `₺${v.toLocaleString("tr-TR")}`;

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
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="type-title-2 text-foreground leading-tight">{isEn ? "Insights" : "İstatistik"}</p>
          <p className="type-footnote text-muted-foreground">
            {isEn ? "Revenue, completion, and service mix" : "Ciro, tamamlanma ve hizmet dağılımı"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <DemoSegmented
            value={range}
            onChange={setRange}
            label={isEn ? "Date range" : "Tarih aralığı"}
            layoutId="demo-stats-range"
            options={
              isEn
                ? [
                    { value: "7d", label: "7d" },
                    { value: "30d", label: "30d" },
                    { value: "90d", label: "90d" },
                  ]
                : [
                    { value: "7d", label: "7g" },
                    { value: "30d", label: "30g" },
                    { value: "90d", label: "90g" },
                  ]
            }
          />
          <span
            aria-hidden="true"
            className="hidden size-7 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground sm:inline-flex">
            <DownloadIcon className="size-3.5" />
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onNavigate("cash");
            }}
            className="tactile inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-medium text-foreground text-xs transition-colors hover:bg-muted">
            {isEn ? "Cash" : "Kasa"}
            <ArrowUpRightIcon className="size-3" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <div className={`grid gap-1 p-3.5 ${CARD_SURFACE}`}>
          <span className="type-caption text-muted-foreground">
            {isEn ? "Realized Revenue" : "Gerçekleşen Ciro"}
          </span>
          <CountUp
            to={data.rev}
            format={fmtTl}
            className="tnum font-semibold text-foreground text-lg sm:text-xl"
          />
          <span className="type-micro truncate text-muted-foreground">
            {isEn ? "Calculated from service prices" : "Hizmet fiyatlarından hesaplanır"}
          </span>
        </div>
        <div className={`relative grid gap-1 overflow-hidden p-3.5 ${CARD_SURFACE}`}>
          <span className="type-caption text-muted-foreground">
            {isEn ? "Total Bookings" : "Toplam Randevu"}
          </span>
          <CountUp to={data.total} className="tnum font-semibold text-foreground text-lg sm:text-xl" />
          <span className="type-micro tnum truncate text-muted-foreground">
            {isEn ? `${data.completedPct}% completed` : `%${data.completedPct} tamamlandı`}
          </span>
          <span className="absolute inset-x-0 bottom-0 h-[2px] bg-muted">
            <span className="block h-full bg-foreground" style={{ width: `${data.completedPct}%` }} />
          </span>
        </div>
        <div className={`grid gap-1 p-3.5 ${CARD_SURFACE}`}>
          <span className="type-caption text-muted-foreground">{isEn ? "Loss Rate" : "Kayıp Oranı"}</span>
          <span className="tnum font-semibold text-foreground text-lg sm:text-xl">
            {isEn ? `${data.lossPct}%` : `%${String(data.lossPct).replace(".", ",")}`}
          </span>
          <span className="type-micro truncate text-muted-foreground">
            {isEn ? "Cancel + no-show total" : "İptal + gelmeme özeti"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onNavigate("cash");
          }}
          className={`tactile group grid gap-1 p-3.5 text-left transition-colors hover:border-foreground/25 ${CARD_SURFACE}`}>
          <span className="type-caption flex items-center justify-between text-muted-foreground">
            {isEn ? "Net Income / Expense" : "Net Gelir / Gider"}
            <ArrowUpRightIcon className="size-3.5 text-muted-foreground/50 group-hover:text-foreground" />
          </span>
          <CountUp
            to={data.net}
            format={fmtTl}
            className="tnum font-semibold text-foreground text-lg sm:text-xl"
          />
          <span className="type-micro truncate text-muted-foreground">
            {isEn ? "Open cash ledger" : "Kasa özeti"}
          </span>
        </button>
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)]">
        <div className={`p-4 ${CARD_SURFACE}`}>
          <div className="mb-3.5 flex items-center justify-between">
            <span className="type-footnote font-medium text-foreground">
              {isEn ? "14-day booking trend" : "14 günlük randevu trendi"}
            </span>
            <span className="type-caption tnum font-mono text-muted-foreground">{data.total}</span>
          </div>
          <div className="flex h-32 items-end gap-1.5">
            {data.bars.map((height, idx) => (
              <m.span
                key={`${range}-${idx}`}
                initial={reducedMotion ? false : { scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={
                  reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay: idx * 0.015 }
                }
                style={{ height: `${height}%`, transformOrigin: "bottom" }}
                className={`flex-1 rounded-t-md ${
                  idx === data.bars.length - 1 ? "bg-foreground" : "bg-foreground/20"
                }`}
              />
            ))}
          </div>
        </div>

        <div className={`grid content-start gap-3 p-4 ${CARD_SURFACE}`}>
          <span className="type-footnote font-medium text-foreground">
            {isEn ? "Top services" : "En yoğun hizmetler"}
          </span>
          {topServices.map((s, idx) => (
            <div key={s.name} className="grid gap-1.5">
              <div className="type-caption flex items-center justify-between">
                <span className="font-medium text-foreground">{s.name}</span>
                <span className="tnum font-mono text-muted-foreground">
                  {s.count} · {s.total}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <m.div
                  initial={reducedMotion ? false : { width: 0 }}
                  animate={{ width: `${s.share}%` }}
                  transition={
                    reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay: idx * 0.04 }
                  }
                  className="h-full rounded-full bg-foreground"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

type CashFilter = "all" | "income" | "expense" | "debt";

export function CashPreviewBody({
  locale,
  onNavigate,
}: {
  locale: "tr" | "en";
  onNavigate: (tab: PreviewTab) => void;
}) {
  const isEn = locale === "en";
  const [filter, setFilter] = useState<CashFilter>("all");

  const entries = isEn
    ? [
        {
          id: "k1",
          kind: "income" as const,
          title: "Facial care · Zeynep Kaya",
          method: "Card",
          amount: "+₺1.200",
        },
        {
          id: "k2",
          kind: "income" as const,
          title: "Hair coloring · Elif Karaca",
          method: "Cash",
          amount: "+₺1.850",
        },
        {
          id: "k3",
          kind: "expense" as const,
          title: "Fixed cost · Studio rent",
          method: "Transfer",
          amount: "-₺4.500",
        },
        {
          id: "k4",
          kind: "debt" as const,
          title: "Open balance · Mert Aydın",
          method: "Pending",
          amount: "₺1.200",
        },
      ]
    : [
        {
          id: "k1",
          kind: "income" as const,
          title: "Cilt bakımı · Zeynep Kaya",
          method: "Kart",
          amount: "+₺1.200",
        },
        {
          id: "k2",
          kind: "income" as const,
          title: "Saç boyama · Elif Karaca",
          method: "Nakit",
          amount: "+₺1.850",
        },
        {
          id: "k3",
          kind: "expense" as const,
          title: "Sabit gider · Kira",
          method: "Havale",
          amount: "-₺4.500",
        },
        {
          id: "k4",
          kind: "debt" as const,
          title: "Açık alacak · Mert Aydın",
          method: "Bekleyen",
          amount: "₺1.200",
        },
      ];

  const visible = filter === "all" ? entries : entries.filter((e) => e.kind === filter);
  const toggleFilter = (next: CashFilter) => {
    triggerHaptic("selection");
    setFilter((prev) => (prev === next ? "all" : next));
  };

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="type-title-2 text-foreground leading-tight">{isEn ? "Cash Register" : "Kasa"}</p>
          <p className="type-footnote text-muted-foreground">
            {isEn
              ? "Income, fixed expenses, and open balances"
              : "Günlük gelir, sabit giderler ve açık alacaklar"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-foreground px-2.5 font-medium text-background text-xs">
            <PlusIcon className="size-3.5" />
            {isEn ? "Add entry" : "Kayıt ekle"}
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onNavigate("stats");
            }}
            className="tactile hidden h-7 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-medium text-muted-foreground text-xs hover:text-foreground sm:inline-flex">
            {isEn ? "Insights" : "İstatistik"}
          </button>
        </div>
      </div>

      {/* 4 interactive summary filter cards matching real /kasa */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => toggleFilter("income")}
          className={`tactile grid gap-1 p-3 text-left transition-colors ${CARD_SURFACE} ${
            filter === "income"
              ? "border-foreground/40 ring-1 ring-foreground/30"
              : "hover:border-foreground/20"
          }`}>
          <span className="type-caption text-muted-foreground">{isEn ? "Income" : "Gelir"}</span>
          <span className="tnum font-semibold text-foreground text-lg">₺48.400</span>
        </button>

        <button
          type="button"
          onClick={() => toggleFilter("expense")}
          className={`tactile grid gap-1 p-3 text-left transition-colors ${CARD_SURFACE} ${
            filter === "expense"
              ? "border-foreground/40 ring-1 ring-foreground/30"
              : "hover:border-foreground/20"
          }`}>
          <span className="type-caption text-muted-foreground">{isEn ? "Expense" : "Gider"}</span>
          <span className="tnum font-semibold text-destructive text-lg">₺12.150</span>
        </button>

        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setFilter("all");
          }}
          className={`tactile grid gap-1 p-3 text-left transition-colors ${CARD_SURFACE} ${
            filter === "all" ? "border-foreground/40 ring-1 ring-foreground/30" : "hover:border-foreground/20"
          }`}>
          <span className="type-caption text-muted-foreground">
            {isEn ? "Net Income / Expense" : "Net Gelir / Gider"}
          </span>
          <span className="tnum font-semibold text-foreground text-lg">₺36.250</span>
        </button>

        <button
          type="button"
          onClick={() => toggleFilter("debt")}
          className={`tactile grid gap-1 p-3 text-left transition-colors ${CARD_SURFACE} ${
            filter === "debt"
              ? "border-foreground/40 ring-1 ring-foreground/30"
              : "hover:border-foreground/20"
          }`}>
          <span className="type-caption inline-flex items-center gap-1.5 text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-[var(--signal-warn)]" />
            {isEn ? "Open Receivable" : "Açık Alacak"}
          </span>
          <span className="tnum font-semibold text-foreground text-lg">₺1.200</span>
          <span className="type-micro text-muted-foreground">{isEn ? "Open balance" : "Açık borç"}</span>
        </button>
      </div>

      <DemoSegmented
        value={filter}
        onChange={setFilter}
        label={isEn ? "Filter ledger" : "Kasa türü"}
        layoutId="demo-cash-filter"
        options={
          isEn
            ? [
                { value: "all", label: "All" },
                { value: "income", label: "Income" },
                { value: "expense", label: "Expense" },
                { value: "debt", label: "Receivable" },
              ]
            : [
                { value: "all", label: "Tümü" },
                { value: "income", label: "Gelir" },
                { value: "expense", label: "Gider" },
                { value: "debt", label: "Alacak" },
              ]
        }
      />

      <div className="grid gap-2">
        {visible.map((entry) => (
          <div
            key={entry.id}
            className={`flex items-center justify-between gap-3 px-4 py-2.5 ${CARD_SURFACE}`}>
            <div className="flex min-w-0 items-center gap-2.5">
              <span
                className={`size-1.5 shrink-0 rounded-full ${
                  entry.kind === "debt"
                    ? "bg-[var(--signal-warn)]"
                    : entry.kind === "expense"
                      ? "bg-destructive"
                      : "bg-foreground/70"
                }`}
              />
              <div className="min-w-0">
                <p className="type-callout truncate font-medium text-foreground">{entry.title}</p>
                <p className="type-micro text-muted-foreground">{entry.method}</p>
              </div>
            </div>
            <span
              className={`type-callout tnum shrink-0 font-semibold ${
                entry.kind === "expense"
                  ? "text-destructive"
                  : entry.kind === "debt"
                    ? "text-[var(--signal-warn)]"
                    : "text-foreground"
              }`}>
              {entry.amount}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EventTypesPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const [enabledMap, setEnabledMap] = useState<Record<string, boolean>>({
    "/duru-klinik/ilk-gorusme": true,
    "/duru-klinik/online-kontrol": true,
    "/duru-klinik/kapsamli-bakim": true,
    "/duru-klinik/on-gorusme": false,
  });
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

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
          slug: "/duru-klinik/kapsamli-bakim",
          duration: "60 min",
          price: "₺1.650",
          mode: "inPerson" as const,
          modeLabel: "In person",
        },
        {
          title: "Quick Check-in",
          slug: "/duru-klinik/on-gorusme",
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

  const handleCopy = (slug: string) => {
    triggerHaptic("success");
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(`https://rondevu.org${slug}`).catch(() => undefined);
    }
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug((cur) => (cur === slug ? null : cur)), 1400);
  };

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="type-title-2 text-foreground leading-tight">{isEn ? "Services" : "Hizmetler"}</p>
          <p className="type-footnote text-muted-foreground">
            {isEn
              ? "Share booking links with duration, price, and location rules"
              : "Süre, ücret ve konum kurallarıyla paylaşılabilir randevu bağlantıları"}
          </p>
        </div>
        <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-foreground px-2.5 font-medium text-background text-xs">
          <PlusIcon className="size-3.5" />
          {isEn ? "New" : "Yeni"}
        </span>
      </div>

      <div className="grid gap-2">
        {services.map((s) => {
          const active = enabledMap[s.slug] ?? true;
          const copied = copiedSlug === s.slug;
          return (
            <div
              key={s.slug}
              className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-opacity ${CARD_SURFACE} ${
                active ? "opacity-100" : "opacity-60"
              }`}>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="type-callout truncate font-medium text-foreground">{s.title}</p>
                  <span className="type-micro hidden font-mono text-muted-foreground sm:inline">
                    {s.slug}
                  </span>
                </div>
                <div className="type-micro mt-1.5 flex flex-wrap items-center gap-2 text-muted-foreground">
                  <span className="tnum inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5">
                    <ClockIcon className="size-3" />
                    {s.duration}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-0.5">
                    {s.mode === "online" ? (
                      <VideoIcon className="size-3" />
                    ) : (
                      <MapPinIcon className="size-3" />
                    )}
                    {s.modeLabel}
                  </span>
                  <span className="tnum font-medium text-foreground">{s.price}</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  role="switch"
                  aria-checked={active}
                  aria-label={s.title}
                  onClick={() => {
                    triggerHaptic("selection");
                    setEnabledMap((prev) => ({ ...prev, [s.slug]: !active }));
                  }}
                  className={`tactile inline-flex h-5 w-9 items-center rounded-full p-0.5 transition-colors ${
                    active ? "justify-end bg-foreground" : "justify-start bg-muted"
                  }`}>
                  <span
                    className={`size-4 rounded-full shadow-xs transition-colors ${
                      active ? "bg-background" : "bg-foreground/60"
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => handleCopy(s.slug)}
                  aria-label={isEn ? "Copy link" : "Bağlantıyı kopyala"}
                  className="tactile inline-flex size-7 items-center justify-center rounded-lg border border-border bg-muted/30 text-muted-foreground transition-colors hover:text-foreground">
                  {copied ? (
                    <CheckIcon className="size-3.5 text-[var(--signal-ok)]" />
                  ) : (
                    <CopyIcon className="size-3.5" />
                  )}
                </button>
                <span className="hidden size-7 items-center justify-center rounded-lg border border-border bg-muted/30 text-muted-foreground sm:inline-flex">
                  <ExternalLinkIcon className="size-3.5" />
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AvailabilityPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const dayLabels = isEn
    ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
  const [activeDays, setActiveDays] = useState<boolean[]>([true, true, true, true, true, true, false]);

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="type-title-2 text-foreground leading-tight">{isEn ? "Availability" : "Müsaitlik"}</p>
          <p className="type-footnote text-muted-foreground">
            {isEn
              ? "Working hours, time off, and booking limits"
              : "Çalışma saatleri, ofis dışı izinler ve randevu sınırları"}
          </p>
        </div>
        <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-foreground px-2.5 font-medium text-background text-xs">
          <PlusIcon className="size-3.5" />
          {isEn ? "New schedule" : "Yeni program"}
        </span>
      </div>

      {/* Main Schedule Card with interactive MiniWeekStrip */}
      <div className={`grid gap-3 p-4 ${CARD_SURFACE}`}>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <p className="type-callout font-medium text-foreground">
                {isEn ? "Working Hours" : "Çalışma Saatleri"}
              </p>
              <span className="type-micro rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-muted-foreground">
                {isEn ? "Default" : "Varsayılan"}
              </span>
            </div>
            <p className="type-caption tnum mt-0.5 text-muted-foreground">
              {isEn ? "Mon – Sat, 09:00 – 18:00" : "Pzt – Cmt, 09:00 – 18:00"}
            </p>
          </div>
          <span className="type-micro inline-flex items-center gap-1.5 text-muted-foreground">
            <GlobeIcon className="size-3.5" />
            Europe/Istanbul
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {dayLabels.map((day, idx) => {
            const on = activeDays[idx];
            return (
              <button
                key={day}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveDays((prev) => prev.map((v, i) => (i === idx ? !v : v)));
                }}
                className={`tactile type-micro rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                  on
                    ? "border-border bg-muted text-foreground"
                    : "border-transparent bg-transparent text-muted-foreground/45 hover:text-muted-foreground"
                }`}>
                {day}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-border/60 border-t pt-3">
          <span className="type-micro inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-muted-foreground">
            <CalendarIcon className="size-3" />
            {isEn
              ? "Out of Office / Time Off · 2 date overrides"
              : "Ofis Dışı / İzinlerim · 2 tarih istisnası"}
          </span>
        </div>
      </div>

      {/* Booking Limits Summary */}
      <div className="grid gap-2.5 sm:grid-cols-3">
        {[
          {
            label: isEn ? "Buffer time" : "Tampon süre",
            value: isEn ? "15 min" : "15 dk",
            sub: isEn ? "Between sessions" : "Seanslar arası",
          },
          {
            label: isEn ? "Daily limit" : "Günlük sınır",
            value: isEn ? "8 bookings" : "8 randevu",
            sub: isEn ? "Max per specialist" : "Uzman başı üst sınır",
          },
          {
            label: isEn ? "Minimum notice" : "En erken bildirim",
            value: isEn ? "2 hours" : "2 saat",
            sub: isEn ? "Before start time" : "Randevudan önce",
          },
        ].map((item) => (
          <div key={item.label} className={`grid gap-1 p-3.5 ${CARD_SURFACE}`}>
            <span className="type-caption text-muted-foreground">{item.label}</span>
            <span className="tnum font-semibold text-base text-foreground">{item.value}</span>
            <span className="type-micro text-muted-foreground">{item.sub}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function TeamPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const [order, setOrder] = useState<"service" | "staff">("service");
  const services = isEn
    ? ["Facial care", "Hair coloring", "Consultation"]
    : ["Cilt bakımı", "Saç boyama", "İlk görüşme"];
  const [matrix, setMatrix] = useState<boolean[][]>([
    [true, true, true],
    [false, true, true],
    [true, false, true],
  ]);

  const members = [
    { name: "Nil Öztürk", initials: "NÖ", role: isEn ? "Lead Specialist" : "Baş Uzman" },
    { name: "Deniz Arı", initials: "DA", role: isEn ? "Stylist" : "Uzman" },
    { name: "Ece Yalın", initials: "EY", role: isEn ? "Consultant" : "Danışman" },
  ];

  const toggleCell = (row: number, col: number) => {
    triggerHaptic("selection");
    setMatrix((prev) => prev.map((r, ri) => (ri === row ? r.map((c, ci) => (ci === col ? !c : c)) : r)));
  };

  return (
    <div className="grid gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <p className="type-title-2 text-foreground leading-tight">{isEn ? "Team" : "Ekip"}</p>
          <span className="type-micro rounded-full border border-border bg-muted/50 px-2.5 py-0.5 font-mono text-muted-foreground">
            rondevu.org/duru-klinik
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DemoSegmented
            value={order}
            onChange={setOrder}
            label={isEn ? "Booking order" : "Randevu sırası"}
            layoutId="demo-team-order"
            options={
              isEn
                ? [
                    { value: "service", label: "Service first" },
                    { value: "staff", label: "Staff first" },
                  ]
                : [
                    { value: "service", label: "Önce hizmet" },
                    { value: "staff", label: "Önce personel" },
                  ]
            }
          />
          <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-foreground px-2.5 font-medium text-background text-xs">
            <PlusIcon className="size-3.5" />
            {isEn ? "Add staff" : "Personel ekle"}
          </span>
        </div>
      </div>

      {/* Staff × Service Matrix */}
      <div className={`overflow-x-auto ${CARD_SURFACE}`}>
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-border/60 border-b">
              <th className="type-caption px-4 py-2.5 font-medium text-muted-foreground">
                {isEn ? "Specialist" : "Personel"}
              </th>
              {services.map((srv) => (
                <th
                  key={srv}
                  className="type-caption px-3 py-2.5 text-center font-medium text-muted-foreground">
                  {srv}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {members.map((m, ri) => {
              const count = matrix[ri].filter(Boolean).length;
              return (
                <tr key={m.name} className="transition-colors hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted font-semibold text-foreground text-xs">
                        {m.initials}
                      </span>
                      <div className="min-w-0">
                        <p className="type-callout truncate font-medium text-foreground">{m.name}</p>
                        <p className="type-micro tnum text-muted-foreground">
                          {m.role} · {count} {isEn ? "services" : "hizmet"}
                        </p>
                      </div>
                    </div>
                  </td>
                  {matrix[ri].map((checked, ci) => (
                    <td key={services[ci]} className="px-3 py-3 text-center">
                      <button
                        type="button"
                        aria-pressed={checked}
                        aria-label={`${m.name} – ${services[ci]}`}
                        onClick={() => toggleCell(ri, ci)}
                        className={`tactile mx-auto inline-flex size-7 items-center justify-center rounded-lg border transition-colors ${
                          checked
                            ? "border-foreground bg-foreground text-background"
                            : "border-border bg-background text-transparent hover:border-foreground/30"
                        }`}>
                        <CheckIcon className="size-3.5" />
                      </button>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** 1:1 parity with real `/indirim-yorum` (`IncentivesReviewsView`). */
export function IncentivesReviewsPreviewBody({ locale }: { locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const [tab, setTab] = useState<"coupons" | "loyalty" | "reviews">("reviews");

  const coupons = [
    {
      code: "HOSGELDIN15",
      discount: "%15",
      usage: "18 / 50",
      active: true,
      note: isEn ? "First visit discount" : "İlk ziyaret indirimi",
    },
    {
      code: "BAKIM250",
      discount: "₺250",
      usage: "9 / 25",
      active: true,
      note: isEn ? "Skin care sessions" : "Cilt bakımı hizmetleri",
    },
  ];

  const reviews = [
    {
      name: "Selin Karaca",
      service: isEn ? "Skin Care" : "Cilt Bakımı",
      staff: "Duru H.",
      rating: 5,
      date: isEn ? "Today" : "Bugün",
      unread: true,
      comment: isEn
        ? "Booking took 20 seconds and the WhatsApp reminder arrived right on time."
        : "Randevuyu 20 saniyede aldım, WhatsApp hatırlatması tam zamanında geldi.",
    },
    {
      name: "Emre Aydın",
      service: isEn ? "Consultation" : "İlk Görüşme",
      staff: "Ece A.",
      rating: 5,
      date: isEn ? "Yesterday" : "Dün",
      unread: true,
      comment: isEn
        ? "Zero waiting room delay, everything started exactly on schedule."
        : "Hiç beklemeden tam saatinde başladık, çok düzenli bir deneyim.",
    },
    {
      name: "Zeynep Demir",
      service: isEn ? "Follow-up" : "Kontrol Seansı",
      staff: "Duru H.",
      rating: 4,
      date: isEn ? "3 days ago" : "3 gün önce",
      unread: false,
      comment: isEn
        ? "Rescheduling from the link was effortless."
        : "Bağlantıdan saati tek dokunuşla erteleyebilmek çok rahattı.",
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="type-title-3 text-foreground">{isEn ? "Discounts & Reviews" : "İndirim & Yorum"}</h3>
          <p className="type-caption mt-0.5 text-muted-foreground">
            {isEn
              ? "Manage coupons, loyalty rules and verified customer reviews."
              : "Kuponları, sadakat kurallarını ve doğrulanmış müşteri yorumlarını yönetin."}
          </p>
        </div>
        <DemoSegmented
          value={tab}
          onChange={setTab}
          label={isEn ? "Incentives & reviews tabs" : "İndirim ve yorum sekmeleri"}
          layoutId="home-preview-incentives-tab"
          options={[
            { value: "coupons", label: isEn ? "Coupons" : "Kuponlar" },
            { value: "loyalty", label: isEn ? "Loyalty" : "Sadakat" },
            { value: "reviews", label: isEn ? "Reviews (2)" : "Yorumlar (2)" },
          ]}
        />
      </div>

      {tab === "reviews" ? (
        <div className="grid gap-3">
          <div className="grid grid-cols-3 gap-2.5">
            <div className={`${CARD_SURFACE} p-3.5`}>
              <span className="type-caption text-muted-foreground">
                {isEn ? "Average rating" : "Ortalama puan"}
              </span>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="type-kpi tnum text-foreground">4,9</span>
                <StarIcon className="size-3.5 fill-foreground text-foreground" aria-hidden="true" />
              </div>
            </div>
            <div className={`${CARD_SURFACE} p-3.5`}>
              <span className="type-caption text-muted-foreground">
                {isEn ? "Total reviews" : "Toplam yorum"}
              </span>
              <p className="type-kpi tnum mt-1 text-foreground">84</p>
            </div>
            <div className={`${CARD_SURFACE} p-3.5`}>
              <span className="type-caption text-muted-foreground">{isEn ? "Unread" : "Okunmamış"}</span>
              <p className="type-kpi tnum mt-1 text-foreground">2</p>
            </div>
          </div>

          <div className={`${CARD_SURFACE} divide-y divide-border/60 overflow-hidden`}>
            {reviews.map((r) => (
              <div key={r.name} className="grid gap-1.5 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {r.unread && (
                      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-emerald-500/90" />
                    )}
                    <span className="type-callout truncate font-medium text-foreground">{r.name}</span>
                    <span className="type-micro truncate text-muted-foreground">
                      · {r.service} · {r.staff}
                    </span>
                  </div>
                  <span className="tnum inline-flex shrink-0 items-center gap-1 font-medium text-foreground text-xs">
                    <StarIcon className="size-3 fill-foreground text-foreground" aria-hidden="true" />
                    {r.rating}.0
                  </span>
                </div>
                <p className="type-footnote text-pretty text-muted-foreground">{r.comment}</p>
              </div>
            ))}
          </div>
        </div>
      ) : tab === "coupons" ? (
        <div className={`${CARD_SURFACE} divide-y divide-border/60 overflow-hidden`}>
          {coupons.map((c) => (
            <div key={c.code} className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-foreground/[0.06] text-foreground">
                  <TicketPercentIcon className="size-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="type-callout font-mono font-medium text-foreground">{c.code}</p>
                  <p className="type-micro text-muted-foreground">{c.note}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="type-callout tnum font-semibold text-foreground">{c.discount}</p>
                <p className="type-micro tnum text-muted-foreground">{c.usage}</p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={`${CARD_SURFACE} grid gap-3 p-4`}>
          <div className="flex items-center justify-between">
            <span className="type-callout font-medium text-foreground">
              {isEn ? "Repeat visit reward" : "Tekrar ziyaret ödülü"}
            </span>
            <StatusBadge status="confirmed" label={isEn ? "Active" : "Aktif"} />
          </div>
          <p className="type-footnote text-muted-foreground">
            {isEn
              ? "Every 5th completed booking automatically unlocks a 20% discount for returning clients."
              : "Her 5. tamamlanan randevuda düzenli müşteriye otomatik %20 indirim tanımlanır."}
          </p>
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <div className="rounded-lg border border-border/60 bg-background/60 p-3">
              <span className="type-micro text-muted-foreground">
                {isEn ? "Enrolled clients" : "Kayıtlı müşteri"}
              </span>
              <p className="type-kpi tnum mt-0.5 text-foreground">128</p>
            </div>
            <div className="rounded-lg border border-border/60 bg-background/60 p-3">
              <span className="type-micro text-muted-foreground">
                {isEn ? "Rewards redeemed" : "Kullanılan ödül"}
              </span>
              <p className="type-kpi tnum mt-0.5 text-foreground">34</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
