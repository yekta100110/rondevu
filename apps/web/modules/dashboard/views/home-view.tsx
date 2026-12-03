"use client";

import { RescheduleDialog } from "@components/dialog/RescheduleDialog";
import { Button } from "@coss/ui/components/button";
import { Card } from "@coss/ui/components/card";
import { CopyIcon, PlusIcon, RefreshCwIcon } from "@coss/ui/icons";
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
import { CompactMonthMatrix, NoScrollDayTimeline, NoScrollWeekTimeline } from "../components/no-scroll-timeline";
import { CountUp, fmtClock, SectionCard, Segmented, StatusBadge, useFormatDuration } from "../components/primitives";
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

function EmptyState({ username }: { username: string | null }) {
  const { t } = useLocale();
  const url = publicPageUrl(username);
  const display = url.replace(/^https?:\/\//, "");
  return (
    <Card className="items-center gap-5 px-4 py-12 text-center sm:px-6">
      <div className="grid max-w-md gap-2">
        <h2 className="type-title-2">{t("dash_empty_title")}</h2>
        <p className="text-muted-foreground text-sm">{t("dash_empty_description")}</p>
      </div>
      <div className="flex w-full max-w-md min-w-0 items-center gap-2 rounded-lg border bg-background p-1 pl-3">
        <span className="min-w-0 flex-1 truncate text-left font-mono text-xs sm:text-sm">{display}</span>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(url);
              triggerHaptic("success");
              showToast(t("link_copied"), "success");
            } catch {
              showToast(t("something_went_wrong"), "error");
            }
          }}>
          <CopyIcon />
          {t("dash_copy_link")}
        </Button>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="outline" size="sm" render={<a href={url} target="_blank" rel="noreferrer" />}>
          {t("dash_open_page")}
        </Button>
        <Button variant="ghost" size="sm" render={<Link href="/event-types" />}>
          {t("dash_edit_services")}
        </Button>
      </div>
    </Card>
  );
}

function HomeKpiStrip({
  data,
  onFocusCredit,
}: {
  data: DashboardHomeDto;
  onFocusCredit: () => void;
}) {
  const { t, i18n } = useLocale();
  const { kpis } = data;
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

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="home-kpi-strip">
      {/* 1. Ciro */}
      <div className="flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 dark:border-white/[0.07] dark:bg-[#161618]">
        <span className="text-xs font-medium text-muted-foreground">{t("dash_kpi_revenue")}</span>
        <span className="tnum font-medium text-xl tracking-[-0.02em] text-foreground sm:text-2xl dark:text-[#F4F4F2]">
          <CountUp key={`rev-${data.period}-${kpis.revenue}`} to={kpis.revenue} format={(v) => formatLira(v)} />
        </span>
        <span className="text-xs text-muted-foreground">
          {t("dash_bookings_count", { count: kpis.bookingCount })}
          {deltaText ? ` · ${deltaText}` : ""}
        </span>
      </div>

      {/* 2. Gelmeyen */}
      <div className="flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 dark:border-white/[0.07] dark:bg-[#161618]">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {t("dash_kpi_no_show")}
          {kpis.noShowCount > 0 && <span className="size-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />}
        </span>
        <span className="tnum font-medium text-xl tracking-[-0.02em] text-foreground sm:text-2xl dark:text-[#F4F4F2]">
          {kpis.noShowCount > 0 ? t("dash_kpi_people_count", { count: kpis.noShowCount }) : "0"}
        </span>
        <span className="text-xs text-muted-foreground">{noShowRateText}</span>
      </div>

      {/* 3. Net Gelir / Gider */}
      <div className="flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 dark:border-white/[0.07] dark:bg-[#161618]">
        <span className="text-xs font-medium text-muted-foreground">{t("dash_kpi_net_cash")}</span>
        <span
          className={cn(
            "tnum font-medium text-xl tracking-[-0.02em] sm:text-2xl",
            kpis.netCash < 0 ? "text-[#F87171]" : "text-foreground dark:text-[#F4F4F2]"
          )}>
          {kpis.netCash < 0 ? `-${formatLira(Math.abs(kpis.netCash))}` : formatLira(kpis.netCash)}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {t("dash_kpi_income_short")} {formatLira(kpis.totalIncome)} · {t("dash_kpi_expense_short")}{" "}
          {formatLira(kpis.totalExpense)}
        </span>
      </div>

      {/* 4. Veresiye / Alacak (clickable -> focuses credit filter) */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic("selection");
          onFocusCredit();
        }}
        className="tactile flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 text-left transition-colors hover:border-foreground/25 dark:border-white/[0.07] dark:bg-[#161618] dark:hover:border-white/[0.15]">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          {t("dash_kpi_credit")}
          {kpis.openCreditCount > 0 && <span className="size-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />}
        </span>
        <span className="tnum font-medium text-xl tracking-[-0.02em] text-foreground sm:text-2xl dark:text-[#F4F4F2]">
          {formatLira(kpis.openCreditTotal)}
        </span>
        <span className="text-xs text-muted-foreground">
          {kpis.openCreditCount > 0
            ? t("dash_kpi_open_credit_count", { count: kpis.openCreditCount })
            : t("dash_kpi_open_credit_zero")}
        </span>
      </button>
    </div>
  );
}

