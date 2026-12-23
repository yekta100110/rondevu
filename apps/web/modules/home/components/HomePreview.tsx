"use client";

import { AnimatePresence, LayoutGroup, m } from "framer-motion";
import {
  ArrowUpRightIcon,
  BellIcon,
  CalendarCheckIcon,
  CalendarIcon,
  ChartNoAxesColumnIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  CreditCardIcon,
  GiftIcon,
  LayersIcon,
  LayoutDashboardIcon,
  MessageCircleIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SearchIcon,
  SettingsIcon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DemoAppointment, HomeContent } from "../home-content";
import { Wordmark } from "./BrandLogo";
import {
  AvailabilityPreviewBody,
  BookingsPreviewBody,
  CashPreviewBody,
  CustomersPreviewBody,
  EventTypesPreviewBody,
  fmtMinutes,
  IncentivesReviewsPreviewBody,
  type PreviewTab,
  StatsPreviewBody,
  StatusBadge,
  TeamPreviewBody,
  TodayPanelBody,
} from "./HomePreviewPages";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "./motion";

export { fmtMinutes, StatusBadge };

const SIDEBAR_WIDTH_EXPANDED = 248;
const SIDEBAR_WIDTH_COLLAPSED = 64;

const DESKTOP_ACTIVE_PILL_CLASS =
  "pointer-events-none absolute inset-0 rounded-[inherit] bg-white/[0.94] ring-1 ring-black/[0.06] shadow-[0_1px_2px_oklch(0.12_0.005_260/6%)] dark:bg-white/[0.09] dark:ring-white/[0.07] dark:shadow-[inset_0_0.5px_0_oklch(1_0_0/12%)]";

const NOTE_ICONS = [CalendarCheckIcon, MessageCircleIcon, BellIcon] as const;

type NavItemDef = {
  id: PreviewTab;
  labelTr: string;
  labelEn: string;
  icon: typeof LayoutDashboardIcon;
  badge?: string;
};

const NAV_ITEMS: NavItemDef[] = [
  { id: "today", labelTr: "Ana Sayfa", labelEn: "Home", icon: LayoutDashboardIcon },
  { id: "bookings", labelTr: "Rezervasyonlar", labelEn: "Bookings", icon: CalendarIcon },
  { id: "customers", labelTr: "Müşteriler", labelEn: "Customers", icon: UserCheckIcon },
  {
    id: "incentives-reviews",
    labelTr: "İndirim & Yorum",
    labelEn: "Discounts & Reviews",
    icon: GiftIcon,
    badge: "2",
  },
  { id: "stats", labelTr: "İstatistik", labelEn: "Statistics", icon: ChartNoAxesColumnIcon },
  { id: "cash", labelTr: "Kasa", labelEn: "Cash & Ledger", icon: CreditCardIcon },
  { id: "event-types", labelTr: "Hizmetler", labelEn: "Services", icon: LayersIcon },
  { id: "availability", labelTr: "Müsaitlik", labelEn: "Availability", icon: ClockIcon },
  { id: "team", labelTr: "Ekip", labelEn: "Team", icon: UsersIcon, badge: "3" },
];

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
      className="pointer-events-none absolute -right-2 -bottom-6 z-10 w-[280px] sm:-right-6 sm:bottom-10"
      aria-live="polite">
      <AnimatePresence mode="popLayout">
        <m.div
          key={i}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, scale: 0.94, filter: "blur(6px)" }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96, filter: "blur(6px)" }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
          className="material-regular flex items-center gap-3 rounded-2xl border border-border p-3 text-foreground shadow-[0_20px_48px_-16px_rgba(0,0,0,0.45),inset_0_1px_0_var(--glass-specular)]">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-foreground text-background">
            <Icon className="size-4" />
          </span>
          <span className="min-w-0">
            <span className="type-footnote block font-medium text-foreground">{note.title}</span>
            <span className="type-caption tnum block truncate text-muted-foreground">{note.body}</span>
          </span>
          <span className="type-micro ml-auto self-start text-muted-foreground">{now}</span>
        </m.div>
      </AnimatePresence>
    </div>
  );
}

