"use client";

import { RescheduleDialog } from "@components/dialog/RescheduleDialog";
import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  EllipsisIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  PlusIcon,
  RefreshCwIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type {
  DashboardHomeDto,
  DashboardPeriod,
  HomeBookingDto,
} from "@rondevu/features/dashboard-home/types";
import type {
  TeamDailyScheduleBookingDto,
  TeamDailyScheduleDto,
} from "@rondevu/features/voice-confirmation/types";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSheet,
  OriginPopover,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { getTeamPublicUrl } from "~/team/components/team-utils";
import type { ConfirmationActionHandlers } from "../components/confirmation-actions";
import { deriveConfirmationStatus } from "../components/confirmation-badge";
import { ManualBookingSheet } from "../components/manual-booking-sheet";
import {
  CompactMonthMatrix,
  NoScrollDayTimeline,
  NoScrollWeekTimeline,
} from "../components/no-scroll-timeline";
import {
  CountUp,
  fmtClock,
  SectionCard,
  Segmented,
  StatusBadge,
  useFormatDuration,
} from "../components/primitives";
import { TodaySkeleton } from "../components/skeletons";
import {
  type ConfirmationFilter,
  computeConfirmationCounts,
  type EmptySlotSelection,
  TeamBookingInspectorContent,
  TeamBookingInspectorDrawer,
  type TeamBookingWithStaff,
  TeamDaySchedule,
} from "../components/team-day-schedule";

function publicPageUrl(username: string | null) {
  return username ? `${WEBAPP_URL}/${username}` : WEBAPP_URL;
}

function parsePeriodParam(raw: string | null): DashboardPeriod {
  if (raw === "week" || raw === "month" || raw === "today") return raw;
  return "today";
}

function formatPeriodSubtitle(data: DashboardHomeDto, language: string): string {
  const nowDate = new Date(data.now);
  if (data.period === "today") {
    return new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "long",
      weekday: "long",
      timeZone: data.timeZone,
    }).format(nowDate);
  }
  if (data.period === "week") {
    const fmt = new Intl.DateTimeFormat(language, { day: "numeric", month: "short", timeZone: "UTC" });
    return `${fmt.format(new Date(`${data.periodStartKey}T12:00:00Z`))} – ${fmt.format(
      new Date(`${data.periodEndKey}T12:00:00Z`)
    )}`;
  }
  return new Intl.DateTimeFormat(language, {
    month: "long",
    year: "numeric",
    timeZone: data.timeZone,
  }).format(nowDate);
}

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

const FIRST_USE_STRIP_STORAGE_KEY = "rondevu_first_use_strip_dismissed_v1";

function FirstUseSetupStrip({
  shareUrl,
  reducedMotion,
}: {
  shareUrl: string;
  reducedMotion: boolean;
}) {
  const [dismissed, setDismissed] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(FIRST_USE_STRIP_STORAGE_KEY);
      setDismissed(stored === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  const handleDismiss = () => {
    triggerHaptic("light");
    setDismissed(true);
    try {
      window.localStorage.setItem(FIRST_USE_STRIP_STORAGE_KEY, "1");
    } catch {
      // ignore storage errors
    }
  };

  const handleShareCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      triggerHaptic("success");
      setCopied(true);
      showToast("Randevu linki kopyalandı", "success");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast("Link kopyalanamadı", "error");
    }
  };

  return (
    <AnimatePresence initial={false}>
      {!dismissed && (
        <m.section
          key="first-use-strip"
          aria-label="İlk kurulum adımları"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
          className="surface-card flex flex-col gap-3 rounded-xl border border-[var(--hairline)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="type-micro font-medium text-muted-foreground">Hızlı başlangıç</span>
            <Link
              href="/event-types"
              className="tactile type-caption inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 font-medium text-foreground transition-colors hover:border-foreground/40">
              <span className="type-micro tnum grid size-4 place-items-center rounded-full bg-foreground text-background">
                1
              </span>
              Hizmet ekle
            </Link>
            <span aria-hidden="true" className="type-micro text-muted-foreground">
              →
            </span>
            <Link
              href="/availability"
              className="tactile type-caption inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 font-medium text-foreground transition-colors hover:border-foreground/40">
              <span className="type-micro tnum grid size-4 place-items-center rounded-full bg-foreground text-background">
                2
              </span>
              Saatleri ayarla
            </Link>
            <span aria-hidden="true" className="type-micro text-muted-foreground">
              →
            </span>
            <button
              type="button"
              onClick={() => void handleShareCopy()}
              className="tactile type-caption inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 font-medium text-foreground transition-colors hover:border-foreground/40">
              <span className="type-micro tnum grid size-4 place-items-center rounded-full bg-foreground text-background">
                3
              </span>
              {copied ? (
                <>
                  <CheckIcon className="size-3.5" aria-hidden="true" />
                  Link kopyalandı
                </>
              ) : (
                "Linki paylaş"
              )}
            </button>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="İlk kurulum şeridini kapat"
            className="tactile type-micro self-end text-muted-foreground transition-colors hover:text-foreground sm:self-auto">
            Kapat
          </button>
        </m.section>
      )}
    </AnimatePresence>
  );
}

function EmptyState({
  username,
  teamSlug,
  onOpenManualBooking,
}: {
  username: string | null;
  teamSlug?: string | null;
  onOpenManualBooking: () => void;
}) {
  const { t } = useLocale();
  const url = teamSlug ? getTeamPublicUrl(teamSlug) : publicPageUrl(username);
  return (
    <PanelEmptyState
      variant="first-use"
      sketch="timeline"
      title={t("dash_empty_title")}
      description={t("dash_empty_description")}
      primaryAction={
        <Button size="sm" onClick={onOpenManualBooking}>
          <PlusIcon className="size-3.5" />
          {t("dash_manual_booking_btn")}
        </Button>
      }
      secondaryAction={
        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              triggerHaptic("success");
              showToast(t("link_copied"), "success");
            } catch {
              showToast(t("something_went_wrong"), "error");
            }
          }}>
          <CopyIcon className="size-3.5" />
          {t("dash_copy_link")}
        </Button>
      }
    />
  );
}

function formatDateKeyLabel(dateKey: string, language: string): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  return new Intl.DateTimeFormat(language, {
    day: "numeric",
    month: "long",
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
}

const PERIOD_ORDER: Record<DashboardPeriod, number> = {
  today: 0,
  week: 1,
  month: 2,
};

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[contenteditable='true'], [role='dialog'], [role='combobox']"));
}