function HomeAppointmentDetail({
  booking,
  dayBookings,
  onSelectBooking,
  onMarkNoShow,
  onMarkCredit,
  onRemoveCredit,
  onSettleCredit,
  isMutating,
}: {
  booking: HomeBookingDto | null;
  dayBookings?: HomeBookingDto[];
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

  if (!booking) {
    return (
      <div className="grid h-full place-content-center gap-1 py-8 text-center">
        <p className="font-medium text-sm">{t("dash_detail_empty_title")}</p>
        <p className="text-muted-foreground text-xs">{t("dash_detail_empty_description")}</p>
      </div>
    );
  }

  const isActive = booking.displayStatus === "confirmed" || booking.displayStatus === "pending";
  const contact = booking.clientPhone ?? booking.clientEmail;
  const hasPrice = booking.price !== null && booking.price > 0;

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
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={booking.displayStatus} />
            {booking.creditStatus === "open" && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2 py-0.5 font-mono text-[11px] text-[#F59E0B]">
                {t("dash_credit_badge")} · {formatLira(booking.creditAmount ?? booking.price ?? 0)}
              </span>
            )}
          </div>

          <div className="min-w-0">
            <p className="truncate font-medium text-base tracking-tight">
              {booking.clientName ?? t("dash_unknown_client")}
            </p>
            <p className="text-muted-foreground text-xs">
              {booking.service} · {t("dash_visit_n", { count: booking.visits })}
            </p>
          </div>

          <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 border-t border-border/60 pt-3 text-xs">
            <dt className="text-muted-foreground">{t("dash_time")}</dt>
            <dd className="font-mono tabular-nums">
              {fmtClock(booking.startMinute)} – {fmtClock(booking.startMinute + booking.durationMinutes)}
            </dd>
            <dt className="text-muted-foreground">{t("dash_duration")}</dt>
            <dd>{formatDuration(booking.durationMinutes)}</dd>
            {booking.price !== null && (
              <>
                <dt className="text-muted-foreground">{t("dash_price")}</dt>
                <dd className="font-mono tabular-nums">
                  {booking.price === 0 ? t("dash_free") : formatLira(booking.price)}
                </dd>
              </>
            )}
            {contact && (
              <>
                <dt className="text-muted-foreground">{t("dash_contact")}</dt>
                <dd className="truncate font-mono text-[11px]">{contact}</dd>
              </>
            )}
          </dl>

          {booking.note && (
            <p className="whitespace-pre-wrap rounded-lg border border-border/60 bg-muted/40 px-3 py-2 text-xs">
              {booking.note}
            </p>
          )}

          {/* One-click operational actions */}
          <div className="flex flex-wrap gap-1.5 border-t border-border/60 pt-3">
            {booking.displayStatus === "pending" && (
              <Button
                size="xs"
                disabled={confirm.isPending}
                onClick={() => confirm.mutate({ bookingId: booking.id, confirmed: true })}>
                {t("confirm")}
              </Button>
            )}

            {booking.displayStatus !== "cancelled" && (
              <Button
                size="xs"
                variant={booking.noShow ? "default" : "outline"}
                disabled={isMutating}
                onClick={() => onMarkNoShow(booking.id, !booking.noShow)}>
                {booking.noShow ? t("dash_action_undo_no_show") : t("dash_action_no_show")}
              </Button>
            )}

            {booking.displayStatus !== "cancelled" && !booking.noShow && (
              <>
                {booking.creditStatus === "open" && booking.creditEntryId ? (
                  <>
                    <Button
                      size="xs"
                      variant="default"
                      disabled={isMutating}
                      onClick={() => onSettleCredit(booking.creditEntryId!)}>
                      {t("dash_action_collect")}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={isMutating}
                      onClick={() => onRemoveCredit(booking.id)}>
                      {t("dash_action_undo")}
                    </Button>
                  </>
                ) : hasPrice ? (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={isMutating}
                    onClick={() => onMarkCredit(booking.id, booking.price ?? undefined)}>
                    {t("dash_action_credit")}
                  </Button>
                ) : (
                  <OriginPopover
                    align="start"
                    sideOffset={6}
                    className="w-56 p-3"
                    trigger={
                      <Button size="xs" variant="outline" disabled={isMutating}>
                        {t("dash_action_credit")}
                      </Button>
                    }>
                    {(close) => (
                      <form
                        className="grid gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const parsed = Number(creditInput.replace(",", "."));
                          if (!Number.isFinite(parsed) || parsed <= 0) return;
                          onMarkCredit(booking.id, parsed);
                          setCreditInput("");
                          close();
                        }}>
                        <label className="font-medium text-xs">{t("dash_credit_amount_prompt")}</label>
                        <input
                          type="number"
                          min="1"
                          step="any"
                          autoFocus
                          placeholder="450"
                          value={creditInput}
                          onChange={(e) => setCreditInput(e.target.value)}
                          className="h-8 w-full rounded-lg border border-border bg-background px-2.5 font-mono text-xs outline-none focus:ring-2 focus:ring-ring"
                        />
                        <Button type="submit" size="xs" disabled={!creditInput || Number(creditInput) <= 0}>
                          {t("dash_credit_save")}
                        </Button>
                      </form>
                    )}
                  </OriginPopover>
                )}
              </>
            )}

            {isActive && (
              <Button size="xs" variant="outline" onClick={() => setRescheduleOpen(true)}>
                {t("reschedule")}
              </Button>
            )}
            {isActive && (
              <Button
                size="xs"
                variant="ghost"
                className="text-muted-foreground"
                render={<Link href={`/booking/${booking.uid}?cancel=true`} />}>
                {t("cancel")}
              </Button>
            )}
          </div>

          <Button
            size="xs"
            variant="link"
            className="justify-self-start px-0 text-muted-foreground"
            render={<Link href={`/booking/${booking.uid}`} />}>
            {t("dash_open_booking")}
          </Button>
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

  const urlPeriod = parsePeriodParam(searchParams?.get("period") ?? initialPeriod ?? null);
  const [period, setPeriod] = useState<DashboardPeriod>(urlPeriod);
  const [selectedBookingId, setSelectedBookingId] = useState<number | null>(null);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [cashFilter, setCashFilter] = useState<CashFilter>("all");
  const [undoBanner, setUndoBanner] = useState<{
    message: string;
    onUndo: () => void;
  } | null>(null);

  useEffect(() => {
    setPeriod(urlPeriod);
  }, [urlPeriod]);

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
      showToast(
        entry.status === "settled" ? t("dash_toast_collected") : t("dash_toast_reopened"),
        "success"
      );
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

  const isMutating =
    markNoShowMut.isPending ||
    markCreditMut.isPending ||
    removeCreditMut.isPending ||
    settleLedgerMut.isPending ||
    addLedgerMut.isPending ||
    deleteLedgerMut.isPending;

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
      <Card className="mx-auto my-8 max-w-md items-center gap-3 px-6 py-10 text-center">
        <p className="text-muted-foreground text-sm">{t("something_went_wrong")}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          <RefreshCwIcon />
          {t("try_again")}
        </Button>
      </Card>
    );
  }

  const dayBookings = selectedDateKey
    ? data.bookings.filter((b) => b.dateKey === selectedDateKey)
    : data.bookings.filter((b) => b.dateKey === data.todayDateKey);

  const fallbackBooking =
    dayBookings.find((b) => b.startMinute + b.durationMinutes > data.nowMinute) ??
    dayBookings[0] ??
    data.bookings[0] ??
    null;

  const selectedBooking =
    data.bookings.find((b) => b.id === selectedBookingId) ?? fallbackBooking;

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

  const handleFocusCredit = () => {
    setCashFilter("credit");
    cashSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const timelineTitle =
    period === "today"
      ? t("dash_timeline")
      : period === "week"
        ? t("dash_week_timeline")
        : t("dash_month_matrix");

  return (
    <div
      className={cn(
        "mx-auto grid w-full max-w-6xl gap-4 transition-opacity duration-150",
        isFetching && "opacity-90"
      )}>
      {/* A. Header & Period Switcher */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="type-title-2">{t("dash_nav_home")}</h1>
            <p className="text-muted-foreground text-xs">{formatPeriodSubtitle(data, i18n.language)}</p>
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
            {data.username && (
              <Button
                size="sm"
                className="h-9 rounded-[10px] px-3"
                render={<a href={publicPageUrl(data.username)} target="_blank" rel="noreferrer" />}>
                <PlusIcon />
                {t("dash_new_booking_short")}
              </Button>
            )}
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
          {data.username && (
            <Button
              className="h-9 rounded-[10px] px-3.5"
              render={<a href={publicPageUrl(data.username)} target="_blank" rel="noreferrer" />}>
              <PlusIcon />
              {t("dash_new_booking")}
            </Button>
          )}
        </div>
      </div>

      {/* 5-second Undo Banner */}
      <AnimatePresence>
        {undoBanner && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex items-center justify-between gap-3 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-3.5 py-2 text-xs text-foreground">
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
        <EmptyState username={data.username} />
      ) : (
        <>
          {/* B. 4 KPI Strip */}
          <HomeKpiStrip data={data} onFocusCredit={handleFocusCredit} />

          {/* C. Region 1: No-Scroll Timeline + Selected Appointment Detail */}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <SectionCard
              title={timelineTitle}
              action={
                period !== "month" ? (
                  <span className="font-mono text-muted-foreground text-xs tabular-nums">
                    {fmtClock(data.window.start)} – {fmtClock(data.window.end)}
                  </span>
                ) : undefined
              }
              bodyClassName="overflow-hidden p-2 sm:p-3">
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
            </SectionCard>

            <aside className="hidden rounded-2xl border border-border/70 bg-card p-4 lg:block dark:border-white/[0.07] dark:bg-[#161618]">
              <HomeAppointmentDetail
                booking={selectedBooking}
                dayBookings={selectedDateKey ? dayBookings : undefined}
                onSelectBooking={handleSelectBooking}
                onMarkNoShow={(bookingId, noShow) => markNoShowMut.mutate({ bookingId, noShow })}
                onMarkCredit={(bookingId, amount) => markCreditMut.mutate({ bookingId, amount })}
                onRemoveCredit={(bookingId) => removeCreditMut.mutate({ bookingId })}
                onSettleCredit={(entryId) => settleLedgerMut.mutate({ entryId, settled: true })}
                isMutating={isMutating}
              />
            </aside>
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
                onSelectBooking={handleSelectBooking}
                onMarkNoShow={(bookingId, noShow) => markNoShowMut.mutate({ bookingId, noShow })}
                onMarkCredit={(bookingId, amount) => markCreditMut.mutate({ bookingId, amount })}
                onRemoveCredit={(bookingId) => removeCreditMut.mutate({ bookingId })}
                onSettleCredit={(entryId) => settleLedgerMut.mutate({ entryId, settled: true })}
                isMutating={isMutating}
              />
            </FluidSheet>
          </div>

          {/* D. Region 2: Kasa & Veresiye */}
          <div ref={cashSectionRef}>
            <CashLedgerSection
              data={data}
              filter={cashFilter}
              onFilterChange={setCashFilter}
              onMarkNoShow={(bookingId, noShow) => markNoShowMut.mutate({ bookingId, noShow })}
              onMarkCredit={(bookingId, amount) => markCreditMut.mutate({ bookingId, amount })}
              onSettleLedger={(entryId, settled) => settleLedgerMut.mutate({ entryId, settled })}
              onDeleteLedger={(entryId) => deleteLedgerMut.mutate({ entryId })}
              onAddLedger={(payload: { kind: LedgerEntryKind; amount: number; title: string; note?: string }) =>
                addLedgerMut.mutate(payload)
              }
              isMutating={isMutating}
            />
          </div>
        </>
      )}
    </div>
  );
}

export default HomeView;
