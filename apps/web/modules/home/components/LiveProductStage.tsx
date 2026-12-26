"use client";

import { cn } from "@coss/ui/lib/utils";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { AnimatePresence, m } from "framer-motion";
import {
  BarChart3Icon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  CreditCardIcon,
  GiftIcon,
  LayersIcon,
  LayoutDashboardIcon,
  MessageCircleIcon,
  PhoneIcon,
  PlusIcon,
  RotateCcwIcon,
  StarIcon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import type { HomeContent, StageBooking } from "../home-content";
import { Wordmark } from "./BrandLogo";

const TIMELINE_START = 540; // 09:00
const TIMELINE_END = 1080; // 18:00
const HOUR_HEIGHT = 46;
const TOP_PAD = 10;
const WORKING_MINUTES = 540; // 9h

const PRIMARY_NAV_ICONS = [LayoutDashboardIcon, CalendarIcon, UserCheckIcon, CreditCardIcon] as const;
const SECONDARY_NAV_ICONS = [LayersIcon, ClockIcon, GiftIcon, BarChart3Icon, UsersIcon] as const;

function fmtClock(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function fmtPrice(amount: number, locale: "tr" | "en"): string {
  return `₺${new Intl.NumberFormat(locale === "tr" ? "tr-TR" : "en-US").format(amount)}`;
}

export function LiveProductStage({
  content,
  locale,
}: {
  content: HomeContent["stage"];
  locale: "tr" | "en";
}) {
  const { reducedMotion } = useAccessibilityPrefs();
  const [mobileTab, setMobileTab] = useState<"client" | "panel">("client");
  const [selectedServiceId, setSelectedServiceId] = useState(content.services[0].id);
  const [selectedSlot, setSelectedSlot] = useState<number>(content.openSlots[2]); // 15:30
  const [clientName, setClientName] = useState(content.bookingCard.defaultName);
  const [bookings, setBookings] = useState<StageBooking[]>(content.initialBookings);
  const [selectedBookingId, setSelectedBookingId] = useState<string>(content.initialBookings[2].id);
  const [justBookedId, setJustBookedId] = useState<string | null>(null);
  const [liveToast, setLiveToast] = useState<string | null>(null);
  const [pendingFilterOnly, setPendingFilterOnly] = useState(false);

  const selectedService = useMemo(
    () => content.services.find((s) => s.id === selectedServiceId) ?? content.services[0],
    [content.services, selectedServiceId]
  );

  const bookedSlotsSet = useMemo(() => new Set(bookings.map((b) => b.startMinute)), [bookings]);

  const visibleBookings = useMemo(
    () => (pendingFilterOnly ? bookings.filter((b) => b.status === "pending") : bookings),
    [bookings, pendingFilterOnly]
  );

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) ?? bookings[0] ?? null,
    [bookings, selectedBookingId]
  );

  const kpis = useMemo(() => {
    const count = bookings.length;
    const pending = bookings.filter((b) => b.status === "pending").length;
    const revenue = bookings.reduce((sum, b) => sum + b.price, 0);
    const bookedMin = bookings.reduce((sum, b) => sum + b.durationMinutes, 0);
    const freeHrs = Math.max(0, (WORKING_MINUTES - bookedMin) / 60);
    return {
      count,
      pending,
      revenue: fmtPrice(revenue, locale),
      freeHours: `${freeHrs.toFixed(1).replace(/\.0$/, "")} ${content.panel.hoursShort}`,
    };
  }, [bookings, content.panel.hoursShort, locale]);

  const hours = useMemo(() => {
    const list: number[] = [];
    for (let m = TIMELINE_START; m <= TIMELINE_END; m += 60) {
      list.push(m);
    }
    return list;
  }, []);

  const topPx = (minute: number) => TOP_PAD + ((minute - TIMELINE_START) / 60) * HOUR_HEIGHT;
  const heightPx = (dur: number) => Math.max(34, (dur / 60) * HOUR_HEIGHT);
  const canvasHeight = ((TIMELINE_END - TIMELINE_START) / 60) * HOUR_HEIGHT + TOP_PAD * 2;
  const nowTop = topPx(675); // 11:15

  const handleBookNow = () => {
    const safeName = clientName.trim() || content.bookingCard.defaultName;
    const id = `live-${Date.now()}`;
    const newBooking: StageBooking = {
      id,
      startMinute: selectedSlot,
      durationMinutes: selectedService.durationMinutes,
      client: safeName,
      phone: content.bookingCard.phonePlaceholder,
      service: selectedService.name,
      price: selectedService.price,
      status: "confirmed",
      note: content.bookingCard.smsNote,
      isNew: true,
    };

    triggerHaptic("success");
    setPendingFilterOnly(false);
    setBookings((prev) => {
      const withoutSameSlot = prev.filter((b) => b.startMinute !== selectedSlot);
      return [...withoutSameSlot, newBooking].sort((a, b) => a.startMinute - b.startMinute);
    });
    setSelectedBookingId(id);
    setJustBookedId(id);
    setLiveToast(`${content.panel.liveToastPrefix} · ${fmtClock(selectedSlot)}`);
    setMobileTab("panel");
  };

  const handleResetDemo = () => {
    triggerHaptic("selection");
    setJustBookedId(null);
    setLiveToast(null);
    setBookings(content.initialBookings);
    setSelectedBookingId(content.initialBookings[2].id);
    setPendingFilterOnly(false);
  };

  const handleConfirmPending = (id: string) => {
    triggerHaptic("success");
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status: "confirmed" } : b)));
    const target = bookings.find((b) => b.id === id);
    if (target) {
      setLiveToast(`${content.panel.liveToastPrefix} · ${fmtClock(target.startMinute)}`);
    }
  };

  const statusBarClass = (status: StageBooking["status"]) => {
    if (status === "pending") return "bg-[#F59E0B]";
    if (status === "completed") return "bg-white/30";
    return "bg-[#F4F4F2]";
  };

  return (
    <div id="urun" className="scroll-mt-20">
      {/* Mobile switcher: Client View | Your Panel */}
      <div className="mb-3 flex lg:hidden">
        <div
          role="tablist"
          aria-label={locale === "tr" ? "Canlı ürün görünümü" : "Live product view"}
          className="grid w-full grid-cols-2 rounded-xl border border-[var(--hairline)] bg-card p-1">
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "client"}
            onClick={() => {
              triggerHaptic("selection");
              setMobileTab("client");
            }}
            className={cn(
              "tactile min-h-[40px] rounded-lg px-3 font-medium text-xs transition-colors",
              mobileTab === "client"
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            )}>
            {content.mobileTabs.client}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === "panel"}
            onClick={() => {
              triggerHaptic("selection");
              setMobileTab("panel");
            }}
            className={cn(
              "tactile min-h-[40px] rounded-lg px-3 font-medium text-xs transition-colors",
              mobileTab === "panel"
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            )}>
            {content.mobileTabs.panel}
          </button>
        </div>
      </div>

      {/* Desktop 40/60 Split Workbench */}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.40fr)_minmax(0,0.60fr)] lg:items-stretch">
        {/* LEFT: Client Mobile Booking Card (uses single business accent #10B981) */}
        <div
          className={cn(
            "flex flex-col justify-between rounded-2xl border border-white/[0.09] bg-[#141416] p-5 text-[#F4F4F2] shadow-[var(--elev-md)]",
            mobileTab === "panel" ? "hidden lg:flex" : "flex"
          )}>
          <div>
            {/* Compact Business Header — matches refactored Public Booking */}
            <div className="flex items-center justify-between gap-3 border-white/[0.08] border-b pb-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#10B981]/15 font-semibold text-[#10B981] text-sm">
                  {content.host.initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#F4F4F2] text-sm">{content.host.name}</p>
                  <p className="truncate text-[11px] text-white/55">{content.host.category}</p>
                </div>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] text-white/70 tabular-nums">
                <StarIcon className="size-3 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
                {content.host.rating}
              </span>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              {justBookedId ? (
                <m.div
                  key="booked"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                  className="mt-5 grid gap-4">
                  <div className="rounded-xl border border-[#10B981]/30 bg-[#10B981]/[0.08] p-4">
                    <div className="flex items-center gap-2 text-[#10B981]">
                      <CheckIcon className="size-4 shrink-0" aria-hidden="true" />
                      <p className="font-semibold text-sm">{content.bookingCard.confirmedTitle}</p>
                    </div>
                    <p className="mt-1.5 text-white/70 text-xs leading-relaxed">
                      {content.bookingCard.confirmedSub}
                    </p>
                  </div>

                  <div className="divide-y divide-white/[0.07] rounded-xl border border-white/[0.08] bg-[#111214] text-xs">
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-white/50">{content.bookingCard.serviceLabel}</span>
                      <span className="font-medium text-[#F4F4F2]">{selectedService.name}</span>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-white/50">{content.panel.todayTitle}</span>
                      <span className="font-mono font-semibold text-[#F4F4F2] tabular-nums">
                        {fmtClock(selectedSlot)} · {selectedService.durationMinutes}{" "}
                        {content.panel.minutesShort}
                      </span>
                    </div>
                    <div className="flex items-center justify-between px-3.5 py-2.5">
                      <span className="text-white/50">{content.bookingCard.namePlaceholder}</span>
                      <span className="font-medium text-[#F4F4F2]">
                        {clientName.trim() || content.bookingCard.defaultName}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="tactile inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] font-medium text-[#F4F4F2] text-xs transition-colors hover:bg-white/[0.08]">
                    <RotateCcwIcon className="size-3.5" aria-hidden="true" />
                    {content.bookingCard.resetCta}
                  </button>
                </m.div>
              ) : (
                <m.div
                  key="form"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                  className="mt-4 grid gap-4">
                  {/* 1. Service picker */}
                  <div className="grid gap-1.5">
                    <span className="font-medium text-[11px] text-white/55">
                      {content.bookingCard.serviceLabel}
                    </span>
                    <div className="grid gap-1.5">
                      {content.services.map((svc) => {
                        const active = svc.id === selectedServiceId;
                        return (
                          <button
                            key={svc.id}
                            type="button"
                            onClick={() => {
                              triggerHaptic("selection");
                              setSelectedServiceId(svc.id);
                            }}
                            className={cn(
                              "tactile flex min-h-[44px] items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors",
                              active
                                ? "border-[#10B981] bg-[#10B981]/[0.10] text-[#F4F4F2]"
                                : "border-white/[0.08] bg-[#111214] text-white/80 hover:border-white/[0.18]"
                            )}>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-xs">{svc.name}</p>
                              <p className="font-mono text-[11px] text-white/50 tabular-nums">
                                {svc.durationMinutes} {content.panel.minutesShort}
                              </p>
                            </div>
                            <span className="font-mono font-semibold text-xs tabular-nums">
                              {svc.priceLabel}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Slot picker */}
                  <div className="grid gap-1.5">
                    <span className="font-medium text-[11px] text-white/55">
                      {content.bookingCard.slotLabel}
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {content.openSlots.map((slot) => {
                        const active = selectedSlot === slot;
                        const taken = bookedSlotsSet.has(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={taken}
                            onClick={() => {
                              triggerHaptic("selection");
                              setSelectedSlot(slot);
                            }}
                            className={cn(
                              "tactile min-h-[40px] rounded-lg border font-mono font-medium text-xs tabular-nums transition-colors",
                              taken
                                ? "cursor-not-allowed border-white/[0.05] bg-white/[0.02] text-white/25 line-through"
                                : active
                                  ? "border-[#10B981] bg-[#10B981]/15 text-[#F4F4F2]"
                                  : "border-white/[0.08] bg-[#111214] text-white/80 hover:border-white/[0.2]"
                            )}>
                            {fmtClock(slot)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. Name input + Confirm CTA */}
                  <div className="grid gap-2">
                    <label className="sr-only" htmlFor="live-stage-client-name">
                      {content.bookingCard.namePlaceholder}
                    </label>
                    <input
                      id="live-stage-client-name"
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder={content.bookingCard.namePlaceholder}
                      className="h-10 w-full rounded-xl border border-white/[0.10] bg-[#111214] px-3 text-[#F4F4F2] text-xs placeholder:text-white/35 focus:border-[#10B981] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleBookNow}
                      className="tactile inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#10B981] px-4 font-semibold text-[#062218] text-xs transition-colors hover:bg-[#10B981]/90 active:scale-[0.98]">
                      <CheckIcon className="size-3.5" aria-hidden="true" />
                      {content.bookingCard.confirmCta} · {fmtClock(selectedSlot)}
                    </button>
                  </div>
                </m.div>
              )}
            </AnimatePresence>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-white/[0.07] border-t pt-3 font-mono text-[11px] text-white/45">
            <span className="shrink-0 whitespace-nowrap">{content.host.url}</span>
            <span>{content.bookingCard.smsNote}</span>
          </div>
        </div>

        {/* RIGHT: 1:1 Monochrome Real /bugun Panel (YEK-271 Parity) */}
        <div
          className={cn(
            "overflow-hidden rounded-2xl border border-white/[0.09] bg-[#111214] text-[#F4F4F2] shadow-[var(--elev-md)]",
            mobileTab === "client" ? "hidden lg:grid" : "grid",
            "grid-cols-1 sm:grid-cols-[52px_minmax(0,1fr)]"
          )}>
          {/* Collapsed 1:1 Left Rail (SideBar.tsx parity) */}
          <aside
            aria-hidden="true"
            className="hidden flex-col items-center border-white/[0.07] border-r bg-[#141416] py-3 sm:flex">
            <div className="mb-4 flex size-7 items-center justify-center">
              <Wordmark variant="mark" className="h-4 w-auto" />
            </div>
            <div className="flex flex-col items-center gap-1">
              {PRIMARY_NAV_ICONS.map((Icon, idx) => (
                <div
                  key={content.panel.sidebarPrimary[idx]}
                  title={content.panel.sidebarPrimary[idx]}
                  className={cn(
                    "relative grid size-8 place-items-center rounded-lg",
                    idx === 0 ? "bg-white/[0.10] text-[#F4F4F2]" : "text-white/45"
                  )}>
                  <Icon className="size-3.5" />
                  {idx === 1 && kpis.pending > 0 && (
                    <span className="-top-0.5 -right-0.5 absolute size-1.5 rounded-full bg-[#F59E0B]" />
                  )}
                </div>
              ))}
            </div>
            <div className="my-2.5 h-px w-5 bg-white/[0.08]" />
            <div className="flex flex-col items-center gap-1">
              {SECONDARY_NAV_ICONS.map((Icon, idx) => (
                <div
                  key={content.panel.sidebarSecondary[idx]}
                  title={content.panel.sidebarSecondary[idx]}
                  className="grid size-8 place-items-center rounded-lg text-white/35">
                  <Icon className="size-3.5" />
                </div>
              ))}
            </div>
          </aside>

          {/* Main /bugun Command Center */}
          <div className="flex min-w-0 flex-col p-4">
            {/* Single 52px Unified Header (no DesktopTopBarContainer) */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold text-[#F4F4F2] text-sm">{content.panel.todayTitle}</span>
                  <span className="truncate text-[11px] text-white/45">{content.panel.dateLabel}</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="hidden items-center rounded-lg border border-white/[0.08] bg-[#161618] p-0.5 text-[11px] sm:flex">
                  {content.panel.periodTabs.map((tab, i) => (
                    <span
                      key={tab}
                      className={cn(
                        "rounded-md px-2 py-0.5 font-medium",
                        i === 0 ? "bg-white/[0.12] text-[#F4F4F2]" : "text-white/45"
                      )}>
                      {tab}
                    </span>
                  ))}
                </div>
                <span className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#F4F4F2] px-2.5 font-medium text-[#111214] text-[11px]">
                  <PlusIcon className="size-3" aria-hidden="true" />
                  {content.panel.addBooking}
                </span>
              </div>
            </div>

            {/* 44px Telemetry Strip (HomeKpiStrip 1:1 parity) */}
            <div className="mb-3 grid grid-cols-2 divide-x divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.08] bg-[#161618] sm:grid-cols-4 sm:divide-y-0">
              <div className="flex flex-col justify-center gap-0.5 px-3 py-2">
                <span className="whitespace-nowrap text-[10px] text-white/50">
                  {content.panel.kpis.bookings}
                </span>
                <span className="font-semibold text-[#F4F4F2] text-xs tabular-nums">{kpis.count}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setPendingFilterOnly((v) => !v);
                }}
                className={cn(
                  "tactile flex flex-col justify-center gap-0.5 px-3 py-2 text-left transition-colors hover:bg-white/[0.03]",
                  pendingFilterOnly && "bg-white/[0.06]"
                )}>
                <span className="inline-flex items-center gap-1.5">
                  {kpis.pending > 0 && (
                    <span className="size-1.5 shrink-0 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                  )}
                  <span className="whitespace-nowrap text-[10px] text-white/50">
                    {content.panel.kpis.pending}
                  </span>
                </span>
                <span className="font-semibold text-[#F4F4F2] text-xs tabular-nums">{kpis.pending}</span>
              </button>
              <div className="flex flex-col justify-center gap-0.5 px-3 py-2">
                <span className="whitespace-nowrap text-[10px] text-white/50">
                  {content.panel.kpis.revenue}
                </span>
                <span className="font-semibold text-[#F4F4F2] text-xs tabular-nums">{kpis.revenue}</span>
              </div>
              <div className="flex flex-col justify-center gap-0.5 px-3 py-2">
                <span className="whitespace-nowrap text-[10px] text-white/50">
                  {content.panel.kpis.freeHours}
                </span>
                <span className="font-semibold text-[#F4F4F2] text-xs tabular-nums">{kpis.freeHours}</span>
              </div>
            </div>

            {/* Live confirmation toast bar when a booking lands */}
            <AnimatePresence>
              {liveToast && (
                <m.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                  className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-white/[0.10] bg-white/[0.05] px-3 py-1.5 text-[11px] text-[#F4F4F2]">
                  <span className="inline-flex items-center gap-2 truncate">
                    <span className="size-1.5 shrink-0 rounded-full bg-[#10B981]" aria-hidden="true" />
                    <span className="truncate">{liveToast}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLiveToast(null)}
                    className="shrink-0 text-white/45 hover:text-white">
                    ×
                  </button>
                </m.div>
              )}
            </AnimatePresence>

            {/* 8+4 Command Grid: NoScrollDayTimeline + Action Inspector */}
            <div className="grid flex-1 gap-3 md:grid-cols-[minmax(0,1.25fr)_minmax(0,0.95fr)]">
              {/* Timeline (#131315) */}
              <div className="relative overflow-hidden rounded-xl border border-white/[0.07] bg-[#131315]">
                <div className="flex items-center justify-between border-white/[0.06] border-b px-3 py-1.5">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-white/50 tabular-nums">
                    <span className="size-1.5 rounded-full bg-[#F4F4F2]" aria-hidden="true" />
                    {content.panel.nowLabel}
                  </span>
                  <span className="font-mono text-[10px] text-white/35 tabular-nums">09:00 – 18:00</span>
                </div>

                <div className="relative max-h-[340px] overflow-y-auto">
                  <div className="relative pr-2.5 pl-12" style={{ height: `${canvasHeight}px` }}>
                    {hours.map((minute) => (
                      <div
                        key={minute}
                        className="pointer-events-none absolute right-2.5 left-12 border-white/[0.06] border-t"
                        style={{ top: `${topPx(minute)}px` }}>
                        <span className="-top-2 -left-10 absolute font-mono text-[10px] text-white/35 tabular-nums">
                          {fmtClock(minute)}
                        </span>
                      </div>
                    ))}

                    {/* Now hairline */}
                    <div
                      className="pointer-events-none absolute right-2.5 left-12 z-10 flex items-center"
                      style={{ top: `${nowTop}px` }}>
                      <span className="-left-1 absolute size-1.5 rounded-full bg-[#F4F4F2]" />
                      <div className="h-px w-full bg-[#F4F4F2]/50" />
                    </div>

                    {/* Booking blocks */}
                    {visibleBookings.map((booking) => {
                      const isSelected = booking.id === selectedBooking?.id;
                      return (
                        <m.button
                          key={booking.id}
                          type="button"
                          layout={!reducedMotion}
                          initial={booking.isNew && !reducedMotion ? { opacity: 0, scale: 0.96 } : false}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                          onClick={() => {
                            triggerHaptic("selection");
                            setSelectedBookingId(booking.id);
                          }}
                          style={{
                            top: `${topPx(booking.startMinute) + 1}px`,
                            height: `${heightPx(booking.durationMinutes) - 2}px`,
                          }}
                          className={cn(
                            "tactile absolute right-2.5 left-12 z-20 flex items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 text-left transition-colors",
                            isSelected
                              ? "border-white/35 bg-white/[0.11]"
                              : "border-white/[0.08] bg-[#1A1A1E] hover:border-white/20"
                          )}>
                          <span
                            className={cn(
                              "absolute inset-y-1.5 left-1 w-[2.5px] rounded-full",
                              statusBarClass(booking.status)
                            )}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 pl-2">
                            <p className="truncate font-medium text-[#F4F4F2] text-[11px] leading-tight">
                              {booking.client}
                            </p>
                            <p className="truncate text-[10px] text-white/50">{booking.service}</p>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-white/55 tabular-nums">
                            {fmtClock(booking.startMinute)}
                          </span>
                        </m.button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Action Inspector (1:1 HomeAppointmentDetail parity) */}
              <div className="flex flex-col justify-between rounded-xl border border-white/[0.07] bg-[#161618] p-3.5">
                {selectedBooking ? (
                  <AnimatePresence mode="wait">
                    <m.div
                      key={selectedBooking.id}
                      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                      className="grid gap-3">
                      <div className="grid gap-1">
                        <span className="inline-flex items-center gap-1.5 text-[10px] text-white/70">
                          <span
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              statusBarClass(selectedBooking.status)
                            )}
                            aria-hidden="true"
                          />
                          {content.panel.statusLabels[selectedBooking.status]}
                        </span>
                        <p className="font-semibold text-[#F4F4F2] text-xs leading-snug">
                          {selectedBooking.client}
                        </p>
                        <p className="font-mono text-[11px] text-white/50 tabular-nums">
                          {selectedBooking.phone}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 rounded-lg border border-white/[0.06] bg-[#111214] p-2.5 text-[11px]">
                        <div>
                          <span className="block text-[10px] text-white/40">
                            {content.bookingCard.serviceLabel}
                          </span>
                          <span className="truncate font-medium text-[#F4F4F2]">
                            {selectedBooking.service}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] text-white/40">
                            {content.panel.kpis.revenue}
                          </span>
                          <span className="font-mono font-medium text-[#F4F4F2] tabular-nums">
                            {fmtPrice(selectedBooking.price, locale)}
                          </span>
                        </div>
                      </div>

                      <p className="text-[11px] text-white/55 leading-relaxed">{selectedBooking.note}</p>

                      {/* Real Inspector Actions */}
                      <div className="grid gap-1.5 pt-1">
                        {selectedBooking.status === "pending" && (
                          <button
                            type="button"
                            onClick={() => handleConfirmPending(selectedBooking.id)}
                            className="tactile inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-[#F4F4F2] font-medium text-[#111214] text-[11px] transition-colors hover:bg-white">
                            <CheckIcon className="size-3" aria-hidden="true" />
                            {content.panel.actions.confirm}
                          </button>
                        )}
                        <div className="grid grid-cols-2 gap-1.5">
                          <span className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.03] text-[11px] text-white/80">
                            <MessageCircleIcon className="size-3" aria-hidden="true" />
                            {content.panel.actions.whatsapp}
                          </span>
                          <span className="inline-flex h-8 items-center justify-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.03] text-[11px] text-white/80">
                            <PhoneIcon className="size-3" aria-hidden="true" />
                            {content.panel.actions.call}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1 text-[10px] text-white/40">
                          <span>{content.panel.actions.completed}</span>
                          <span>·</span>
                          <span>{content.panel.actions.noShow}</span>
                          <span>·</span>
                          <span>{content.panel.actions.addCredit}</span>
                        </div>
                      </div>
                    </m.div>
                  </AnimatePresence>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