function formatOperationalSummary({
  data,
  isTr,
  teamSchedule,
  showTeamScheduleMode,
}: {
  data: DashboardHomeDto;
  isTr: boolean;
  teamSchedule?: TeamDailyScheduleDto | null;
  showTeamScheduleMode: boolean;
}): string | null {
  if (data.period !== "today") return null;

  if (showTeamScheduleMode && teamSchedule) {
    const counts = computeConfirmationCounts(teamSchedule);
    const pending = counts.pending + counts.called;
    if (counts.all === 0) return isTr ? "Bugün program açık" : "Open schedule today";
    if (pending > 0) {
      return isTr
        ? `${counts.all} randevu · ${pending} onay bekliyor`
        : `${counts.all} bookings · ${pending} pending`;
    }
    return isTr ? `${counts.all} randevu planlı` : `${counts.all} bookings scheduled`;
  }

  const todayBookings = data.bookings.filter(
    (b) => b.dateKey === data.todayDateKey && b.displayStatus !== "cancelled"
  );
  const pendingCount = todayBookings.filter((b) => b.displayStatus === "pending").length;

  if (todayBookings.length === 0) {
    return isTr ? "Bugün program açık" : "Open schedule today";
  }

  const sorted = [...todayBookings].sort((a, b) => a.startMinute - b.startMinute);
  const nextBooking = sorted.find((b) => b.startMinute >= data.nowMinute);

  if (nextBooking) {
    const clock = fmtClock(nextBooking.startMinute);
    const isFirst = nextBooking.id === sorted[0].id;
    const base = isTr
      ? isFirst
        ? `İlk randevu ${clock}'da`
        : `Sıradaki ${clock}'da`
      : isFirst
        ? `First at ${clock}`
        : `Next at ${clock}`;
    if (pendingCount > 0) {
      return isTr ? `${base} · ${pendingCount} onay bekliyor` : `${base} · ${pendingCount} pending`;
    }
    return base;
  }

  const completedCount = todayBookings.filter(
    (b) => b.displayStatus === "completed" || b.startMinute + b.durationMinutes <= data.nowMinute
  ).length;
  if (completedCount > 0) {
    return isTr
      ? `Bugünkü ${completedCount} randevu tamamlandı`
      : `${completedCount} bookings completed today`;
  }

  return null;
}

function MiniOccupancyBars({ data }: { data: DashboardHomeDto }) {
  const { kpis, window: win, bookings, todayDateKey, period } = data;
  const slots = useMemo(() => {
    const count = 6;
    if (kpis.workingMinutes <= 0) {
      return Array.from({ length: count }, () => false);
    }
    if (period === "today" && win.end > win.start) {
      const span = win.end - win.start;
      const step = span / count;
      const active = bookings.filter(
        (b) => b.dateKey === todayDateKey && b.displayStatus !== "cancelled"
      );
      return Array.from({ length: count }, (_, idx) => {
        const s = win.start + idx * step;
        const e = s + step;
        return active.some((b) => b.startMinute < e && b.startMinute + b.durationMinutes > s);
      });
    }
    const ratio = Math.max(0, Math.min(1, kpis.bookedMinutes / kpis.workingMinutes));
    const filled = Math.round(ratio * count);
    return Array.from({ length: count }, (_, idx) => idx < filled);
  }, [bookings, kpis.bookedMinutes, kpis.workingMinutes, period, todayDateKey, win.end, win.start]);

  return (
    <svg
      width="24"
      height="14"
      viewBox="0 0 24 14"
      fill="none"
      aria-hidden="true"
      data-testid="kpi-mini-occupancy-svg"
      className="shrink-0">
      {slots.map((filled, idx) => (
        <rect
          key={idx}
          x={idx * 4}
          y={2}
          width={2.5}
          height={10}
          rx={1}
          className={filled ? "fill-foreground" : "fill-border"}
        />
      ))}
    </svg>
  );
}

function HomeKpiStrip({
  data,
  teamSchedule,
  onFilterPending,
  compact = false,
}: {
  data: DashboardHomeDto;
  teamSchedule?: TeamDailyScheduleDto | null;
  onFilterPending?: () => void;
  compact?: boolean;
}) {
  const { t, i18n } = useLocale();
  const { kpis, permissions } = data;
  const isTr = i18n.language.startsWith("tr");

  const teamCounts = teamSchedule && data.period === "today" ? computeConfirmationCounts(teamSchedule) : null;
  const totalCount = teamCounts ? teamCounts.all : kpis.bookingCount;
  const pendingCount = teamCounts ? teamCounts.pending + teamCounts.called : kpis.pendingCount;
  const freeMinutes = Math.max(0, kpis.workingMinutes - kpis.bookedMinutes);
  const freeHoursText =
    kpis.workingMinutes > 0
      ? `${(freeMinutes / 60).toFixed(1).replace(/\.0$/, "")} ${isTr ? "sa" : "h"}`
      : "—";

  const cellClass = cn(
    "tactile flex items-center justify-between gap-2 px-3.5 text-left transition-colors hover:bg-foreground/[0.03] dark:hover:bg-white/[0.03]",
    compact ? "min-h-[38px] py-1.5" : "min-h-[44px] py-2"
  );

  return (
    <div
      data-testid={
        teamCounts
          ? "home-kpi-strip-team"
          : permissions.canViewFinance
            ? "home-kpi-strip"
            : "home-kpi-strip-staff"
      }
      className="grid grid-cols-2 divide-x divide-y divide-[var(--hairline)] overflow-hidden rounded-xl border border-[var(--hairline)] bg-card/80 lg:grid-cols-4 lg:divide-y-0">
      {/* 1. Randevu */}
      <Link href="/bookings/upcoming" className={cellClass}>
        <span className="type-micro truncate text-muted-foreground">{t("dash_kpi_today_bookings")}</span>
        <span className="tnum text-sm font-semibold text-foreground">{totalCount}</span>
      </Link>

      {/* 2. Onay Bekleyen (clickable filter) */}
      {onFilterPending && teamCounts ? (
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onFilterPending();
          }}
          className={cellClass}>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {pendingCount > 0 && (
              <span className="size-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
            )}
            <span className="type-micro truncate text-muted-foreground">
              {t("dash_kpi_pending_confirmations")}
            </span>
          </span>
          <span className="tnum text-sm font-semibold text-foreground">{pendingCount}</span>
        </button>
      ) : (
        <Link href="/bookings/unconfirmed" className={cellClass}>
          <span className="inline-flex min-w-0 items-center gap-1.5">
            {pendingCount > 0 && (
              <span className="size-1.5 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
            )}
            <span className="type-micro truncate text-muted-foreground">
              {t("dash_kpi_pending_confirmations")}
            </span>
          </span>
          <span className="tnum text-sm font-semibold text-foreground">{pendingCount}</span>
        </Link>
      )}

      {/* 3. Tahmini Ciro (or Tamamlanan for restricted STAFF) */}
      {permissions.canViewFinance ? (
        <Link href="/kasa" className={cellClass}>
          <span className="type-micro truncate text-muted-foreground">
            {teamCounts ? t("dash_kpi_estimated_daily_revenue") : t("dash_kpi_expected_revenue")}
          </span>
          <span className="tnum text-sm font-semibold text-foreground">
            <CountUp
              key={`rev-${data.period}-${kpis.revenue}`}
              to={kpis.revenue}
              format={(v) => formatLira(v)}
            />
          </span>
        </Link>
      ) : (
        <Link href="/istatistik" className={cellClass}>
          <span className="type-micro truncate text-muted-foreground">{t("dash_kpi_completed")}</span>
          <span className="tnum text-sm font-semibold text-foreground">{kpis.completedCount}</span>
        </Link>
      )}

      {/* 4. Boş Saat */}
      <Link href="/availability" className={cellClass}>
        <span className="type-micro truncate text-muted-foreground">{t("dash_kpi_free_hours")}</span>
        <span className="inline-flex shrink-0 items-center gap-2">
          <MiniOccupancyBars data={data} />
          <span className="tnum text-sm font-semibold text-foreground">{freeHoursText}</span>
        </span>
      </Link>
    </div>
  );
}

