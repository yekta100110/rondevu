"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Badge } from "@coss/ui/components/badge";
import { Button } from "@coss/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { ArrowUpRightIcon, DownloadIcon, MessageCircleIcon, RefreshCwIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { toCsv } from "@rondevu/features/dashboard/lib/viewUtils";
import type { DetailedStatsDto, DetailedStatsRange } from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { motion } from "framer-motion";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SectionCard, Segmented } from "../components/primitives";
import { TodaySkeleton } from "../components/skeletons";

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

function DailyTrendChart({
  data,
  metric,
  onMetricChange,
  onSelectLongerRange,
}: {
  data: DetailedStatsDto;
  metric: "bookings" | "revenue";
  onMetricChange: (next: "bookings" | "revenue") => void;
  onSelectLongerRange: () => void;
}) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const canViewFinance = data.permissions.canViewFinance;
  const effectiveMetric = canViewFinance ? metric : "bookings";
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const dayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short", timeZone: "UTC" }),
    [i18n.language]
  );

  const values = useMemo(
    () => data.dailyTrend.map((d) => (effectiveMetric === "revenue" ? (d.revenue ?? 0) : d.bookings)),
    [data.dailyTrend, effectiveMetric]
  );

  const periodTotal = useMemo(() => values.reduce((acc, v) => acc + v, 0), [values]);
  const dailyAvg = data.dailyTrend.length > 0 ? periodTotal / data.dailyTrend.length : 0;
  const maxVal = Math.max(1, ...values);
  const labelStride =
    data.dailyTrend.length > 24 ? Math.ceil(data.dailyTrend.length / 8) : data.dailyTrend.length > 10 ? 2 : 1;

  const hoveredPoint = hoveredIdx !== null ? data.dailyTrend[hoveredIdx] : null;
  const hoveredPct =
    hoveredIdx !== null && data.dailyTrend.length > 1
      ? (hoveredIdx / (data.dailyTrend.length - 1)) * 100
      : 50;

  const yTicks = [maxVal, Math.round(maxVal * 0.66), Math.round(maxVal * 0.33), 0];

  const hasAnyActivity = periodTotal > 0;

  return (
    <SectionCard
      title={t("dash_stats_trend_title")}
      description={
        hasAnyActivity
          ? effectiveMetric === "revenue"
            ? `${formatLira(periodTotal)} · ${t("panel_daily_avg")}: ${formatLira(Math.round(dailyAvg))}`
            : `${periodTotal} · ${t("panel_daily_avg")}: ${dailyAvg.toFixed(1)}`
          : undefined
      }
      action={
        canViewFinance ? (
          <FluidSegmentedControl
            id="stats-trend-metric"
            size="sm"
            value={effectiveMetric}
            onChange={(next) => onMetricChange(next)}
            options={[
              { value: "revenue", label: t("dash_kpi_revenue") },
              { value: "bookings", label: t("dash_stats_metric_bookings") },
            ]}
          />
        ) : undefined
      }>
      {data.dailyTrend.length === 0 || !hasAnyActivity ? (
        <PanelEmptyState
          variant="first-use"
          sketch="stats"
          compact
          title={t("panel_empty_stats_title")}
          description={t("panel_empty_stats_desc")}
          primaryAction={
            <Button size="sm" variant="outline" onClick={onSelectLongerRange}>
              {t("panel_empty_stats_cta_90d")}
            </Button>
          }
          className="border-0 bg-transparent shadow-none"
        />
      ) : (
        <div className="relative grid gap-2 pt-2">
          {/* Floating .material-thin hover tooltip */}
          {hoveredPoint && (
            <div
              className="material-thin pointer-events-none absolute -top-1 z-20 min-w-[170px] rounded-xl border border-border/80 px-3 py-2 shadow-[var(--elev-md)]"
              style={{
                left: `clamp(0px, calc(${hoveredPct}% - 85px), calc(100% - 180px))`,
              }}>
              <p className="type-micro font-semibold text-foreground">
                {dayFmt.format(new Date(`${hoveredPoint.dateKey}T12:00:00Z`))}
              </p>
              <div className="type-caption tnum mt-1 grid grid-cols-2 gap-x-3 gap-y-0.5 text-muted-foreground">
                <span>{t("dash_stats_metric_bookings")}</span>
                <span className="text-right font-medium text-foreground">{hoveredPoint.bookings}</span>
                <span>{t("dash_kpi_completed")}</span>
                <span className="text-right font-medium text-foreground">{hoveredPoint.completed}</span>
                {hoveredPoint.noShow > 0 && (
                  <>
                    <span>{t("dash_status_no_show")}</span>
                    <span className="text-right font-medium text-destructive">{hoveredPoint.noShow}</span>
                  </>
                )}
                {canViewFinance && (
                  <>
                    <span>{t("dash_kpi_revenue")}</span>
                    <span className="text-right font-semibold text-foreground">
                      {formatLira(hoveredPoint.revenue ?? 0)}
                    </span>
                  </>
                )}
              </div>
            </div>
          )}

          <div className="flex items-stretch gap-3">
            {/* Y-axis ticks */}
            <div className="hidden w-12 shrink-0 flex-col justify-between pb-5 text-right sm:flex">
              {yTicks.map((tick, i) => (
                <span key={i} className="type-micro tnum text-muted-foreground/70">
                  {effectiveMetric === "revenue"
                    ? tick >= 1000
                      ? `₺${Math.round(tick / 1000)}b`
                      : `₺${tick}`
                    : tick}
                </span>
              ))}
            </div>

            {/* Bars + horizontal guide lines */}
            <div
              className="relative flex h-52 min-w-0 flex-1 items-end gap-1 pb-5 sm:gap-1.5"
              role="img"
              aria-label={t("dash_stats_trend_title")}
              onMouseLeave={() => setHoveredIdx(null)}>
              {/* 4 subtle horizontal guide lines */}
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
                {[0, 1, 2, 3].map((line) => (
                  <div key={line} className="h-px w-full bg-border/40" />
                ))}
              </div>

              {data.dailyTrend.map((point, idx) => {
                const val = effectiveMetric === "revenue" ? (point.revenue ?? 0) : point.bookings;
                const totalPct = val > 0 ? Math.max(5, Math.round((val / maxVal) * 100)) : 0;
                const noShowRatio =
                  effectiveMetric === "bookings" && point.bookings > 0 ? point.noShow / point.bookings : 0;
                const dateLabel = dayFmt.format(new Date(`${point.dateKey}T12:00:00Z`));
                const isHovered = hoveredIdx === idx;

                return (
                  <div
                    key={point.dateKey}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onFocus={() => setHoveredIdx(idx)}
                    className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                    {isHovered && (
                      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-foreground/25" />
                    )}
                    <div className="relative flex h-full w-full items-end">
                      {val > 0 ? (
                        <motion.div
                          initial={reducedMotion ? false : { scaleY: 0 }}
                          animate={{ scaleY: 1 }}
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                          style={{ height: `${totalPct}%`, transformOrigin: "bottom" }}
                          className={cn(
                            "flex w-full flex-col overflow-hidden rounded-t-[5px] transition-opacity",
                            isHovered ? "opacity-100" : "opacity-85 hover:opacity-100"
                          )}>
                          {noShowRatio > 0 && (
                            <span
                              className="w-full bg-destructive/75"
                              style={{ height: `${Math.max(12, Math.round(noShowRatio * 100))}%` }}
                            />
                          )}
                          <span className="w-full flex-1 bg-foreground/85" />
                        </motion.div>
                      ) : (
                        <div className="h-[2px] w-full rounded-full bg-border/60" />
                      )}
                    </div>
                    {idx % labelStride === 0 && (
                      <span className="type-micro tnum pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-muted-foreground">
                        {dateLabel}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}

export function StatsView() {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");

  const [range, setRange] = useState<DetailedStatsRange>("30d");
  const [fromDateKey, setFromDateKey] = useState("");
  const [toDateKey, setToDateKey] = useState("");
  const [chartMetric, setChartMetric] = useState<"bookings" | "revenue">("revenue");
  const [showAllNoShow, setShowAllNoShow] = useState(false);

  const queryInput = useMemo(
    () => ({
      range,
      ...(range === "custom" && fromDateKey ? { fromDateKey } : {}),
      ...(range === "custom" && toDateKey ? { toDateKey } : {}),
    }),
    [range, fromDateKey, toDateKey]
  );

  const { data, isPending, isError, isFetching, refetch } =
    trpc.viewer.dashboardHome.getDetailedStats.useQuery(queryInput, { placeholderData: (prev) => prev });

  const rangeOptions = useMemo(
    () => [
      { value: "7d" as const, label: t("dash_stats_range_7d") },
      { value: "30d" as const, label: t("dash_stats_range_30d") },
      { value: "90d" as const, label: t("dash_stats_range_90d") },
      { value: "1y" as const, label: t("dash_stats_range_1y") },
      { value: "custom" as const, label: t("dash_stats_range_custom") },
    ],
    [t]
  );

  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }),
    [i18n.language]
  );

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

  const canViewFinance = data.permissions.canViewFinance;
  const completionRate =
    data.kpis.totalBookings > 0
      ? Math.round((data.kpis.completedBookings / data.kpis.totalBookings) * 100)
      : null;

  const formatPercent = (val: number | null) => {
    if (val === null) return "—";
    return isTr ? `%${val.toFixed(1).replace(".", ",")}` : `${val.toFixed(1)}%`;
  };

  const handleExportCsv = () => {
    const header = canViewFinance
      ? [
          t("dash_cash_col_date"),
          t("dash_stats_metric_bookings"),
          t("dash_kpi_completed"),
          t("dash_status_no_show"),
          t("dash_kpi_revenue"),
        ]
      : [
          t("dash_cash_col_date"),
          t("dash_stats_metric_bookings"),
          t("dash_kpi_completed"),
          t("dash_status_no_show"),
        ];

    const rows = data.dailyTrend.map((d) =>
      canViewFinance
        ? [d.dateKey, d.bookings, d.completed, d.noShow, d.revenue ?? 0]
        : [d.dateKey, d.bookings, d.completed, d.noShow]
    );
    const csv = `\uFEFF${toCsv([header, ...rows])}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rondevu-istatistik-${data.fromDateKey}-${data.toDateKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    triggerHaptic("success");
  };

  const totalServiceRevenue = Math.max(
    1,
    data.services.reduce((acc, s) => acc + (s.revenue ?? 0), 0)
  );
  const totalServiceBookings = Math.max(
    1,
    data.services.reduce((acc, s) => acc + s.bookings, 0)
  );

  const visibleNoShowClients = showAllNoShow ? data.topNoShowClients : data.topNoShowClients.slice(0, 6);

  const kpiCardClass =
    "flex min-w-0 flex-col gap-1.5 rounded-xl border border-border bg-card p-4 shadow-[inset_0_1px_0_var(--glass-specular)]";
  const kpiLinkCardClass =
    "tactile group flex min-w-0 flex-col gap-1.5 rounded-xl border border-border bg-card p-4 text-left shadow-[inset_0_1px_0_var(--glass-specular)] transition-colors hover:border-foreground/25";

  return (
    <div
      data-testid="detailed-stats-view"
      className={cn("grid w-full min-w-0 gap-4 transition-opacity duration-150", isFetching && "opacity-90")}>
      {/* Header */}
      <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="type-title-2">{t("dash_stats_title")}</h1>
            {!canViewFinance && (
              <Badge variant="outline" size="sm" className="font-normal">
                {t("dash_stats_personal_scope_badge")}
              </Badge>
            )}
          </div>
          <p className="type-footnote tnum text-muted-foreground">
            {dateFmt.format(new Date(`${data.fromDateKey}T12:00:00Z`))} –{" "}
            {dateFmt.format(new Date(`${data.toDateKey}T12:00:00Z`))}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={range}
            options={rangeOptions}
            onChange={(next) => {
              triggerHaptic("selection");
              setRange(next);
            }}
            label={t("dash_stats_range_label")}
            layoutId="stats-range"
          />
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={handleExportCsv}
            aria-label={t("dash_csv")}
            title={t("dash_csv")}>
            <DownloadIcon className="size-4" />
          </Button>
          {canViewFinance && (
            <Button variant="outline" size="sm" render={<Link href="/kasa" />}>
              {t("dash_cash_detailed_link")}
              <ArrowUpRightIcon className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {range === "custom" && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3">
          <label className="type-caption flex items-center gap-2 text-muted-foreground">
            <span>{t("dash_stats_from")}</span>
            <input
              type="date"
              value={fromDateKey || data.fromDateKey}
              onChange={(e) => setFromDateKey(e.target.value)}
              className="tnum h-8 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground"
            />
          </label>
          <label className="type-caption flex items-center gap-2 text-muted-foreground">
            <span>{t("dash_stats_to")}</span>
            <input
              type="date"
              value={toDateKey || data.toDateKey}
              onChange={(e) => setToDateKey(e.target.value)}
              className="tnum h-8 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground"
            />
          </label>
        </div>
      )}

      {/* 4-Card Main Performance KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" data-testid="stats-kpi-grid">
        {canViewFinance ? (
          <>
            <div className={kpiCardClass}>
              <span className="type-caption font-medium text-muted-foreground">
                {t("dash_stats_realized_revenue")}
              </span>
              <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                {formatLira(data.kpis.revenue ?? 0)}
              </span>
              <span className="type-micro text-muted-foreground">{t("panel_stats_revenue_disclaimer")}</span>
            </div>

            <div className={kpiCardClass}>
              <span className="type-caption font-medium text-muted-foreground">
                {t("dash_stats_total_bookings")}
              </span>
              <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                {data.kpis.totalBookings}
              </span>
              <div className="grid gap-1">
                <span className="type-micro tnum text-muted-foreground">
                  {data.kpis.completedBookings} {t("dash_kpi_completed").toLowerCase()} ·{" "}
                  {formatPercent(data.kpis.noShowRate)} {t("dash_status_no_show").toLowerCase()}
                </span>
                <div className="h-1 w-full overflow-hidden rounded-full bg-muted/60">
                  <div
                    className="h-full rounded-full bg-foreground/75 transition-all"
                    style={{ width: `${completionRate ?? 0}%` }}
                  />
                </div>
              </div>
            </div>

            <Link href="/kasa" className={kpiLinkCardClass}>
              <span className="type-caption flex items-center justify-between font-medium text-muted-foreground">
                <span>{t("dash_kpi_net_cash")}</span>
                <ArrowUpRightIcon
                  className="size-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </span>
              <span
                className={cn(
                  "tnum text-2xl font-semibold tracking-[-0.025em]",
                  (data.kpis.netCash ?? 0) < 0 ? "text-destructive" : "text-foreground"
                )}>
                {(data.kpis.netCash ?? 0) < 0
                  ? `-${formatLira(Math.abs(data.kpis.netCash ?? 0))}`
                  : formatLira(data.kpis.netCash ?? 0)}
              </span>
              <span className="type-micro tnum truncate text-muted-foreground">
                {t("dash_kpi_income_short")} {formatLira(data.kpis.totalIncome ?? 0)} ·{" "}
                {t("dash_kpi_expense_short")} {formatLira(data.kpis.totalExpense ?? 0)}
              </span>
            </Link>

            <Link href="/kasa?status=open" className={kpiLinkCardClass}>
              <span className="type-caption flex items-center justify-between font-medium text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  {t("dash_kpi_credit")}
                  {(data.kpis.openCreditTotal ?? 0) > 0 && (
                    <span className="size-1.5 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
                  )}
                </span>
                <ArrowUpRightIcon
                  className="size-3.5 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </span>
              <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                {formatLira(data.kpis.openCreditTotal ?? 0)}
              </span>
              <span className="type-micro tnum text-muted-foreground">
                {t("dash_cash_open_debt")}: {formatLira(data.kpis.openDebtTotal ?? 0)}
              </span>
            </Link>
          </>
        ) : (
          <>
            <div className={kpiCardClass}>
              <span className="type-caption font-medium text-muted-foreground">
                {t("dash_stats_total_bookings")}
              </span>
              <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                {data.kpis.totalBookings}
              </span>
              <span className="type-micro text-muted-foreground">
                {t("dash_kpi_completed")}: {data.kpis.completedBookings}
              </span>
            </div>
            <div className={kpiCardClass}>
              <span className="type-caption font-medium text-muted-foreground">
                {t("dash_kpi_completed")}
              </span>
              <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                {data.kpis.completedBookings}
              </span>
              <span className="type-micro tnum text-muted-foreground">
                {data.kpis.completedBookings} / {data.kpis.totalBookings}
              </span>
            </div>
            <div className={kpiCardClass}>
              <span className="type-caption flex items-center gap-1.5 font-medium text-muted-foreground">
                {t("dash_kpi_no_show")}
                {data.kpis.noShowBookings > 0 && (
                  <span className="size-1.5 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
                )}
              </span>
              <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                {data.kpis.noShowBookings}
              </span>
              <span className="type-micro text-muted-foreground">
                {formatPercent(data.kpis.noShowRate)} {t("dash_kpi_rate_suffix")}
              </span>
            </div>
            <div className={kpiCardClass}>
              <span className="type-caption font-medium text-muted-foreground">
                {t("dash_kpi_completion_rate")}
              </span>
              <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                {completionRate !== null ? (isTr ? `%${completionRate}` : `${completionRate}%`) : "—"}
              </span>
              <div className="h-1 w-full overflow-hidden rounded-full bg-muted/60">
                <div
                  className="h-full rounded-full bg-foreground/75"
                  style={{ width: `${completionRate ?? 0}%` }}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* Interactive Daily Trend Chart */}
      <DailyTrendChart
        data={data}
        metric={chartMetric}
        onMetricChange={setChartMetric}
        onSelectLongerRange={() => setRange("90d")}
      />

      {/* Middle Breakdown: 7/5 Grid (Services + Category Cash Summary) */}
      <div className={cn("grid min-w-0 gap-4", canViewFinance ? "lg:grid-cols-12" : "grid-cols-1")}>
        <div className={cn("min-w-0", canViewFinance && "lg:col-span-7")}>
          <SectionCard title={t("dash_stats_services_title")} className="min-w-0 overflow-hidden">
            {data.services.length === 0 ? (
              <PanelEmptyState
                variant="clear"
                sketch="services"
                compact
                title={t("dash_stats_empty_range")}
                className="border-0 bg-transparent shadow-none"
              />
            ) : (
              <div className="w-full overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("dash_stats_col_service")}</TableHead>
                      <TableHead className="text-right">{t("dash_stats_metric_bookings")}</TableHead>
                      <TableHead className="text-right">{t("dash_status_no_show")}</TableHead>
                      {canViewFinance && (
                        <TableHead className="text-right">{t("dash_kpi_revenue")}</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.services.map((svc) => {
                      const share =
                        canViewFinance && totalServiceRevenue > 1
                          ? Math.round(((svc.revenue ?? 0) / totalServiceRevenue) * 100)
                          : Math.round((svc.bookings / totalServiceBookings) * 100);
                      return (
                        <TableRow key={svc.title}>
                          <TableCell>
                            <div className="grid gap-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="type-callout font-medium text-foreground">{svc.title}</span>
                                <span className="type-micro tnum text-muted-foreground">
                                  {isTr ? `%${share}` : `${share}%`}
                                </span>
                              </div>
                              <span className="h-[3px] w-full overflow-hidden rounded-full bg-muted/60">
                                <span
                                  className="block h-full rounded-full bg-foreground/75"
                                  style={{ width: `${Math.max(4, share)}%` }}
                                />
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="tnum text-right font-mono text-xs">{svc.bookings}</TableCell>
                          <TableCell className="tnum text-right font-mono text-xs">
                            {svc.noShow > 0 ? (
                              <span className="text-destructive">{svc.noShow}</span>
                            ) : (
                              <span className="text-muted-foreground">0</span>
                            )}
                          </TableCell>
                          {canViewFinance && (
                            <TableCell className="tnum text-right font-mono text-xs font-medium text-foreground">
                              {formatLira(svc.revenue ?? 0)}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </SectionCard>
        </div>

        {canViewFinance && (
          <div className="min-w-0 lg:col-span-5">
            <SectionCard
              className="min-w-0 overflow-hidden"
              title={t("dash_stats_categories_title")}
              action={
                <Button size="xs" variant="ghost" render={<Link href="/kasa" />}>
                  {t("dash_cash_detailed_link")}
                  <ArrowUpRightIcon className="size-3" />
                </Button>
              }>
              {data.ledgerByCategory.length === 0 ? (
                <PanelEmptyState
                  variant="clear"
                  sketch="cash"
                  compact
                  title={t("dash_cash_empty")}
                  className="border-0 bg-transparent shadow-none"
                />
              ) : (
                <div className="grid gap-2">
                  {data.ledgerByCategory.map((cat) => (
                    <Link
                      key={cat.category}
                      href={`/kasa?category=${encodeURIComponent(cat.category)}`}
                      className="tactile flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5 transition-colors hover:border-foreground/25 hover:bg-muted/45">
                      <div className="min-w-0">
                        <p className="type-callout truncate font-medium text-foreground">{cat.category}</p>
                        {cat.openCredit > 0 && (
                          <p className="type-micro tnum text-[var(--signal-warn)]">
                            {t("dash_cash_open_credit")}: {formatLira(cat.openCredit)}
                          </p>
                        )}
                      </div>
                      <div className="tnum flex shrink-0 flex-col items-end font-mono text-xs">
                        {cat.income > 0 && (
                          <span className="font-medium text-foreground">+{formatLira(cat.income)}</span>
                        )}
                        {cat.expense > 0 && (
                          <span className="text-destructive">-{formatLira(cat.expense)}</span>
                        )}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </SectionCard>
          </div>
        )}
      </div>

      {/* Bottom Breakdown: 2-Column (Team Staff + Top No-Show Clients) */}
      <div
        className={cn(
          "grid min-w-0 gap-4",
          data.staff && data.staff.length > 0 ? "lg:grid-cols-2" : "grid-cols-1"
        )}>
        {data.staff && data.staff.length > 0 && (
          <SectionCard title={t("dash_stats_staff_title")} className="min-w-0 overflow-hidden">
            <div className="w-full overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("team_step_staff")}</TableHead>
                    <TableHead className="text-right">{t("dash_stats_metric_bookings")}</TableHead>
                    <TableHead className="text-right">{t("dash_kpi_completed")}</TableHead>
                    <TableHead className="text-right">{t("dash_status_no_show")}</TableHead>
                    {canViewFinance && <TableHead className="text-right">{t("dash_kpi_revenue")}</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.staff.map((member) => {
                    const memberRate =
                      member.bookings > 0 ? Math.round((member.completed / member.bookings) * 100) : 0;
                    return (
                      <TableRow key={member.userId}>
                        <TableCell>
                          <div className="grid gap-1">
                            <span className="type-callout font-medium text-foreground">{member.name}</span>
                            <div className="h-1 w-20 overflow-hidden rounded-full bg-muted/60">
                              <div
                                className="h-full rounded-full bg-foreground/75"
                                style={{ width: `${memberRate}%` }}
                              />
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="tnum text-right font-mono text-xs">{member.bookings}</TableCell>
                        <TableCell className="tnum text-right font-mono text-xs">
                          {member.completed}
                        </TableCell>
                        <TableCell className="tnum text-right font-mono text-xs">
                          {member.noShow > 0 ? (
                            <span className="text-destructive">{member.noShow}</span>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </TableCell>
                        {canViewFinance && (
                          <TableCell className="tnum text-right font-mono text-xs font-medium text-foreground">
                            {formatLira(member.revenue ?? 0)}
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </SectionCard>
        )}

        <div id="no-show" className="min-w-0">
          <SectionCard
            className="min-w-0 overflow-hidden"
            title={t("dash_stats_top_no_show_title")}
            action={
              data.topNoShowClients.length > 6 ? (
                <Button size="xs" variant="ghost" onClick={() => setShowAllNoShow((prev) => !prev)}>
                  {showAllNoShow ? t("show_less") : t("show_all")}
                </Button>
              ) : undefined
            }>
            {data.topNoShowClients.length === 0 ? (
              <PanelEmptyState
                variant="clear"
                sketch="stats"
                compact
                title={t("panel_empty_noshow_title")}
                description={t("panel_empty_noshow_desc")}
                className="border-0 bg-transparent shadow-none"
              />
            ) : (
              <div className="grid min-w-0 gap-2">
                {visibleNoShowClients.map((client) => (
                  <div
                    key={client.clientKey}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="type-callout truncate font-medium text-foreground">
                        {client.clientName ?? t("dash_unknown_client")}
                      </p>
                      <p className="tnum truncate font-mono text-[11px] text-muted-foreground">
                        {client.clientPhone ?? client.clientEmail ?? "—"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {client.clientPhone && (
                        <a
                          href={`https://wa.me/${toWhatsAppDigits(client.clientPhone)}`}
                          target="_blank"
                          rel="noreferrer"
                          aria-label="WhatsApp"
                          title="WhatsApp"
                          className="tactile flex size-7 items-center justify-center rounded-lg border border-border/70 bg-background/70 text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground">
                          <MessageCircleIcon className="size-3.5" aria-hidden="true" />
                        </a>
                      )}
                      <div className="flex flex-col items-end gap-0.5">
                        <span className="type-micro tnum inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2 py-0.5 font-medium text-destructive">
                          <span className="size-1.5 rounded-full bg-destructive" aria-hidden="true" />
                          {t("dash_no_show_history_badge", { count: client.noShowCount })}
                        </span>
                        <span className="type-micro tnum text-muted-foreground">
                          {dateFmt.format(new Date(client.lastNoShowAt))}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

export default StatsView;