/** Static sample data only: 1:1 parity with real rOndevu panel shell & views. */
export function HomePreview({ content, locale }: { content: HomeContent["preview"]; locale: "tr" | "en" }) {
  const isEn = locale === "en";
  const [activeTab, setActiveTab] = useState<PreviewTab>("today");
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [appointments, setAppointments] = useState<DemoAppointment[]>(content.appointments);
  const [dateLabel, setDateLabel] = useState("");
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { reducedMotion } = useAccessibilityPrefs();

  useEffect(() => {
    setAppointments(content.appointments);
  }, [content.appointments]);

  useEffect(() => {
    setDateLabel(
      new Date().toLocaleDateString(locale === "tr" ? "tr-TR" : "en-GB", {
        day: "numeric",
        month: "long",
        weekday: "long",
      })
    );
  }, [locale]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const pendingCount = appointments.filter((a) => !a.block && a.status === "pending").length;
  const activeItem = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const activeTitle = isEn ? activeItem.labelEn : activeItem.labelTr;

  const handleCopyPublicLink = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText("https://rondevu.org/duru-klinik").catch(() => undefined);
    }
    triggerHaptic("success");
    setCopied(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopied(false), 1600);
  };

  const handleConfirmAppointment = (id: string) => {
    setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status: "confirmed" } : a)));
  };

  return (
    <figure aria-label={content.caption} className="relative">
      {/* Real Shell outer surface: bg-sidebar */}
      <div className="overflow-hidden rounded-2xl border border-border bg-sidebar text-foreground shadow-[0_32px_80px_-28px_rgba(0,0,0,0.45),inset_0_1px_0_var(--glass-specular)]">
        {/* Mobile navigation strip (all 8 real tabs) */}
        <div className="flex gap-1 overflow-x-auto border-border/60 border-b bg-sidebar px-3 py-2 md:hidden">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const label = isEn ? item.labelEn : item.labelTr;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveTab(item.id);
                }}
                className={`tactile shrink-0 rounded-lg px-2.5 py-1.5 font-medium text-xs transition-colors active:scale-[0.97] ${
                  active
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-foreground/[0.05] hover:text-foreground"
                }`}>
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex h-[560px] md:h-[620px]">
          {/* Real SideBar: .material-thick, collapsible 248px / 64px, flat nav list */}
          <m.aside
            initial={false}
            animate={{ width: collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
            className="material-thick hidden h-full shrink-0 flex-col overflow-x-hidden border-border/60 border-r text-sidebar-foreground md:flex">
            {/* Brand + Collapse Toggle */}
            <div
              className={`flex h-14 shrink-0 items-center ${
                collapsed ? "justify-center px-2.5" : "justify-between px-3.5"
              }`}>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setActiveTab("today");
                }}
                aria-label="rOndevu"
                className="tactile flex h-9 items-center justify-center rounded-[9px] px-1">
                {collapsed ? (
                  <Wordmark variant="mark" className="h-5 w-auto text-foreground" />
                ) : (
                  <Wordmark className="h-[21px] w-auto text-foreground" />
                )}
              </button>
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setCollapsed(true);
                  }}
                  aria-label={isEn ? "Collapse sidebar" : "Kenar çubuğunu daralt"}
                  className="tactile flex size-7 items-center justify-center rounded-[8px] text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground active:scale-95 dark:hover:bg-white/[0.06]">
                  <PanelLeftCloseIcon className="size-4 shrink-0" />
                </button>
              )}
            </div>

            {collapsed && (
              <div className="flex flex-col px-2.5 pb-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setCollapsed(false);
                  }}
                  aria-label={isEn ? "Expand sidebar" : "Kenar çubuğunu genişlet"}
                  className="tactile mx-auto flex size-9 items-center justify-center rounded-[10px] text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground active:scale-95 dark:hover:bg-white/[0.06]">
                  <PanelLeftOpenIcon className="size-4 shrink-0" />
                </button>
              </div>
            )}

            {/* Flat 8-item Navigation matching Navigation.tsx */}
            <LayoutGroup id="home-preview-desktop-sidebar">
              <nav
                aria-label={isEn ? "Dashboard navigation" : "Panel menüsü"}
                className="flex flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-2.5 pt-2 pb-2">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  const label = isEn ? item.labelEn : item.labelTr;
                  const badge =
                    item.id === "bookings"
                      ? pendingCount > 0
                        ? String(pendingCount)
                        : undefined
                      : item.badge;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? label : undefined}
                      onClick={() => {
                        triggerHaptic("selection");
                        setActiveTab(item.id);
                      }}
                      className={`tactile group relative flex items-center text-[13.5px] leading-snug transition-colors active:scale-[0.98] ${
                        collapsed
                          ? "mx-auto size-9 justify-center rounded-[10px] p-0"
                          : "h-[34px] w-full justify-start gap-2.5 rounded-[9px] px-2.5"
                      } ${
                        active
                          ? "font-medium text-foreground"
                          : "text-foreground/65 hover:bg-foreground/[0.045] hover:text-foreground dark:text-foreground/70 dark:hover:bg-white/[0.05]"
                      }`}>
                      {active && (
                        <m.span
                          layoutId="home-preview-sidebar-active"
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                          className={DESKTOP_ACTIVE_PILL_CLASS}
                          aria-hidden="true"
                        />
                      )}
                      <Icon
                        strokeWidth={active ? 2 : 1.65}
                        className={`relative z-[1] size-4 shrink-0 transition-colors ${
                          active
                            ? "text-foreground"
                            : "text-foreground/50 group-hover:text-foreground dark:text-foreground/55"
                        }`}
                        aria-hidden="true"
                      />
                      {!collapsed && (
                        <span className="relative z-[1] flex w-full min-w-0 items-center justify-between gap-2 truncate">
                          <span className="truncate">{label}</span>
                          {badge && (
                            <span className="tnum shrink-0 font-mono text-muted-foreground text-xs">
                              {badge}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              {/* Sidebar Footer: PublicPagePill + Settings + UserDropdown */}
              <div className="flex shrink-0 flex-col gap-1.5 px-2.5 pt-2 pb-2.5">
                {collapsed ? (
                  <button
                    type="button"
                    onClick={handleCopyPublicLink}
                    aria-label={isEn ? "Copy public page link" : "Genel sayfa bağlantısını kopyala"}
                    className="tactile mx-auto flex size-9 items-center justify-center rounded-[10px] bg-foreground/[0.035] text-muted-foreground ring-1 ring-black/[0.06] transition-colors hover:bg-foreground/[0.06] hover:text-foreground dark:bg-white/[0.035] dark:ring-white/[0.07] dark:hover:bg-white/[0.07]">
                    {copied ? (
                      <CheckIcon className="size-4 text-[var(--signal-ok)]" />
                    ) : (
                      <CopyIcon className="size-4" />
                    )}
                  </button>
                ) : (
                  <div className="flex h-9 items-center gap-1.5 rounded-[10px] bg-foreground/[0.035] px-2.5 ring-1 ring-black/[0.06] dark:bg-white/[0.035] dark:ring-white/[0.07]">
                    <span className="type-micro min-w-0 flex-1 truncate text-muted-foreground">
                      rondevu.org/duru-klinik
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPublicLink}
                      aria-label={isEn ? "Copy public page link" : "Genel sayfa bağlantısını kopyala"}
                      className="tactile flex size-6 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:scale-95 dark:hover:bg-white/[0.08]">
                      <AnimatePresence mode="wait" initial={false}>
                        {copied ? (
                          <m.span
                            key="check"
                            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                            className="flex items-center justify-center text-[var(--signal-ok)]">
                            <CheckIcon className="size-3.5" />
                          </m.span>
                        ) : (
                          <m.span
                            key="copy"
                            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                            className="flex items-center justify-center">
                            <CopyIcon className="size-3.5" />
                          </m.span>
                        )}
                      </AnimatePresence>
                    </button>
                    <a
                      href="#randevu-title"
                      onClick={() => triggerHaptic("selection")}
                      aria-label={isEn ? "Open public page" : "Genel sayfayı aç"}
                      className="tactile flex size-6 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground active:scale-95 dark:hover:bg-white/[0.08]">
                      <ArrowUpRightIcon className="size-3.5" />
                    </a>
                  </div>
                )}

                {/* Settings row */}
                <div
                  className={`flex items-center text-[13.5px] text-foreground/65 dark:text-foreground/70 ${
                    collapsed
                      ? "mx-auto size-9 justify-center rounded-[10px]"
                      : "h-[34px] gap-2.5 rounded-[9px] px-2.5"
                  }`}>
                  <SettingsIcon
                    strokeWidth={1.65}
                    className="size-4 shrink-0 text-foreground/50 dark:text-foreground/55"
                  />
                  {!collapsed && <span className="truncate">{isEn ? "Settings" : "Ayarlar"}</span>}
                </div>

                {/* User / Business Card */}
                <div
                  className={`flex items-center gap-2 rounded-[10px] p-1.5 ${
                    collapsed ? "justify-center" : ""
                  }`}>
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-foreground/[0.09] font-semibold text-[11px] text-foreground">
                    DK
                  </span>
                  {!collapsed && (
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[12.5px] text-foreground">Duru Klinik</p>
                      <p className="type-micro truncate text-muted-foreground">
                        {isEn ? "Team Workspace" : "Ekip Çalışma Alanı"}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </LayoutGroup>
          </m.aside>

          {/* Floating rounded main workspace canvas matching Shell.tsx */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background md:my-2 md:mr-2 md:rounded-[14px] md:ring-1 md:ring-[var(--hairline)] md:shadow-[var(--elev-sm)]">
            {/* DesktopTopBarContainer parity */}
            <header className="material-regular hidden h-14 shrink-0 items-center justify-between gap-3 border-border/50 border-b px-5 md:flex lg:px-6">
              <div className="flex min-w-0 items-center gap-2">
                <span className="type-footnote truncate font-medium text-muted-foreground">
                  {activeTitle}
                </span>
                <span className="type-micro max-w-[140px] truncate rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-muted-foreground">
                  Duru Klinik
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-44 items-center gap-2 rounded-xl border border-border/80 bg-card/65 px-2.5 text-muted-foreground text-xs lg:w-52">
                  <SearchIcon className="size-3.5 shrink-0" />
                  <span className="truncate">{isEn ? "Search..." : "Ara..."}</span>
                  <span className="ml-auto hidden items-center gap-0.5 font-mono text-[10px] text-muted-foreground/80 sm:inline-flex">
                    ⌘K
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPublicLink}
                  className="tactile type-caption inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/40 px-2.5 font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground">
                  {copied ? (
                    <CheckIcon className="size-3.5 text-[var(--signal-ok)]" />
                  ) : (
                    <CopyIcon className="size-3.5" />
                  )}
                  <span className="hidden lg:inline">
                    {isEn ? "Copy public link" : "Genel sayfa bağlantısını kopyala"}
                  </span>
                </button>
              </div>
            </header>

            {/* Scrollable View Body */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 md:p-5 lg:p-6">
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={activeTab}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, filter: "blur(3px)" }}
                  animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -5, filter: "blur(3px)" }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
                  {activeTab === "today" ? (
                    <TodayPanelBody
                      content={content}
                      dateLabel={dateLabel}
                      locale={locale}
                      appointments={appointments}
                      onConfirmAppointment={handleConfirmAppointment}
                      onNavigate={setActiveTab}
                    />
                  ) : activeTab === "bookings" ? (
                    <BookingsPreviewBody locale={locale} />
                  ) : activeTab === "customers" ? (
                    <CustomersPreviewBody locale={locale} />
                  ) : activeTab === "incentives-reviews" ? (
                    <IncentivesReviewsPreviewBody locale={locale} />
                  ) : activeTab === "stats" ? (
                    <StatsPreviewBody locale={locale} onNavigate={setActiveTab} />
                  ) : activeTab === "cash" ? (
                    <CashPreviewBody locale={locale} onNavigate={setActiveTab} />
                  ) : activeTab === "event-types" ? (
                    <EventTypesPreviewBody locale={locale} />
                  ) : activeTab === "availability" ? (
                    <AvailabilityPreviewBody locale={locale} />
                  ) : (
                    <TeamPreviewBody locale={locale} />
                  )}
                </m.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      <Notifications items={content.notifications} now={content.now} />
      <figcaption className="sr-only">{content.caption}</figcaption>
    </figure>
  );
}