function LiveWaitlistOfferStrip() {
  const { t } = useLocale();
  const { data } = trpc.viewer.waitlist.getStats.useQuery(undefined, { staleTime: 30_000 });
  const pendingCount = data?.offeredEntries ?? 0;
  if (pendingCount <= 0) return null;
  return (
    <Link
      href="/sira"
      className="flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-3 py-2 text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.03] sm:px-4">
      <span className="inline-flex items-center gap-2">
        <span className="size-2 rounded-full bg-amber-500" aria-hidden="true" />
        <span className="tnum">{t("panel_waitlist_today_banner", { count: pendingCount })}</span>
      </span>
      <span className="text-muted-foreground">→</span>
    </Link>
  );
}

function HomeAppointmentDetail({
  booking,
  dayBookings,
  shareUrl,
  onOpenManualBooking,
  canViewFinance,
  canManageFinance,
  canMarkNoShowOrDebt,
  onSelectBooking,
  onMarkNoShow,
  onMarkCredit,
  onRemoveCredit,
  onSettleCredit,
  onConfirmedBooking,
  isMutating,
}: {
  booking: HomeBookingDto | null;
  dayBookings?: HomeBookingDto[];
  shareUrl?: string;
  onOpenManualBooking?: () => void;
  canViewFinance: boolean;
  canManageFinance: boolean;
  canMarkNoShowOrDebt: boolean;
  onSelectBooking?: (booking: HomeBookingDto) => void;
  onMarkNoShow: (bookingId: number, noShow: boolean) => void;
  onMarkCredit: (bookingId: number, amount?: number) => void;
  onRemoveCredit: (bookingId: number) => void;
  onSettleCredit: (entryId: string) => void;
  onConfirmedBooking?: (bookingId: number) => void;
  isMutating: boolean;
}) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const formatDuration = useFormatDuration();
  const utils = trpc.useUtils();
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [creditInput, setCreditInput] = useState("");
  const [showCreditPrompt, setShowCreditPrompt] = useState(false);

  const confirm = trpc.viewer.bookings.confirm.useMutation({
    onSuccess: (_res, vars) => {
      triggerHaptic("success");
      if (vars.confirmed) {
        onConfirmedBooking?.(vars.bookingId);
      }
      showToast(t("booking_confirmation_success"), "success");
      void utils.viewer.dashboardHome.invalidate();
      void utils.viewer.dashboard.invalidate();
      void utils.viewer.bookings.invalidate();
    },
    onError: (error) => {
      triggerHaptic("error");
      showToast(error.message || t("booking_confirmation_failed"), "error");
    },
  });

  const [phoneCopied, setPhoneCopied] = useState(false);

  useEffect(() => {
    setShowCreditPrompt(false);
    setCreditInput("");
    setPhoneCopied(false);
  }, [booking?.id]);

  if (!booking) {
    return (
      <div className="grid content-start gap-4 py-2">
        <div>
          <p className="font-semibold text-sm text-foreground">{t("dash_quick_share_title")}</p>
          <p className="mt-1 text-muted-foreground text-xs leading-relaxed">{t("dash_quick_share_desc")}</p>
        </div>
        {shareUrl ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2">
            <span className="truncate font-mono text-muted-foreground text-xs">
              {shareUrl.replace(/^https?:\/\//, "")}
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(shareUrl);
                  triggerHaptic("success");
                  showToast(t("link_copied"), "success");
                } catch {
                  showToast(t("something_went_wrong"), "error");
                }
              }}>
              <CopyIcon className="size-3" />
              {t("copy")}
            </Button>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          {onOpenManualBooking ? (
            <Button size="sm" onClick={onOpenManualBooking}>
              <PlusIcon className="size-3.5" />
              {t("dash_manual_booking_btn")}
            </Button>
          ) : null}
          <Button size="sm" variant="outline" render={<Link href="/event-types" />}>
            {t("dash_edit_services")}
          </Button>
        </div>
      </div>
    );
  }

  const isActive = booking.displayStatus === "confirmed" || booking.displayStatus === "pending";
  const visibleEmail =
    booking.clientEmail && !isSmsCalEmail(booking.clientEmail) ? booking.clientEmail : null;
  const whatsappHref = booking.clientPhone ? `https://wa.me/${toWhatsAppDigits(booking.clientPhone)}` : null;
  const hasPrice = booking.price !== null && booking.price > 0;
  const canShowNoShowAction = canMarkNoShowOrDebt && booking.displayStatus !== "cancelled";
  const canShowCreditActions =
    canMarkNoShowOrDebt && canViewFinance && booking.displayStatus !== "cancelled" && !booking.noShow;
  const hasOverflowActions = canShowNoShowAction || canShowCreditActions || isActive;

  return (
    <div className="grid gap-4">
      {dayBookings && dayBookings.length > 1 && onSelectBooking && (
        <div className="flex flex-wrap gap-1 border-b border-border/60 pb-2.5">
          {dayBookings.map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => onSelectBooking(b)}
              className={cn(
                "rounded-md px-2 py-1 font-mono text-[11px] transition-colors",
                b.id === booking.id
                  ? "bg-foreground text-background dark:bg-[#F4F4F2] dark:text-[#121214]"
                  : "bg-foreground/[0.06] text-muted-foreground hover:text-foreground"
              )}>
              {fmtClock(b.startMinute)}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence mode="wait">
        <m.div
          key={booking.id}
          className="grid gap-3.5"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
          <div className="flex items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans antialiased">
              <StatusBadge status={booking.displayStatus} />
              {booking.historicalNoShowCount > 0 && (
                <span
                  data-testid="detail-no-show-history-badge"
                  className="inline-flex items-center gap-1.5 font-medium text-[12px] text-amber-600 tabular-nums dark:text-amber-400">
                  <span aria-hidden="true" className="text-muted-foreground/45">
                    ·
                  </span>
                  {t("dash_no_show_history_badge", { count: booking.historicalNoShowCount })}
                </span>
              )}
              {canViewFinance && booking.creditStatus === "open" && (
                <span className="inline-flex items-center gap-1.5 font-medium text-[12px] text-amber-600 tabular-nums dark:text-amber-400">
                  <span aria-hidden="true" className="text-muted-foreground/45">
                    ·
                  </span>
                  {t("dash_credit_badge")} · {formatLira(booking.creditAmount ?? booking.price ?? 0)}
                </span>
              )}
            </div>

            {hasOverflowActions && (
              <OriginPopover
                align="end"
                sideOffset={6}
                className="w-56 p-1.5"
                trigger={
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="outline"
                    disabled={isMutating}
                    aria-label={t("dash_booking_more_actions")}
                    data-testid="booking-actions-menu-trigger">
                    <EllipsisIcon className="size-3.5" />
                  </Button>
                }>
                {(close) => (
                  <div className="flex flex-col gap-0.5" role="menu" data-testid="booking-actions-menu">
                    {canShowNoShowAction && (
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isMutating}
                        data-testid="booking-menu-no-show"
                        onClick={() => {
                          onMarkNoShow(booking.id, !booking.noShow);
                          close();
                        }}
                        className="tactile flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                        <span>
                          {booking.noShow ? t("dash_action_undo_no_show") : t("dash_action_mark_no_show")}
                        </span>
                      </button>
                    )}

                    {canShowCreditActions && (
                      <>
                        {booking.creditStatus === "open" && booking.creditEntryId ? (
                          <>
                            {canManageFinance && (
                              <button
                                type="button"
                                role="menuitem"
                                disabled={isMutating}
                                data-testid="booking-menu-collect-credit"
                                onClick={() => {
                                  onSettleCredit(booking.creditEntryId!);
                                  close();
                                }}
                                className="tactile flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                                <span>{t("dash_action_collect")}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              role="menuitem"
                              disabled={isMutating}
                              data-testid="booking-menu-remove-credit"
                              onClick={() => {
                                onRemoveCredit(booking.id);
                                close();
                              }}
                              className="tactile flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.07]">
                              <span>{t("dash_action_undo_credit")}</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            role="menuitem"
                            disabled={isMutating}
                            data-testid="booking-menu-mark-credit"
                            onClick={() => {
                              if (hasPrice) {
                                onMarkCredit(booking.id, booking.price ?? undefined);
                                close();
                              } else {
                                setShowCreditPrompt(true);
                                close();
                              }
                            }}
                            className="tactile flex w-full items-center justify-between rounded-[8px] px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                            <span>{t("dash_action_mark_credit")}</span>
                            {hasPrice && booking.price !== null && (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {formatLira(booking.price)}
                              </span>
                            )}
                          </button>
                        )}
                      </>
                    )}

                    {isActive && (
                      <>
                        {(canShowNoShowAction || canShowCreditActions) && (
                          <div className="my-1 border-t border-border/60" />
                        )}
                        <Link
                          href={`/booking/${booking.uid}?cancel=true`}
                          role="menuitem"
                          onClick={() => close()}
                          className="tactile flex w-full items-center rounded-[8px] px-2.5 py-2 text-left text-xs font-medium text-[#F87171] transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                          {t("cancel")}
                        </Link>
                      </>
                    )}
                  </div>
                )}
              </OriginPopover>
            )}
          </div>

          <div className="grid gap-2.5 rounded-xl border border-border/60 bg-muted/35 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="type-callout truncate font-semibold text-foreground">
                  {booking.clientName ?? t("dash_unknown_client")}
                </p>
                <p className="type-footnote truncate text-muted-foreground">{booking.service}</p>
              </div>
              {booking.visits > 1 && (
                <span className="type-micro tnum shrink-0 rounded-full border border-border/70 bg-background/60 px-2 py-0.5 text-muted-foreground">
                  {t("dash_visit_n", { count: booking.visits })}
                </span>
              )}
            </div>

            {booking.clientPhone && (
              <div className="flex items-center justify-between gap-2 border-t border-border/50 pt-2">
                <span className="tnum type-caption truncate font-mono text-foreground">
                  {booking.clientPhone}
                </span>
                <div className="flex shrink-0 items-center gap-1">
                  {whatsappHref && (
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="WhatsApp"
                      title="WhatsApp"
                      onClick={() => triggerHaptic("selection")}
                      className="tactile flex size-7 items-center justify-center rounded-lg border border-border/70 bg-background/70 text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground">
                      <MessageCircleIcon className="size-3.5" aria-hidden="true" />
                    </a>
                  )}
                  <a
                    href={`tel:${booking.clientPhone}`}
                    aria-label={t("call")}
                    title={t("call")}
                    onClick={() => triggerHaptic("selection")}
                    className="tactile flex size-7 items-center justify-center rounded-lg border border-border/70 bg-background/70 text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground">
                    <PhoneIcon className="size-3.5" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    aria-label={t("copy")}
                    title={t("copy")}
                    onClick={async () => {
                      if (!booking.clientPhone) return;
                      try {
                        await navigator.clipboard.writeText(booking.clientPhone);
                        triggerHaptic("success");
                        showToast(t("copied_to_clipboard"), "success");
                        setPhoneCopied(true);
                        setTimeout(() => setPhoneCopied(false), 1500);
                      } catch {
                        showToast(t("something_went_wrong"), "error");
                      }
                    }}
                    className="tactile flex size-7 items-center justify-center rounded-lg border border-border/70 bg-background/70 text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground">
                    {phoneCopied ? (
                      <CheckIcon className="size-3.5 text-[var(--signal-ok)]" aria-hidden="true" />
                    ) : (
                      <CopyIcon className="size-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {visibleEmail && (
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <MailIcon className="size-3 shrink-0" aria-hidden="true" />
                <span className="type-caption truncate">{visibleEmail}</span>
              </div>
            )}
          </div>

          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-t border-border/60 pt-3 font-sans text-[13px] leading-[1.42] tracking-[0.002em] tabular-nums antialiased">
            <dt className="font-normal text-muted-foreground">{t("dash_time")}</dt>
            <dd className="font-medium text-foreground">
              {fmtClock(booking.startMinute)} – {fmtClock(booking.startMinute + booking.durationMinutes)}
            </dd>
            <dt className="font-normal text-muted-foreground">{t("dash_duration")}</dt>
            <dd className="font-medium text-foreground">{formatDuration(booking.durationMinutes)}</dd>
            {canViewFinance && booking.price !== null && (
              <>
                <dt className="font-normal text-muted-foreground">{t("dash_price")}</dt>
                <dd className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-medium text-foreground">
                  <span>{booking.price === 0 ? t("dash_free") : formatLira(booking.price)}</span>
                  {booking.appliedCoupon && (
                    <span className="inline-flex items-baseline gap-1 text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
                      <span aria-hidden="true" className="text-muted-foreground/45">
                        ·
                      </span>
                      <span className="text-muted-foreground">{booking.appliedCoupon.code}</span>
                      <span aria-hidden="true" className="text-muted-foreground/45">
                        ·
                      </span>
                      <span>−{formatLira(booking.appliedCoupon.discountAmount)}</span>
                    </span>
                  )}
                </dd>
              </>
            )}
          </dl>

          {canViewFinance && booking.creditStatus === "open" && booking.creditEntryId && canManageFinance && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--signal-warn)]/35 bg-[var(--signal-warn)]/10 px-3 py-2">
              <span className="type-caption tnum font-medium text-foreground">
                {t("dash_credit_badge")}: {formatLira(booking.creditAmount ?? booking.price ?? 0)}
              </span>
              <Button
                size="xs"
                variant="outline"
                disabled={isMutating}
                onClick={() => onSettleCredit(booking.creditEntryId!)}>
                {t("dash_action_collect")}
              </Button>
            </div>
          )}

          {booking.note && (
            <p className="whitespace-pre-wrap rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-xs">
              {booking.note}
            </p>
          )}

          {showCreditPrompt && canShowCreditActions && (
            <form
              className="grid gap-2 rounded-xl border border-border/70 bg-muted/30 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number(creditInput.replace(",", "."));
                if (!Number.isFinite(parsed) || parsed <= 0) return;
                onMarkCredit(booking.id, parsed);
                setCreditInput("");
                setShowCreditPrompt(false);
              }}>
              <label className="font-medium text-xs">{t("dash_credit_amount_prompt")}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  step="any"
                  autoFocus
                  placeholder="450"
                  value={creditInput}
                  onChange={(e) => setCreditInput(e.target.value)}
                  className="h-8 min-w-0 flex-1 rounded-lg border border-border bg-background px-2.5 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
                />
                <Button type="submit" size="xs" disabled={!creditInput || Number(creditInput) <= 0}>
                  {t("dash_credit_save")}
                </Button>
                <Button type="button" size="xs" variant="ghost" onClick={() => setShowCreditPrompt(false)}>
                  {t("cancel")}
                </Button>
              </div>
            </form>
          )}

          {/* Primary clean operational actions (secondary actions live inside the ... menu) */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-3">
            {booking.displayStatus === "pending" && (
              <Button
                size="xs"
                disabled={confirm.isPending}
                onClick={() => confirm.mutate({ bookingId: booking.id, confirmed: true })}>
                {t("confirm")}
              </Button>
            )}

            {isActive && (
              <Button size="xs" variant="outline" onClick={() => setRescheduleOpen(true)}>
                {t("reschedule")}
              </Button>
            )}

            <Button
              size="xs"
              variant="link"
              className="px-1.5 text-muted-foreground"
              render={<Link href={`/booking/${booking.uid}`} />}>
              {t("dash_open_booking")}
            </Button>
          </div>
        </m.div>
      </AnimatePresence>

      <RescheduleDialog
        isOpenDialog={rescheduleOpen}
        setIsOpenDialog={(value) => {
          setRescheduleOpen(value);
          void utils.viewer.dashboardHome.invalidate();
        }}
        bookingUid={booking.uid}
      />
    </div>
  );
}

