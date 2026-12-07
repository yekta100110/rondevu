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
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type {
  DashboardHomeDto,
  DashboardPeriod,
  HomeBookingDto,
  LedgerEntryKind,
} from "@rondevu/features/dashboard-home/types";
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
import { useEffect, useMemo, useRef, useState } from "react";
import { type CashFilter, CashLedgerSection } from "../components/cash-ledger-section";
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

function HomeKpiStrip({ data }: { data: DashboardHomeDto }) {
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
      {/* 1. Beklenen Ciro -> /istatistik */}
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

      {/* 3. Net Kasa -> /kasa */}
      <Link href="/kasa" className={cardClass}>
        <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <span className="truncate">{t("dash_kpi_net_cash")}</span>
          <ArrowUpRightIcon
            className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </span>
        <span
          className={cn(
            "tnum font-semibold text-2xl tracking-[-0.025em]",
            kpis.netCash < 0 ? "text-[#F87171]" : "text-foreground dark:text-[#F4F4F2]"
          )}>
          {kpis.netCash < 0 ? `-${formatLira(Math.abs(kpis.netCash))}` : formatLira(kpis.netCash)}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {t("dash_kpi_income_short")} {formatLira(kpis.totalIncome)} · {t("dash_kpi_expense_short")}{" "}
          {formatLira(kpis.totalExpense)}
        </span>
      </Link>

      {/* 4. Açık Alacak -> /kasa?kind=credit&status=open */}
      <Link href="/kasa?kind=credit&status=open" className={cardClass}>
        <span className="flex items-center justify-between gap-1 text-xs font-medium text-muted-foreground">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="truncate">{t("dash_kpi_credit")}</span>
            {kpis.openCreditCount > 0 && (
              <span className="size-1.5 shrink-0 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
            )}
          </span>
          <ArrowUpRightIcon
            className="size-3.5 shrink-0 opacity-40 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
        </span>
        <span className="tnum font-semibold text-2xl tracking-[-0.025em] text-foreground dark:text-[#F4F4F2]">
          {formatLira(kpis.openCreditTotal)}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {kpis.openCreditCount > 0
            ? t("dash_kpi_open_credit_count", { count: kpis.openCreditCount })
            : t("dash_kpi_open_credit_zero")}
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
  const cashSectionRef = useRef<HTMLDivElement>(null);
  const { data: me } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 60_000 });

  const urlPeriod = parsePeriodParam(searchParams?.get("period") ?? initialPeriod ?? null);
  const [period, setPeriod] = useState<DashboardPeriod>(urlPeriod);
  const [selectedBookingId, setSelectedBookingId] = useState<number | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [manualBookingOpen, setManualBookingOpen] = useState(false);
  const [cashFilter, setCashFilter] = useState<CashFilter>("all");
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
    const timer = setTimeout(() => setUndoBanner(null), 5000);
    return () => clearTimeout(timer);
  }, [undoBanner]);

  const { data, isPending, isError, isFetching, refetch } = trpc.viewer.dashboardHome.get.useQuery(
    { period },
    { refetchInterval: 60_000, placeholderData: (prev) => prev }
  );

  const invalidateHome = () => {
    void utils.viewer.dashboardHome.invalidate();
    void utils.viewer.dashboard.invalidate();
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

  const addLedgerMut = trpc.viewer.dashboardHome.addLedgerEntry.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      invalidateHome();
      showToast(t("dash_toast_entry_added"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const deleteLedgerMut = trpc.viewer.dashboardHome.deleteLedgerEntry.useMutation({
    onSuccess: () => {
      triggerHaptic("selection");
      invalidateHome();
      showToast(t("dash_toast_entry_deleted"), "success");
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

  const isMutating =
    markNoShowMut.isPending ||
    markCreditMut.isPending ||
    removeCreditMut.isPending ||
    settleLedgerMut.isPending ||
    addLedgerMut.isPending ||
    deleteLedgerMut.isPending ||
    quickConfirmMut.isPending;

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
    setSelectedDateKey(null);
    router.replace(next === "today" ? "/bugun" : `/bugun?period=${next}`, { scroll: false });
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

  const pendingBookings = data.bookings.filter((b) => b.displayStatus === "pending");

  const nowMs = new Date(data.now).getTime();
  const upcomingBookings = data.bookings
    .filter((b) => {
      if (b.displayStatus === "cancelled" || b.noShow) return false;
      return new Date(b.end).getTime() >= nowMs;
    })
    .slice(0, 5);

  const dayBookings = selectedDateKey
    ? data.bookings.filter((b) => b.dateKey === selectedDateKey)
    : data.bookings.filter((b) => b.dateKey === data.todayDateKey);

  const fallbackBooking =
    dayBookings.find((b) => b.startMinute + b.durationMinutes > data.nowMinute) ??
    dayBookings[0] ??
    data.bookings[0] ??
    null;

  const selectedBooking = data.bookings.find((b) => b.id === selectedBookingId) ?? fallbackBooking;

  const handleSelectBooking = (booking: HomeBookingDto) => {
    setSelectedBookingId(booking.id);
    setSelectedDateKey(booking.dateKey);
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

  const timelineTitle =
    period === "today"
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

  return (
    <div className={cn("grid w-full gap-4 transition-opacity duration-150", isFetching && "opacity-90")}>
      {/* A. Header & Period Switcher */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="type-title-2">{headerTitle}</h1>
            <p className="type-footnote tnum text-muted-foreground">
              {formatPeriodSubtitle(data, i18n.language)}
              {data.hasAnyBooking && (
                <>
                  {" · "}
                  {t("dash_bookings_count", { count: data.kpis.bookingCount })}
                  {pendingBookings.length > 0 && (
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
              onClick={() => void refetch()}
              disabled={isFetching}
              aria-label={t("dash_refresh")}>
              <RefreshCwIcon className={cn("size-4", isFetching && "animate-spin")} />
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

        {/* Desktop & Mobile Period Selector */}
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
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => void refetch()}
            disabled={isFetching}
            aria-label={t("dash_refresh")}
            title={t("dash_refresh")}>
            <RefreshCwIcon className={cn("size-4", isFetching && "animate-spin")} />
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

      {/* 5-second Undo Banner */}
      <AnimatePresence>
        {undoBanner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={SPRINGS.reposition}
            className="material-regular flex items-center justify-between gap-3 rounded-xl border border-[var(--signal-warn)]/35 px-4 py-2.5 text-xs text-foreground">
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

      {!data.hasAnyBooking ? (
        <EmptyState
          username={data.username}
          teamSlug={data.workspaceMode === "team" ? (me?.teamSummary?.slug ?? null) : null}
          onOpenManualBooking={() => setManualBookingOpen(true)}
        />
      ) : (
        <>
          {/* B. 4 Equal 3-Slot KPI Strip (RBAC-aware + drill-down links) */}
          <HomeKpiStrip data={data} />

          {/* Mobile Urgent Pending Actions (only if > 0) */}
          {pendingBookings.length > 0 && (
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

          {/* C. Bant 2: Symmetric 8+4 Bento (Timeline + Urgent Actions & Selected Detail) */}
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
                  <Button size="xs" variant="ghost" render={<Link href="/istatistik" />}>
                    {t("dash_detailed_stats_link")}
                    <ArrowUpRightIcon className="size-3" />
                  </Button>
                </div>
              }
              bodyClassName="flex-1 overflow-hidden p-2 sm:p-3">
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

              {/* Day Pulse Strip */}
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
                  <p className="mt-0.5 truncate font-medium text-xs text-foreground tnum">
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
                  <p className="mt-0.5 font-medium text-xs text-foreground tnum">
                    {pendingBookings.length > 0
                      ? t("dash_pulse_pending_count", { count: pendingBookings.length })
                      : t("dash_pulse_all_clear")}
                  </p>
                </Link>
                {data.permissions.canViewFinance ? (
                  <Link
                    href="/kasa"
                    className="tactile rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-left transition-colors hover:border-foreground/25">
                    <p className="type-micro text-muted-foreground">{t("dash_pulse_today_cash")}</p>
                    <p className="mt-0.5 font-mono font-medium text-xs text-foreground tnum">
                      {formatLira(data.kpis.revenue ?? 0)}
                    </p>
                  </Link>
                ) : (
                  <Link
                    href="/event-types"
                    className="tactile rounded-lg border border-border/70 bg-muted/25 px-3 py-2 text-left transition-colors hover:border-foreground/25">
                    <p className="type-micro text-muted-foreground">{t("dash_edit_services")}</p>
                    <p className="mt-0.5 font-medium text-xs text-foreground">{t("dash_view_all")}</p>
                  </Link>
                )}
              </div>
            </SectionCard>

            <div className="hidden flex-col gap-4 lg:col-span-4 lg:flex">
              {pendingBookings.length > 0 && (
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
              </aside>
            </div>
          </div>

          <div className="lg:hidden">
            <FluidSheet
              open={mobileSheetOpen && selectedBooking !== null}
              onOpenChange={setMobileSheetOpen}
              side="bottom"
              modal
              title={selectedBooking?.clientName ?? t("dash_unknown_client")}
              description={selectedBooking?.service}>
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
            </FluidSheet>
          </div>

          {/* D. Bant 3: Symmetric 6+6 Bottom Pair (Upcoming Appointments + Cash & Credit Summary) */}
          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
            <SectionCard
              title={t("dash_upcoming_title")}
              description={t("dash_upcoming_subtitle", { count: upcomingBookings.length })}
              className={cn(
                "flex h-full flex-col",
                data.permissions.canViewFinance ? "lg:col-span-6" : "lg:col-span-12"
              )}
              action={
                <Button size="xs" variant="ghost" render={<Link href="/bookings/upcoming" />}>
                  {t("dash_view_all")}
                  <ArrowUpRightIcon className="size-3" />
                </Button>
              }
              bodyClassName="flex-1 p-2">
              {upcomingBookings.length === 0 ? (
                <div className="flex h-full min-h-[160px] items-center justify-center px-4 text-center text-muted-foreground text-xs">
                  {t("dash_upcoming_empty")}
                </div>
              ) : (
                <ul
                  className={cn(
                    data.permissions.canViewFinance
                      ? "divide-y divide-border/60"
                      : "grid grid-cols-1 gap-2 md:grid-cols-2"
                  )}>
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

            {data.permissions.canViewFinance && (
              <div ref={cashSectionRef} className="flex h-full flex-col lg:col-span-6 [&>*]:flex-1">
                <CashLedgerSection
                  data={data}
                  filter={cashFilter}
                  onFilterChange={setCashFilter}
                  onMarkNoShow={(bookingId, noShow) => markNoShowMut.mutate({ bookingId, noShow })}
                  onMarkCredit={(bookingId, amount) => markCreditMut.mutate({ bookingId, amount })}
                  onSettleLedger={(entryId, settled) => settleLedgerMut.mutate({ entryId, settled })}
                  onDeleteLedger={(entryId) => deleteLedgerMut.mutate({ entryId })}
                  onAddLedger={(payload: {
                    kind: LedgerEntryKind;
                    amount: number;
                    title: string;
                    note?: string;
                  }) => addLedgerMut.mutate(payload)}
                  isMutating={isMutating}
                />
              </div>
            )}
          </div>
        </>
      )}
      <ManualBookingSheet
        open={manualBookingOpen}
        onOpenChange={setManualBookingOpen}
        defaultDateKey={selectedDateKey ?? data.todayDateKey}
      />
    </div>
  );
}

export default HomeView;
