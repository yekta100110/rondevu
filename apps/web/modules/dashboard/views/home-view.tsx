"use client";

import { RescheduleDialog } from "@components/dialog/RescheduleDialog";
import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import {
  ArrowUpRightIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  EllipsisIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneCallIcon,
  PhoneIcon,
  PlusIcon,
  RefreshCwIcon,
  XIcon,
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
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
  ConfirmationFilterStrip,
  computeConfirmationCounts,
  TeamBookingDetailPanel,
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
  const url = teamSlug ? `${WEBAPP_URL}/team/${teamSlug}` : publicPageUrl(username);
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

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const base = new Date(`${dateKey}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + deltaDays);
  const y = base.getUTCFullYear();
  const m = String(base.getUTCMonth() + 1).padStart(2, "0");
  const d = String(base.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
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

function HomeKpiStrip({
  data,
  teamSchedule,
  onFilterPending,
}: {
  data: DashboardHomeDto;
  teamSchedule?: TeamDailyScheduleDto | null;
  onFilterPending?: () => void;
}) {
  const { t, i18n } = useLocale();
  const { kpis, permissions } = data;
  const isTr = i18n.language.startsWith("tr");

  const deltaText =
    kpis.revenueDeltaPercent !== null
      ? isTr
        ? `${kpis.revenueDeltaPercent > 0 ? "+" : kpis.revenueDeltaPercent < 0 ? "-" : ""}%${Math.abs(kpis.revenueDeltaPercent)}`
        : `${kpis.revenueDeltaPercent > 0 ? "+" : ""}${kpis.revenueDeltaPercent}%`
      : null;

  const noShowRateText =
    kpis.noShowCount === 0
      ? t("dash_kpi_no_show_zero")
      : kpis.noShowRate !== null
        ? isTr
          ? `%${kpis.noShowRate.toFixed(1).replace(".", ",")} ${t("dash_kpi_rate_suffix")}`
          : `${kpis.noShowRate.toFixed(1)}% ${t("dash_kpi_rate_suffix")}`
        : "";

  const completionRate =
    kpis.bookingCount > 0 ? Math.round((kpis.completedCount / kpis.bookingCount) * 100) : null;

  const occupancyPercent = kpis.occupancyPercent;
  const bookedHoursText = (kpis.bookedMinutes / 60).toFixed(1).replace(/\.0$/, "");
  const workingHoursText = (kpis.workingMinutes / 60).toFixed(1).replace(/\.0$/, "");
  const occupancySubText =
    kpis.workingMinutes > 0
      ? t("dash_kpi_occupancy_hours", { booked: bookedHoursText, total: workingHoursText })
      : t("dash_kpi_occupancy_no_schedule");

  const cardClass =
    "tactile group relative flex h-full min-h-[116px] flex-col justify-between overflow-hidden rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-foreground/25 shadow-[inset_0_1px_0_var(--glass-specular)]";

  if (teamSchedule && data.period === "today") {
    const counts = computeConfirmationCounts(teamSchedule);
    const confirmedTotal = counts.confirmed + counts.trusted;
    const pendingTotal = counts.pending + counts.called;
    const confirmPct = counts.all > 0 ? Math.round((confirmedTotal / counts.all) * 100) : 0;

    return (
      <div className="grid grid-cols-2 items-stretch gap-3 lg:grid-cols-4" data-testid="home-kpi-strip-team">
        {/* 1. Bugünkü Randevular */}
        <Link href="/istatistik" className={cardClass}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span className="truncate">{t("dash_kpi_today_bookings")}</span>
            <ArrowUpRightIcon
              className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </span>
          <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
            {counts.all}
          </span>
          <span className="tnum truncate text-xs text-muted-foreground">
            {t("dash_kpi_staff_summary", { count: teamSchedule.staff.length })}
            {occupancyPercent !== null ? ` · ${isTr ? `%${occupancyPercent}` : `${occupancyPercent}%`}` : ""}
          </span>
        </Link>

        {/* 2. Teyit Tamamlanma */}
        <Link href="/settings/my-account/voice-confirmation" className={cardClass}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span className="truncate">{t("dash_kpi_confirmation_progress")}</span>
            <ArrowUpRightIcon
              className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </span>
          <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
            {confirmedTotal} / {counts.all}
          </span>
          <span className="tnum truncate text-xs text-muted-foreground">
            {counts.all > 0 ? (isTr ? `%${confirmPct}` : `${confirmPct}%`) : "—"}
          </span>
          <span
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-border/60"
            aria-hidden="true">
            <span
              className="block h-full bg-foreground/80 transition-all"
              style={{ width: `${confirmPct}%` }}
            />
          </span>
        </Link>

        {/* 3. Bekleyen Teyitler (tıklayınca filtreler) */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onFilterPending?.();
          }}
          className={cardClass}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="truncate">{t("dash_kpi_pending_confirmations")}</span>
              {pendingTotal > 0 && (
                <span className="size-1.5 shrink-0 rounded-full bg-amber-400/90" aria-hidden="true" />
              )}
            </span>
          </span>
          <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
            {pendingTotal}
          </span>
          <span className="tnum truncate text-xs text-muted-foreground">
            {counts.called > 0
              ? t("dash_kpi_called_no_answer", { count: counts.called })
              : pendingTotal === 0
                ? t("dash_kpi_all_confirmed")
                : t("confirm_status_pending")}
          </span>
        </button>

        {/* 4. Tahmini Günlük Ciro (canViewFinance) veya Tamamlanan */}
        {permissions.canViewFinance ? (
          <Link href="/istatistik" className={cardClass}>
            <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              <span className="truncate">{t("dash_kpi_estimated_daily_revenue")}</span>
              <ArrowUpRightIcon
                className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
                aria-hidden="true"
              />
            </span>
            <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
              <CountUp
                key={`rev-team-${data.period}-${kpis.revenue}`}
                to={kpis.revenue}
                format={(v) => formatLira(v)}
              />
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {t("dash_kpi_from_service_prices")}
            </span>
          </Link>
        ) : (
          <Link href="/istatistik" className={cardClass}>
            <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
              <span className="truncate">{t("dash_kpi_completed")}</span>
              <ArrowUpRightIcon
                className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
                aria-hidden="true"
              />
            </span>
            <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
              {kpis.completedCount}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {t("dash_bookings_count", { count: kpis.bookingCount })}
            </span>
          </Link>
        )}
      </div>
    );
  }

  if (!permissions.canViewFinance) {
    return (
      <div className="grid grid-cols-2 items-stretch gap-3 lg:grid-cols-4" data-testid="home-kpi-strip-staff">
        {/* 1. Kendi Randevularım */}
        <Link href="/istatistik" className={cardClass}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span className="truncate">{t("dash_kpi_my_bookings")}</span>
            <ArrowUpRightIcon
              className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </span>
          <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
            {kpis.bookingCount}
          </span>
          <span className="truncate text-xs text-muted-foreground">{t("dash_kpi_see_stats")}</span>
        </Link>

        {/* 2. Doluluk Oranı */}
        <Link href="/istatistik" className={cardClass}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span className="truncate">{t("dash_kpi_occupancy")}</span>
            <ArrowUpRightIcon
              className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </span>
          <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
            {occupancyPercent !== null ? (isTr ? `%${occupancyPercent}` : `${occupancyPercent}%`) : "—"}
          </span>
          <span className="truncate text-xs text-muted-foreground">{occupancySubText}</span>
          {occupancyPercent !== null && (
            <span
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-border/60"
              aria-hidden="true">
              <span
                className="block h-full bg-foreground/80 transition-all"
                style={{ width: `${Math.min(100, Math.max(0, occupancyPercent))}%` }}
              />
            </span>
          )}
        </Link>

        {/* 3. Tamamlanan */}
        <Link href="/istatistik" className={cardClass}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span className="truncate">{t("dash_kpi_completed")}</span>
            <ArrowUpRightIcon
              className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </span>
          <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
            {kpis.completedCount}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {completionRate !== null
              ? `${t("dash_bookings_count", { count: kpis.bookingCount })} · ${isTr ? `%${completionRate}` : `${completionRate}%`}`
              : t("dash_bookings_count", { count: kpis.bookingCount })}
          </span>
        </Link>

        {/* 4. Katılmadı */}
        <Link href="/istatistik#no-show" className={cardClass}>
          <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="truncate">{t("dash_kpi_no_show")}</span>
              {kpis.noShowCount > 0 && (
                <span className="size-1.5 shrink-0 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
              )}
            </span>
            <ArrowUpRightIcon
              className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </span>
          <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
            {kpis.noShowCount > 0 ? t("dash_kpi_people_count", { count: kpis.noShowCount }) : "0"}
          </span>
          <span className="truncate text-xs text-muted-foreground">{noShowRateText}</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 items-stretch gap-3 lg:grid-cols-4" data-testid="home-kpi-strip">
      {/* 1. Tahmini Ciro -> /istatistik */}
      <Link href="/istatistik" className={cardClass}>
        <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <span className="truncate">{t("dash_kpi_expected_revenue")}</span>
          <ArrowUpRightIcon
            className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </span>
        <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
          <CountUp
            key={`rev-${data.period}-${kpis.revenue}`}
            to={kpis.revenue}
            format={(v) => formatLira(v)}
          />
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {t("dash_bookings_count", { count: kpis.bookingCount })}
          {deltaText ? ` · ${deltaText}` : ""}
        </span>
      </Link>

      {/* 2. Doluluk Oranı -> /istatistik */}
      <Link href="/istatistik" className={cardClass}>
        <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <span className="truncate">{t("dash_kpi_occupancy")}</span>
          <ArrowUpRightIcon
            className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </span>
        <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
          {occupancyPercent !== null ? (isTr ? `%${occupancyPercent}` : `${occupancyPercent}%`) : "—"}
        </span>
        <span className="truncate text-xs text-muted-foreground">{occupancySubText}</span>
        {occupancyPercent !== null && (
          <span
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-border/60"
            aria-hidden="true">
            <span
              className="block h-full bg-foreground/80 transition-all"
              style={{ width: `${Math.min(100, Math.max(0, occupancyPercent))}%` }}
            />
          </span>
        )}
      </Link>

      {/* 3. Tamamlanan -> /istatistik */}
      <Link href="/istatistik" className={cardClass}>
        <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <span className="truncate">{t("dash_kpi_completed")}</span>
          <ArrowUpRightIcon
            className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </span>
        <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
          {kpis.completedCount}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {completionRate !== null
            ? `${t("dash_bookings_count", { count: kpis.bookingCount })} · ${isTr ? `%${completionRate}` : `${completionRate}%`}`
            : t("dash_bookings_count", { count: kpis.bookingCount })}
        </span>
      </Link>

      {/* 4. Bekleyen Teyit / Sesli Teyit -> /settings/my-account/voice-confirmation */}
      <Link href="/settings/my-account/voice-confirmation" className={cardClass}>
        <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="truncate">{t("dash_kpi_pending_confirmations")}</span>
            {kpis.pendingCount > 0 && (
              <span className="size-1.5 shrink-0 rounded-full bg-amber-400/90" aria-hidden="true" />
            )}
          </span>
          <ArrowUpRightIcon
            className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </span>
        <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
          {kpis.pendingCount}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {kpis.noShowCount > 0 ? noShowRateText : t("voice_settings_title")}
        </span>
      </Link>
    </div>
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
    onSuccess: () => {
      triggerHaptic("success");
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
        <motion.div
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
        </motion.div>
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
  const router = useRouter();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();
  const { data: me } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 60_000 });

  const urlPeriod = parsePeriodParam(searchParams?.get("period") ?? initialPeriod ?? null);
  const [period, setPeriod] = useState<DashboardPeriod>(urlPeriod);
  const [teamViewMode, setTeamViewMode] = useState<"schedule" | "list">("schedule");
  const [teamDateKey, setTeamDateKey] = useState<string | null>(null);
  const [confirmFilter, setConfirmFilter] = useState<ConfirmationFilter>("all");
  const [selectedBookingId, setSelectedBookingId] = useState<number | null>(null);
  const [selectedTeamEntry, setSelectedTeamEntry] = useState<TeamBookingWithStaff | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [manualBookingOpen, setManualBookingOpen] = useState(false);
  const [callingBookingId, setCallingBookingId] = useState<number | null>(null);
  const [undoBanner, setUndoBanner] = useState<{
    message: string;
    onUndo: () => void;
  } | null>(null);

  useEffect(() => {
    setPeriod(urlPeriod);
  }, [urlPeriod]);

  useEffect(() => {
    if (searchParams?.get("manual") === "1") {
      setManualBookingOpen(true);
    }
  }, [searchParams]);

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

  const quickConfirmMut = trpc.viewer.bookings.confirm.useMutation({
    onSuccess: (_res, vars) => {
      triggerHaptic("success");
      invalidateHome();
      void utils.viewer.bookings.invalidate();
      showToast(
        vars.confirmed ? t("booking_confirmation_success") : t("dash_toast_booking_rejected"),
        "success"
      );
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
    quickConfirmMut.isPending ||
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

  type TopViewKey = "schedule" | "list" | "week" | "month";

  const activeTopView: TopViewKey = period === "week" ? "week" : period === "month" ? "month" : teamViewMode;

  const teamViewOptions = useMemo(
    () => [
      { value: "schedule" as const, label: t("dash_view_staff_schedule") },
      { value: "list" as const, label: t("dash_view_confirmation_list") },
      { value: "week" as const, label: t("dash_period_week") },
      { value: "month" as const, label: t("dash_period_month") },
    ],
    [t]
  );

  const periodOptions = useMemo(
    () => [
      { value: "today" as const, label: t("dash_period_today") },
      { value: "week" as const, label: t("dash_period_week") },
      { value: "month" as const, label: t("dash_period_month") },
    ],
    [t]
  );

  const handlePeriodChange = (next: DashboardPeriod) => {
    setPeriod(next);
    setSelectedBookingId(null);
    setSelectedTeamEntry(null);
    setSelectedDateKey(null);
    router.replace(next === "today" ? "/bugun" : `/bugun?period=${next}`, { scroll: false });
  };

  const handleTopViewChange = (next: TopViewKey) => {
    if (next === "week" || next === "month") {
      handlePeriodChange(next);
      return;
    }
    setTeamViewMode(next);
    if (period !== "today") {
      handlePeriodChange("today");
    }
  };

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

  const nowMs = new Date(data.now).getTime();
  const upcomingBookings = data.bookings
    .filter((b) => {
      if (b.displayStatus === "cancelled" || b.noShow) return false;
      return new Date(b.end).getTime() >= nowMs;
    })
    .slice(0, 6);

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
    if (!teamSchedule) return null;
    if (selectedTeamEntry) {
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
    }
    for (const s of teamSchedule.staff) {
      if (s.bookings[0]) {
        return {
          booking: s.bookings[0],
          staff: s,
          status: deriveConfirmationStatus(s.bookings[0]),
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

  const handleSelectTeamBooking = (entry: TeamBookingWithStaff) => {
    setSelectedTeamEntry(entry);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobileSheetOpen(true);
    }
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

  return (
    <div className={cn("grid w-full gap-4 transition-opacity duration-150", isAnyFetching && "opacity-90")}>
      {/* A. Header & View / Period Switcher */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="type-title-2">{headerTitle}</h1>
              {isTeamWorkspace && period === "today" && (
                <div className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-card p-0.5">
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t("dash_date_prev")}
                    onClick={() => {
                      triggerHaptic("selection");
                      setTeamDateKey(shiftDateKey(effectiveTeamDateKey, -1));
                    }}>
                    <ChevronLeftIcon className="size-3.5" />
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setTeamDateKey(data.todayDateKey);
                    }}
                    className="tactile rounded-md px-2 py-1 font-medium text-xs text-foreground hover:bg-muted/60">
                    {t("dash_period_today")}
                  </button>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t("dash_date_next")}
                    onClick={() => {
                      triggerHaptic("selection");
                      setTeamDateKey(shiftDateKey(effectiveTeamDateKey, 1));
                    }}>
                    <ChevronRightIcon className="size-3.5" />
                  </Button>
                </div>
              )}
            </div>
            <p className="type-footnote tnum text-muted-foreground">
              {isTeamWorkspace && period === "today"
                ? formatDateKeyLabel(effectiveTeamDateKey, i18n.language)
                : formatPeriodSubtitle(data, i18n.language)}
              {data.hasAnyBooking && (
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
              )}
            </p>
          </div>
          <div className="flex items-center gap-1.5 md:hidden">
            <Button
              variant="outline"
              size="icon-sm"
              render={<Link href="/settings/my-account/voice-confirmation" />}
              aria-label={t("voice_settings_title")}
              title={t("voice_settings_title")}>
              <PhoneCallIcon className="size-4" />
            </Button>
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

        {/* Desktop & Mobile View / Period Selector */}
        <div className="w-full md:w-auto">
          {isTeamWorkspace ? (
            <Segmented
              value={activeTopView}
              options={teamViewOptions}
              onChange={handleTopViewChange}
              label={t("dash_view_label")}
              layoutId="home-team-view"
              className="grid h-10 w-full grid-cols-4 md:inline-flex md:h-9 md:w-auto"
            />
          ) : (
            <Segmented
              value={period}
              options={periodOptions}
              onChange={handlePeriodChange}
              label={t("dash_period_label")}
              layoutId="home-period"
              className="grid h-10 w-full grid-cols-3 md:inline-flex md:h-9 md:w-auto"
            />
          )}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            render={<Link href="/settings/my-account/voice-confirmation" />}
            aria-label={t("voice_settings_title")}
            title={t("voice_settings_title")}>
            <PhoneCallIcon className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => {
              void refetch();
              if (isTeamWorkspace && period === "today") void refetchTeamSchedule();
            }}
            disabled={isAnyFetching}
            aria-label={t("dash_refresh")}
            title={t("dash_refresh")}>
            <RefreshCwIcon className={cn("size-4", isAnyFetching && "animate-spin")} />
          </Button>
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

      {/* 6-second Undo Banner */}
      <AnimatePresence>
        {undoBanner && (
          <motion.div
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
          </motion.div>
        )}
      </AnimatePresence>

      {!data.hasAnyBooking && (!teamSchedule || teamSchedule.summary.totalBookings === 0) ? (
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
          />

          {/* Team Confirmation Filter Strip */}
          {showTeamScheduleMode && confirmationCounts && (
            <ConfirmationFilterStrip
              filter={confirmFilter}
              onFilterChange={setConfirmFilter}
              counts={confirmationCounts}
            />
          )}

          {/* Mobile Urgent Pending Actions (only in personal mode) */}
          {!showTeamScheduleMode && pendingBookings.length > 0 && (
            <div className="lg:hidden">
              <SectionCard
                title={t("dash_urgent_pending_title")}
                action={
                  <Button size="xs" variant="ghost" render={<Link href="/bookings/unconfirmed" />}>
                    {t("dash_view_all")}
                    <ArrowUpRightIcon className="size-3" />
                  </Button>
                }
                bodyClassName="p-2">
                <ul className="divide-y divide-border/60">
                  {pendingBookings.slice(0, 3).map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-2 px-2 py-2">
                      <button
                        type="button"
                        onClick={() => handleSelectBooking(b)}
                        className="min-w-0 flex-1 text-left">
                        <p className="truncate font-medium text-xs">
                          {b.clientName ?? t("dash_unknown_client")}
                        </p>
                        <p className="type-micro tnum truncate text-muted-foreground">
                          {fmtClock(b.startMinute)} · {b.service}
                        </p>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          size="xs"
                          disabled={quickConfirmMut.isPending}
                          onClick={() => quickConfirmMut.mutate({ bookingId: b.id, confirmed: true })}>
                          <CheckIcon className="size-3" />
                          {t("confirm")}
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          aria-label={t("reject")}
                          disabled={quickConfirmMut.isPending}
                          onClick={() => quickConfirmMut.mutate({ bookingId: b.id, confirmed: false })}>
                          <XIcon className="size-3" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            </div>
          )}

          {/* C. Bant 2: Symmetric 8+4 Bento (Timeline / Team Schedule + Detail) */}
          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
            <SectionCard
              title={timelineTitle}
              className="flex h-full min-h-[460px] flex-col lg:col-span-8"
              action={
                <div className="flex items-center gap-2">
                  {period !== "month" && !showTeamScheduleMode && (
                    <span className="font-mono text-muted-foreground text-xs tabular-nums">
                      {fmtClock(data.window.start)} – {fmtClock(data.window.end)}
                    </span>
                  )}
                  <Button size="xs" variant="ghost" render={<Link href="/istatistik" />}>
                    {t("dash_detailed_stats_link")}
                    <ArrowUpRightIcon className="size-3" />
                  </Button>
                </div>
              }
              bodyClassName="flex-1 overflow-hidden p-2 sm:p-3">
              {showTeamScheduleMode && teamSchedule ? (
                <TeamDaySchedule
                  schedule={teamSchedule}
                  mode={teamViewMode}
                  filter={confirmFilter}
                  onClearFilter={() => setConfirmFilter("all")}
                  selectedBookingId={resolvedTeamEntry?.booking.bookingId ?? null}
                  onSelectBooking={handleSelectTeamBooking}
                  handlers={teamConfirmHandlers}
                  nowMinute={data.nowMinute}
                  isToday={effectiveTeamDateKey === data.todayDateKey}
                  windowRange={data.window}
                  onOpenManualBooking={() => setManualBookingOpen(true)}
                />
              ) : (
                <>
                  {period === "today" && (
                    <NoScrollDayTimeline
                      data={data}
                      selectedId={selectedBooking?.id ?? null}
                      onSelectBooking={handleSelectBooking}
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
                </>
              )}

              {/* Day Pulse Strip (kasa kaldırıldı -> Sesli teyit durumu) */}
              <div className="mt-3 grid grid-cols-1 gap-2 border-border/60 border-t pt-3 sm:grid-cols-3">
                <button
                  type="button"
                  disabled={!data.bookings[0]}
                  onClick={() => {
                    const nextB =
                      data.bookings.find(
                        (b) => b.displayStatus === "confirmed" || b.displayStatus === "pending"
                      ) ?? data.bookings[0];
                    if (nextB) handleSelectBooking(nextB);
                  }}
                  className="tactile rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-left transition-colors hover:border-foreground/25 disabled:opacity-60">
                  <p className="type-micro text-muted-foreground">{t("dash_pulse_next_booking")}</p>
                  <p className="tnum mt-0.5 truncate font-medium text-foreground text-xs">
                    {(() => {
                      const nextB =
                        data.bookings.find(
                          (b) => b.displayStatus === "confirmed" || b.displayStatus === "pending"
                        ) ?? data.bookings[0];
                      return nextB
                        ? `${fmtClock(nextB.startMinute)} · ${nextB.clientName ?? t("dash_unknown_client")}`
                        : t("dash_pulse_no_next");
                    })()}
                  </p>
                </button>
                <Link
                  href="/bookings/unconfirmed"
                  className="tactile rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-left transition-colors hover:border-foreground/25">
                  <p className="type-micro text-muted-foreground">{t("dash_pulse_pending")}</p>
                  <p className="tnum mt-0.5 font-medium text-foreground text-xs">
                    {pendingBookings.length > 0
                      ? t("dash_pulse_pending_count", { count: pendingBookings.length })
                      : t("dash_pulse_all_clear")}
                  </p>
                </Link>
                <Link
                  href="/settings/my-account/voice-confirmation"
                  className="tactile rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-left transition-colors hover:border-foreground/25">
                  <p className="type-micro text-muted-foreground">{t("dash_pulse_voice_status")}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-medium text-foreground text-xs">
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        teamSchedule?.voiceSettings.enabled ? "bg-emerald-500/90" : "bg-muted-foreground/40"
                      )}
                      aria-hidden="true"
                    />
                    {teamSchedule?.voiceSettings.enabled
                      ? t("dash_pulse_voice_active")
                      : t("dash_pulse_voice_off")}
                  </p>
                </Link>
              </div>
            </SectionCard>

            <div className="hidden flex-col gap-4 lg:col-span-4 lg:flex">
              {!showTeamScheduleMode && pendingBookings.length > 0 && (
                <SectionCard
                  title={`${t("dash_urgent_pending_title")} (${pendingBookings.length})`}
                  action={
                    <Button size="xs" variant="ghost" render={<Link href="/bookings/unconfirmed" />}>
                      {t("dash_view_all")}
                      <ArrowUpRightIcon className="size-3" />
                    </Button>
                  }
                  bodyClassName="p-2">
                  <ul className="divide-y divide-border/60">
                    {pendingBookings.slice(0, 3).map((b) => (
                      <li key={b.id} className="flex items-center justify-between gap-2 px-2 py-2">
                        <button
                          type="button"
                          onClick={() => handleSelectBooking(b)}
                          className="min-w-0 flex-1 text-left">
                          <p className="truncate font-medium text-xs">
                            {b.clientName ?? t("dash_unknown_client")}
                          </p>
                          <p className="type-micro tnum truncate text-muted-foreground">
                            {fmtClock(b.startMinute)} · {b.service}
                          </p>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="xs"
                            disabled={quickConfirmMut.isPending}
                            onClick={() => quickConfirmMut.mutate({ bookingId: b.id, confirmed: true })}>
                            <CheckIcon className="size-3" />
                            {t("confirm")}
                          </Button>
                          <Button
                            size="xs"
                            variant="outline"
                            aria-label={t("reject")}
                            disabled={quickConfirmMut.isPending}
                            onClick={() => quickConfirmMut.mutate({ bookingId: b.id, confirmed: false })}>
                            <XIcon className="size-3" />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </SectionCard>
              )}

              <aside className="flex flex-1 flex-col justify-between rounded-xl border border-border bg-card p-4 shadow-[inset_0_1px_0_var(--glass-specular)]">
                {showTeamScheduleMode && teamSchedule ? (
                  <TeamBookingDetailPanel
                    entry={resolvedTeamEntry}
                    timeZone={teamSchedule.timeZone}
                    handlers={teamConfirmHandlers}
                  />
                ) : (
                  <HomeAppointmentDetail
                    booking={selectedBooking}
                    dayBookings={selectedDateKey ? dayBookings : undefined}
                    shareUrl={
                      data.workspaceMode === "team" && me?.teamSummary?.slug
                        ? `${WEBAPP_URL}/team/${me.teamSummary.slug}`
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
                    isMutating={isMutating}
                  />
                )}
              </aside>
            </div>
          </div>

          <div className="lg:hidden">
            <FluidSheet
              open={
                mobileSheetOpen &&
                (showTeamScheduleMode ? resolvedTeamEntry !== null : selectedBooking !== null)
              }
              onOpenChange={setMobileSheetOpen}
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
              {showTeamScheduleMode && teamSchedule ? (
                <TeamBookingDetailPanel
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

          {/* D. Bant 3: Upcoming Appointments (Full width — CashLedgerSection removed) */}
          <SectionCard
            title={t("dash_upcoming_title")}
            description={t("dash_upcoming_subtitle", { count: upcomingBookings.length })}
            className="flex h-full flex-col"
            action={
              <Button size="xs" variant="ghost" render={<Link href="/bookings/upcoming" />}>
                {t("dash_view_all")}
                <ArrowUpRightIcon className="size-3" />
              </Button>
            }
            bodyClassName="flex-1 p-2">
            {upcomingBookings.length === 0 ? (
              <div className="flex h-full min-h-[140px] items-center justify-center px-4 text-center text-muted-foreground text-xs">
                {t("dash_upcoming_empty")}
              </div>
            ) : (
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {upcomingBookings.map((b) => {
                  const waDigits = b.clientPhone ? toWhatsAppDigits(b.clientPhone) : null;
                  const isSelected = selectedBooking?.id === b.id;
                  return (
                    <li
                      key={b.id}
                      className={cn(
                        "flex h-[52px] items-center justify-between gap-2.5 rounded-lg px-2.5 transition-colors",
                        isSelected ? "bg-muted/60" : "hover:bg-muted/30"
                      )}>
                      <button
                        type="button"
                        onClick={() => handleSelectBooking(b)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                        <span className="tnum w-11 shrink-0 font-mono text-muted-foreground text-xs">
                          {fmtClock(b.startMinute)}
                        </span>
                        <span
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            b.displayStatus === "pending" ? "bg-[var(--signal-warn)]" : "bg-foreground/80"
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-xs">
                            {b.clientName ?? t("dash_unknown_client")}
                          </p>
                          <p className="type-micro truncate text-muted-foreground">{b.service}</p>
                        </div>
                      </button>
                      {waDigits && (
                        <a
                          href={`https://wa.me/${waDigits}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="WhatsApp"
                          className="tactile inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-muted hover:text-foreground">
                          <MessageCircleIcon className="size-3.5" />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </>
      )}
      <ManualBookingSheet
        open={manualBookingOpen}
        onOpenChange={setManualBookingOpen}
        defaultDateKey={selectedDateKey ?? effectiveTeamDateKey}
      />
    </div>
  );
}

export default HomeView;