export function HomeView({ initialPeriod }: { initialPeriod?: DashboardPeriod }) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const { reducedMotion } = useAccessibilityPrefs();
  const router = useRouter();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();
  const { data: me } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 60_000 });

  const urlPeriod = parsePeriodParam(searchParams?.get("period") ?? initialPeriod ?? null);
  const [period, setPeriod] = useState<DashboardPeriod>(urlPeriod);
  const [periodDirection, setPeriodDirection] = useState<1 | -1>(1);
  const [recentlyConfirmedId, setRecentlyConfirmedId] = useState<number | null>(null);
  const [teamViewMode, setTeamViewMode] = useState<"schedule" | "list">("schedule");
  const [teamDateKey, setTeamDateKey] = useState<string | null>(null);
  const [confirmFilter, setConfirmFilter] = useState<ConfirmationFilter>("all");
  const [selectedBookingId, setSelectedBookingId] = useState<number | null>(null);
  const [selectedTeamEntry, setSelectedTeamEntry] = useState<TeamBookingWithStaff | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [manualBookingOpen, setManualBookingOpen] = useState(false);
  const [manualStartTime, setManualStartTime] = useState<string | null>(null);
  const [manualStaffUserId, setManualStaffUserId] = useState<number | null>(null);
  const [callingBookingId, setCallingBookingId] = useState<number | null>(null);
  const [undoBanner, setUndoBanner] = useState<{
    message: string;
    onUndo: () => void;
  } | null>(null);

  useEffect(() => {
    setPeriod(urlPeriod);
  }, [urlPeriod]);

  useEffect(() => {
    if (searchParams?.get("manual") === "1" || searchParams?.get("new") === "1") {
      setManualStartTime(null);
      setManualBookingOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    const onQuickBooking = () => {
      setManualStartTime(null);
      setManualBookingOpen(true);
    };
    window.addEventListener("rondevu:quick-booking", onQuickBooking);
    return () => window.removeEventListener("rondevu:quick-booking", onQuickBooking);
  }, []);

  useEffect(() => {
    if (!undoBanner) return;
    const timer = setTimeout(() => setUndoBanner(null), 6000);
    return () => clearTimeout(timer);
  }, [undoBanner]);

  const { data, isPending, isError, isFetching, refetch } = trpc.viewer.dashboardHome.get.useQuery(
    { period },
    { refetchInterval: 60_000, placeholderData: (prev) => prev }
  );

  const isTeamWorkspace = data?.workspaceMode === "team";
  const activeDateKey = teamDateKey ?? data?.todayDateKey ?? null;

  const {
    data: teamSchedule,
    isFetching: isTeamScheduleFetching,
    refetch: refetchTeamSchedule,
  } = trpc.viewer.voiceConfirmation.teamDailySchedule.useQuery(
    { dateKey: activeDateKey ?? "2026-01-01" },
    {
      enabled: Boolean(isTeamWorkspace && period === "today" && activeDateKey),
      refetchInterval: 60_000,
      retry: false,
    }
  );

  const invalidateHome = () => {
    void utils.viewer.dashboardHome.invalidate();
    void utils.viewer.dashboard.invalidate();
    void utils.viewer.voiceConfirmation.invalidate();
  };

  const markNoShowMut = trpc.viewer.dashboardHome.markBookingNoShow.useMutation({
    onSuccess: (res) => {
      triggerHaptic("success");
      invalidateHome();
      if (res.noShow) {
        setUndoBanner({
          message: t("dash_toast_no_show_marked"),
          onUndo: () => markNoShowMut.mutate({ bookingId: res.bookingId, noShow: false }),
        });
      } else {
        showToast(t("dash_toast_no_show_reverted"), "success");
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const markCreditMut = trpc.viewer.dashboardHome.markBookingCredit.useMutation({
    onSuccess: (entry) => {
      triggerHaptic("success");
      invalidateHome();
      if (entry.bookingId) {
        const bookingId = entry.bookingId;
        setUndoBanner({
          message: t("dash_toast_credit_saved", { amount: formatLira(entry.amount) }),
          onUndo: () => removeCreditMut.mutate({ bookingId }),
        });
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const removeCreditMut = trpc.viewer.dashboardHome.removeBookingCredit.useMutation({
    onSuccess: () => {
      triggerHaptic("selection");
      invalidateHome();
      showToast(t("dash_toast_credit_reverted"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const settleLedgerMut = trpc.viewer.dashboardHome.settleLedgerEntry.useMutation({
    onSuccess: (entry) => {
      triggerHaptic("success");
      invalidateHome();
      showToast(entry.status === "settled" ? t("dash_toast_collected") : t("dash_toast_reopened"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const manualVoiceActionMut = trpc.viewer.voiceConfirmation.manualConfirmOrCancel.useMutation({
    onSuccess: (_res, vars) => {
      invalidateHome();
      if (vars.action === "confirm") {
        triggerHaptic("success");
        setUndoBanner({
          message: t("confirm_toast_approved"),
          onUndo: () => manualVoiceActionMut.mutate({ bookingId: vars.bookingId, action: "cancel" }),
        });
      } else {
        triggerHaptic("warning");
        setUndoBanner({
          message: t("confirm_toast_cancelled"),
          onUndo: () => manualVoiceActionMut.mutate({ bookingId: vars.bookingId, action: "confirm" }),
        });
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const triggerCallMut = trpc.viewer.voiceConfirmation.triggerCall.useMutation({
    onMutate: (vars) => {
      setCallingBookingId(vars.bookingId);
    },
    onSuccess: () => {
      triggerHaptic("success");
      invalidateHome();
      showToast(t("confirm_toast_call_queued"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("confirm_toast_call_failed"), "error");
    },
    onSettled: () => {
      setCallingBookingId(null);
    },
  });

  const addTrustedMut = trpc.viewer.voiceConfirmation.addTrustedPhone.useMutation({
    onSuccess: (added) => {
      triggerHaptic("success");
      invalidateHome();
      setUndoBanner({
        message: t("confirm_toast_trusted_added"),
        onUndo: () => removeTrustedMut.mutate({ id: added.id }),
      });
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const removeTrustedMut = trpc.viewer.voiceConfirmation.removeTrustedPhone.useMutation({
    onSuccess: (_res, vars) => {
      triggerHaptic("selection");
      invalidateHome();
      if (vars.phone) {
        const phoneToRestore = vars.phone;
        setUndoBanner({
          message: t("confirm_toast_trusted_removed"),
          onUndo: () => addTrustedMut.mutate({ phone: phoneToRestore }),
        });
      } else {
        showToast(t("confirm_toast_trusted_removed"), "success");
      }
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const isMutating =
    markNoShowMut.isPending ||
    markCreditMut.isPending ||
    removeCreditMut.isPending ||
    settleLedgerMut.isPending ||
    manualVoiceActionMut.isPending ||
    triggerCallMut.isPending ||
    addTrustedMut.isPending ||
    removeTrustedMut.isPending;

  const teamConfirmHandlers: ConfirmationActionHandlers = {
    onConfirm: (b: TeamDailyScheduleBookingDto) =>
      manualVoiceActionMut.mutate({ bookingId: b.bookingId, action: "confirm" }),
    onCancel: (b: TeamDailyScheduleBookingDto) =>
      manualVoiceActionMut.mutate({ bookingId: b.bookingId, action: "cancel" }),
    onCallAgain: (b: TeamDailyScheduleBookingDto) => triggerCallMut.mutate({ bookingId: b.bookingId }),
    onToggleTrusted: (b: TeamDailyScheduleBookingDto) => {
      const phone = b.normalizedPhone ?? b.customerPhone;
      if (!phone) return;
      if (b.isTrustedPhone) {
        removeTrustedMut.mutate({ phone });
      } else {
        addTrustedMut.mutate({ phone, label: b.customerName ?? undefined });
      }
    },
    callingBookingId,
    isMutating,
  };

  const periodOptions = useMemo(
    () => [
      { value: "today" as const, label: t("dash_period_today") },
      { value: "week" as const, label: t("dash_period_week") },
      { value: "month" as const, label: t("dash_period_month") },
    ],
    [t]
  );

  const handlePeriodChange = (next: DashboardPeriod) => {
    setPeriodDirection(PERIOD_ORDER[next] >= PERIOD_ORDER[period] ? 1 : -1);
    setPeriod(next);
    setSelectedBookingId(null);
    setSelectedTeamEntry(null);
    setSelectedDateKey(null);
    router.replace(next === "today" ? "/bugun" : `/bugun?period=${next}`, { scroll: false });
  };

  useEffect(() => {
    if (recentlyConfirmedId === null) return;
    const timer = setTimeout(() => setRecentlyConfirmedId(null), 2200);
    return () => clearTimeout(timer);
  }, [recentlyConfirmedId]);

  useEffect(() => {
    if (!data) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableKeyboardTarget(e.target)) return;
      if (manualBookingOpen || mobileSheetOpen) return;

      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        triggerHaptic("light");
        setManualStartTime(null);
        setManualStaffUserId(null);
        setManualBookingOpen(true);
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const list = (
          selectedDateKey
            ? data.bookings.filter((b) => b.dateKey === selectedDateKey)
            : data.bookings.filter((b) => b.dateKey === data.todayDateKey)
        )
          .slice()
          .sort((a, b) => a.startMinute - b.startMinute);
        if (list.length === 0) return;
        e.preventDefault();
        const currentIdx = list.findIndex((b) => b.id === selectedBookingId);
        const nextIdx =
          e.key === "ArrowDown"
            ? currentIdx < 0
              ? 0
              : (currentIdx + 1) % list.length
            : currentIdx <= 0
              ? list.length - 1
              : currentIdx - 1;
        const next = list[nextIdx];
        if (next) {
          triggerHaptic("selection");
          setSelectedBookingId(next.id);
          setSelectedDateKey(next.dateKey);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [data, manualBookingOpen, mobileSheetOpen, selectedBookingId, selectedDateKey]);

  if (isPending && !data) return <TodaySkeleton />;
  if (isError || !data) {
    return (
      <PanelEmptyState
        variant="error"
        sketch="error"
        title={t("something_went_wrong")}
        primaryAction={
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            <RefreshCwIcon className="size-3.5" />
            {t("try_again")}
          </Button>
        }
        className="mx-auto my-8 max-w-md"
      />
    );
  }

  const showTeamScheduleMode = Boolean(isTeamWorkspace && period === "today" && teamSchedule);
  const confirmationCounts = teamSchedule ? computeConfirmationCounts(teamSchedule) : null;

  const pendingBookings = data.bookings.filter((b) => b.displayStatus === "pending");

  const dayBookings = selectedDateKey
    ? data.bookings.filter((b) => b.dateKey === selectedDateKey)
    : data.bookings.filter((b) => b.dateKey === data.todayDateKey);

  const fallbackBooking =
    dayBookings.find((b) => b.startMinute + b.durationMinutes > data.nowMinute) ??
    dayBookings[0] ??
    data.bookings[0] ??
    null;

  const selectedBooking = data.bookings.find((b) => b.id === selectedBookingId) ?? fallbackBooking;

  const resolvedTeamEntry: TeamBookingWithStaff | null = (() => {
    if (!teamSchedule || !selectedTeamEntry) return null;
    for (const s of teamSchedule.staff) {
      const match = s.bookings.find((b) => b.bookingId === selectedTeamEntry.booking.bookingId);
      if (match) {
        return {
          booking: match,
          staff: s,
          status: deriveConfirmationStatus(match),
        };
      }
    }
    return null;
  })();

  const handleSelectBooking = (booking: HomeBookingDto) => {
    setSelectedBookingId(booking.id);
    setSelectedDateKey(booking.dateKey);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobileSheetOpen(true);
    }
  };

  const handleSelectTeamBooking = (entry: TeamBookingWithStaff | null) => {
    setSelectedTeamEntry(entry);
    if (entry && typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobileSheetOpen(true);
    } else if (!entry) {
      setMobileSheetOpen(false);
    }
  };

  const handleSelectTeamEmptySlot = (slot: EmptySlotSelection) => {
    setManualStartTime(slot.startTimeHHMM);
    setManualStaffUserId(slot.staffUserId);
    setManualBookingOpen(true);
  };

  const handleSelectDay = (dateKey: string) => {
    setSelectedDateKey(dateKey);
    const first = data.bookings.find((b) => b.dateKey === dateKey) ?? null;
    if (first) setSelectedBookingId(first.id);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches && first) {
      setMobileSheetOpen(true);
    }
  };

  const timelineTitle = showTeamScheduleMode
    ? teamViewMode === "list"
      ? t("dash_view_confirmation_list")
      : t("dash_view_staff_schedule")
    : period === "today"
      ? t("dash_timeline")
      : period === "week"
        ? t("dash_week_timeline")
        : t("dash_month_matrix");

  const headerTitle =
    period === "today"
      ? t("dash_nav_home")
      : period === "week"
        ? t("dash_period_week_title")
        : t("dash_period_month_title");

  const isAnyFetching = isFetching || isTeamScheduleFetching;
  const effectiveTeamDateKey = activeDateKey ?? data.todayDateKey;
  const operationalSummary = formatOperationalSummary({
    data,
    isTr,
    teamSchedule,
    showTeamScheduleMode,
  });

  return (
    <div className={cn("grid w-full gap-4 transition-opacity duration-150", isAnyFetching && "opacity-90")}>
      {/* A. Header & View / Period Switcher */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="type-title-2">{headerTitle}</h1>
            </div>
            <p className="type-footnote tnum text-muted-foreground" data-testid="home-operational-subtitle">
              {isTeamWorkspace && period === "today"
                ? formatDateKeyLabel(effectiveTeamDateKey, i18n.language)
                : formatPeriodSubtitle(data, i18n.language)}
              {operationalSummary ? (
                <>
                  {" · "}
                  <span>{operationalSummary}</span>
                </>
              ) : (
                data.hasAnyBooking && (
                  <>
                    {" · "}
                    {t("dash_bookings_count", {
                      count:
                        showTeamScheduleMode && confirmationCounts
                          ? confirmationCounts.all
                          : data.kpis.bookingCount,
                    })}
                    {pendingBookings.length > 0 && !showTeamScheduleMode && (
                      <>
                        {" · "}
                        <span className="text-[var(--signal-warn)]">
                          {t("panel_pending_short", { count: pendingBookings.length })}
                        </span>
                      </>
                    )}
                  </>
                )
              )}
            </p>
          </div>
          <div className="flex items-center gap-1.5 md:hidden">
            <Button
              size="sm"
              className="h-9 rounded-[10px] px-3"
              onClick={() => {
                triggerHaptic("light");
                setManualBookingOpen(true);
              }}>
              <PlusIcon />
              {t("dash_new_booking_short")}
            </Button>
          </div>
        </div>

        {/* Desktop & Mobile Period Selector (3-way: Day | Week | Month) */}
        <div className="w-full md:w-auto">
          <Segmented
            value={period}
            options={periodOptions}
            onChange={handlePeriodChange}
            label={t("dash_period_label")}
            layoutId="home-period"
            className="grid h-10 w-full grid-cols-3 md:inline-flex md:h-9 md:w-auto"
          />
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <Button
            className="h-9 rounded-[10px] px-3.5"
            onClick={() => {
              triggerHaptic("light");
              setManualBookingOpen(true);
            }}>
            <PlusIcon />
            {t("dash_new_booking")}
          </Button>
        </div>
      </div>

      {/* First-Use 3-Step Dismissible Setup Strip for New / Empty Accounts */}
      {!data.hasAnyBooking && (
        <FirstUseSetupStrip
          shareUrl={
            data.workspaceMode === "team" && me?.teamSummary?.slug
              ? getTeamPublicUrl(me.teamSummary.slug)
              : publicPageUrl(data.username)
          }
          reducedMotion={reducedMotion}
        />
      )}

      {/* 6-second Undo Banner */}
      <AnimatePresence>
        {undoBanner && (
          <m.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={SPRINGS.reposition}
            className="material-regular flex items-center justify-between gap-3 rounded-xl border border-[var(--signal-warn)]/35 px-4 py-2.5 text-foreground text-xs">
            <span>{undoBanner.message}</span>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                undoBanner.onUndo();
                setUndoBanner(null);
              }}>
              {t("dash_action_undo")}
            </Button>
          </m.div>
        )}
      </AnimatePresence>

      {!data.hasAnyBooking && !showTeamScheduleMode ? (
        <EmptyState
          username={data.username}
          teamSlug={data.workspaceMode === "team" ? (me?.teamSummary?.slug ?? null) : null}
          onOpenManualBooking={() => setManualBookingOpen(true)}
        />
      ) : (
        <>
          {/* B. 4 Equal KPI Strip */}
          <HomeKpiStrip
            data={data}
            teamSchedule={showTeamScheduleMode ? teamSchedule : null}
            onFilterPending={() => setConfirmFilter((prev) => (prev === "pending" ? "all" : "pending"))}
            compact={showTeamScheduleMode}
          />
          <LiveWaitlistOfferStrip />

          {/* Mobile Compact Pending Strip */}
          {!showTeamScheduleMode && pendingBookings.length > 0 && (
            <Link
              href="/bookings/unconfirmed"
              className="tactile flex items-center justify-between gap-2 rounded-xl border border-[var(--signal-warn)]/35 bg-[var(--signal-warn)]/10 px-3.5 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-[var(--signal-warn)]/15 lg:hidden">
              <span className="inline-flex min-w-0 items-center gap-2 truncate">
                <span className="size-1.5 shrink-0 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
                {t("dash_pulse_pending_count", { count: pendingBookings.length })}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                {t("dash_view_all")}
                <ArrowUpRightIcon className="size-3.5" />
              </span>
            </Link>
          )}

          {/* C. Team Schedule (12/12 Full-Width + Scrim-Free Parallel Drawer) OR Individual 8+4 Bento */}
          {showTeamScheduleMode && teamSchedule ? (
            <div className="flex w-full items-start gap-4">
              <div className="min-w-0 flex-1">
                <TeamDaySchedule
                  schedule={teamSchedule}
                  mode={teamViewMode}
                  onModeChange={setTeamViewMode}
                  filter={confirmFilter}
                  onFilterChange={setConfirmFilter}
                  selectedBookingId={resolvedTeamEntry?.booking.bookingId ?? null}
                  onSelectBooking={handleSelectTeamBooking}
                  onSelectEmptySlot={handleSelectTeamEmptySlot}
                  handlers={teamConfirmHandlers}
                  nowMinute={data.nowMinute}
                  isToday={effectiveTeamDateKey === data.todayDateKey}
                  dateKey={effectiveTeamDateKey}
                  todayDateKey={data.todayDateKey}
                  onDateChange={(nextDateKey) => {
                    setTeamDateKey(nextDateKey);
                    setSelectedTeamEntry(null);
                  }}
                  windowRange={data.window}
                  onOpenManualBooking={() => {
                    setManualStartTime(null);
                    setManualStaffUserId(null);
                    setManualBookingOpen(true);
                  }}
                />
              </div>

              <TeamBookingInspectorDrawer
                entry={resolvedTeamEntry}
                timeZone={teamSchedule.timeZone}
                handlers={teamConfirmHandlers}
                onClose={() => setSelectedTeamEntry(null)}
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
              <SectionCard
                title={timelineTitle}
                className="flex h-full min-h-[460px] flex-col lg:col-span-8"
                action={
                  <div className="flex items-center gap-2">
                    {period !== "month" && (
                      <span className="font-mono text-muted-foreground text-xs tabular-nums">
                        {fmtClock(data.window.start)} – {fmtClock(data.window.end)}
                      </span>
                    )}
                  </div>
                }
                bodyClassName="flex-1 overflow-hidden p-2 sm:p-3">
                <AnimatePresence mode="wait" initial={false}>
                  <m.div
                    key={period}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: periodDirection * 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: periodDirection * -12 }}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                    className="h-full">
                    {period === "today" && (
                      <NoScrollDayTimeline
                        data={data}
                        selectedId={selectedBooking?.id ?? null}
                        recentlyConfirmedId={recentlyConfirmedId}
                        onSelectBooking={handleSelectBooking}
                        onSelectEmptySlot={(startTime) => {
                          setManualStartTime(startTime);
                          setManualBookingOpen(true);
                        }}
                      />
                    )}
                    {period === "week" && (
                      <NoScrollWeekTimeline
                        data={data}
                        selectedId={selectedBooking?.id ?? null}
                        onSelectBooking={handleSelectBooking}
                        onSelectDay={handleSelectDay}
                      />
                    )}
                    {period === "month" && (
                      <CompactMonthMatrix
                        data={data}
                        selectedDateKey={selectedDateKey ?? data.todayDateKey}
                        onSelectDay={(cell) => handleSelectDay(cell.dateKey)}
                      />
                    )}
                  </m.div>
                </AnimatePresence>
              </SectionCard>

              <div className="hidden flex-col gap-3 lg:col-span-4 lg:flex">
                {pendingBookings.length > 0 && (
                  <Link
                    href="/bookings/unconfirmed"
                    className="tactile flex items-center justify-between gap-2 rounded-xl border border-[var(--signal-warn)]/35 bg-[var(--signal-warn)]/10 px-3.5 py-2.5 text-xs font-medium text-foreground transition-colors hover:bg-[var(--signal-warn)]/15">
                    <span className="inline-flex min-w-0 items-center gap-2 truncate">
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-[var(--signal-warn)]"
                        aria-hidden="true"
                      />
                      {t("dash_pulse_pending_count", { count: pendingBookings.length })}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                      {t("dash_view_all")}
                      <ArrowUpRightIcon className="size-3.5" />
                    </span>
                  </Link>
                )}

                <aside className="flex flex-1 flex-col justify-between rounded-xl border border-border bg-card p-4 shadow-[inset_0_1px_0_var(--glass-specular)]">
                  <HomeAppointmentDetail
                    booking={selectedBooking}
                    dayBookings={selectedDateKey ? dayBookings : undefined}
                    shareUrl={
                      data.workspaceMode === "team" && me?.teamSummary?.slug
                        ? getTeamPublicUrl(me.teamSummary.slug)
                        : publicPageUrl(data.username)
                    }
                    onOpenManualBooking={() => setManualBookingOpen(true)}
                    canViewFinance={data.permissions.canViewFinance}
                    canManageFinance={data.permissions.canManageFinance}
                    canMarkNoShowOrDebt={data.permissions.canMarkNoShowOrDebt}
                    onSelectBooking={handleSelectBooking}
                    onMarkNoShow={(bookingId, noShow) => markNoShowMut.mutate({ bookingId, noShow })}
                    onMarkCredit={(bookingId, amount) => markCreditMut.mutate({ bookingId, amount })}
                    onRemoveCredit={(bookingId) => removeCreditMut.mutate({ bookingId })}
                    onSettleCredit={(entryId) => settleLedgerMut.mutate({ entryId, settled: true })}
                    onConfirmedBooking={(bookingId) => setRecentlyConfirmedId(bookingId)}
                    isMutating={isMutating}
                  />
                </aside>
              </div>
            </div>
          )}

          <div className="lg:hidden">
            <FluidSheet
              open={
                mobileSheetOpen &&
                (showTeamScheduleMode ? resolvedTeamEntry !== null : selectedBooking !== null)
              }
              onOpenChange={(open) => {
                setMobileSheetOpen(open);
                if (!open && showTeamScheduleMode) {
                  setSelectedTeamEntry(null);
                }
              }}
              side="bottom"
              modal
              title={
                showTeamScheduleMode
                  ? (resolvedTeamEntry?.booking.customerName ?? t("dash_unknown_client"))
                  : (selectedBooking?.clientName ?? t("dash_unknown_client"))
              }
              description={
                showTeamScheduleMode ? resolvedTeamEntry?.booking.serviceTitle : selectedBooking?.service
              }>
              {showTeamScheduleMode && teamSchedule && resolvedTeamEntry ? (
                <TeamBookingInspectorContent
                  entry={resolvedTeamEntry}
                  timeZone={teamSchedule.timeZone}
                  handlers={teamConfirmHandlers}
                />
              ) : (
                <HomeAppointmentDetail
                  booking={selectedBooking}
                  dayBookings={selectedDateKey ? dayBookings : undefined}
                  canViewFinance={data.permissions.canViewFinance}
                  canManageFinance={data.permissions.canManageFinance}
                  canMarkNoShowOrDebt={data.permissions.canMarkNoShowOrDebt}
                  onSelectBooking={handleSelectBooking}
                  onMarkNoShow={(bookingId, noShow) => markNoShowMut.mutate({ bookingId, noShow })}
                  onMarkCredit={(bookingId, amount) => markCreditMut.mutate({ bookingId, amount })}
                  onRemoveCredit={(bookingId) => removeCreditMut.mutate({ bookingId })}
                  onSettleCredit={(entryId) => settleLedgerMut.mutate({ entryId, settled: true })}
                  isMutating={isMutating}
                />
              )}
            </FluidSheet>
          </div>
        </>
      )}
      <ManualBookingSheet
        open={manualBookingOpen}
        onOpenChange={(open) => {
          setManualBookingOpen(open);
          if (!open) {
            setManualStartTime(null);
            setManualStaffUserId(null);
          }
        }}
        defaultDateKey={selectedDateKey ?? effectiveTeamDateKey}
        defaultStartTime={manualStartTime}
        defaultStaffUserId={manualStaffUserId}
        staffOptions={
          showTeamScheduleMode && teamSchedule
            ? teamSchedule.staff.map((s) => ({ userId: s.userId, name: s.name }))
            : undefined
        }
      />
    </div>
  );
}

export default HomeView;
