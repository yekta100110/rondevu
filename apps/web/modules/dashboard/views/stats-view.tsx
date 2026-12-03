"use client";

import { Badge } from "@coss/ui/components/badge";
import { Button } from "@coss/ui/components/button";
import { Card } from "@coss/ui/components/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { ArrowUpRightIcon, DownloadIcon, RefreshCwIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { toCsv } from "@rondevu/features/dashboard/lib/viewUtils";
import type { DetailedStatsDto, DetailedStatsRange } from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import Link from "next/link";
import { useMemo, useState } from "react";
import { SectionCard, Segmented } from "../components/primitives";
import { TodaySkeleton } from "../components/skeletons";

function DailyTrendChart({
  data,
  metric,
  onMetricChange,
}: {
  data: DetailedStatsDto;
  metric: "bookings" | "revenue";
  onMetricChange: (next: "bookings" | "revenue") => void;
}) {
  const { t, i18n } = useLocale();
  const canViewFinance = data.permissions.canViewFinance;
  const effectiveMetric = canViewFinance ? metric : "bookings";

  const dayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short", timeZone: "UTC" }),
    [i18n.language]
  );

  const values = data.dailyTrend.map((d) => (effectiveMetric === "revenue" ? (d.revenue ?? 0) : d.bookings));
  const maxVal = Math.max(1, ...values);
  const labelStride =
    data.dailyTrend.length > 20 ? Math.ceil(data.dailyTrend.length / 8) : data.dailyTrend.length > 10 ? 2 : 1;

  return (
    <SectionCard
      title={t("dash_stats_trend_title")}
      action={
        canViewFinance ? (
          <div className="inline-flex h-8 items-center gap-0.5 rounded-lg bg-foreground/[0.06] p-0.5 dark:bg-white/[0.06]">
            {(
              [
                { value: "bookings", label: t("dash_stats_metric_bookings") },
                { value: "revenue", label: t("dash_kpi_revenue") },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  onMetricChange(opt.value);
                }}
                className={cn(
                  "h-full rounded-[6px] px-2.5 text-xs font-medium transition-colors",
                  effectiveMetric === opt.value
                    ? "bg-card text-foreground shadow-xs dark:bg-[#222226] dark:text-[#F4F4F2]"
                    : "text-muted-foreground hover:text-foreground"
                )}>
                {opt.label}
              </button>
            ))}
          </div>
        ) : undefined
      }>
      {data.dailyTrend.length === 0 ? (
        <p className="py-8 text-center text-muted-foreground text-sm">{t("dash_stats_empty_range")}</p>
      ) : (
        <div className="grid gap-2">
          <div
            className="flex h-44 items-end gap-1 pt-2 sm:gap-1.5"
            role="img"
            aria-label={t("dash_stats_trend_title")}>
            {data.dailyTrend.map((point, idx) => {
              const val = effectiveMetric === "revenue" ? (point.revenue ?? 0) : point.bookings;
              const pct = val > 0 ? Math.max(6, Math.round((val / maxVal) * 100)) : 2;
              const dateLabel = dayFmt.format(new Date(`${point.dateKey}T12:00:00Z`));
              const tooltipText =
                effectiveMetric === "revenue"
                  ? `${dateLabel}: ${formatLira(val)} (${point.bookings})`
                  : `${dateLabel}: ${point.bookings} · ${t("dash_status_no_show")}: ${point.noShow}`;
              return (
                <div
                  key={point.dateKey}
                  className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                  <div
                    title={tooltipText}
                    className={cn(
                      "w-full rounded-t-[5px] transition-all duration-150",
                      val > 0
                        ? "bg-foreground/80 group-hover:bg-foreground dark:bg-[#F4F4F2]/80 dark:group-hover:bg-[#F4F4F2]"
                        : "bg-foreground/[0.08] dark:bg-white/[0.08]"
                    )}
                    style={{ height: `${pct}%` }}
                  />
                  {idx % labelStride === 0 && (
                    <span className="mt-1.5 truncate text-center font-mono text-[10px] text-muted-foreground tabular-nums">
                      {dateLabel}
                    </span>
                  )}
                </div>
              );
            })}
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
  const [chartMetric, setChartMetric] = useState<"bookings" | "revenue">("bookings");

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
      <Card className="mx-auto my-8 max-w-md items-center gap-3 px-6 py-10 text-center">
        <p className="text-muted-foreground text-sm">{t("something_went_wrong")}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          <RefreshCwIcon />
          {t("try_again")}
        </Button>
      </Card>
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

  const totalServiceBookings = Math.max(
    1,
    data.services.reduce((acc, s) => acc + s.bookings, 0)
  );

  return (
    <div
      data-testid="detailed-stats-view"
      className={cn(
        "mx-auto grid w-full max-w-6xl gap-4 transition-opacity duration-150",
        isFetching && "opacity-90"
      )}>
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="type-title-2">{t("dash_stats_title")}</h1>
            {!canViewFinance && (
              <Badge variant="outline" size="sm" className="font-normal">
                {t("dash_stats_personal_scope_badge")}
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground text-xs">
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
          <Button variant="outline" size="sm" render={<Link href="/bugun" />}>
            {t("dash_nav_home")}
          </Button>
        </div>
      </div>

      {range === "custom" && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border/70 bg-card p-3 dark:border-white/[0.07] dark:bg-[#161618]">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("dash_stats_from")}</span>
            <input
              type="date"
              value={fromDateKey || data.fromDateKey}
              onChange={(e) => setFromDateKey(e.target.value)}
              className="h-8 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{t("dash_stats_to")}</span>
            <input
              type="date"
              value={toDateKey || data.toDateKey}
              onChange={(e) => setToDateKey(e.target.value)}
              className="h-8 rounded-lg border border-border bg-background px-2 font-mono text-xs text-foreground"
            />
          </label>
        </div>
      )}

      {/* KPI Grid */}
      <div
        className={cn("grid grid-cols-2 gap-3", canViewFinance ? "lg:grid-cols-3" : "lg:grid-cols-4")}
        data-testid="stats-kpi-grid">
        <div className="flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 dark:border-white/[0.07] dark:bg-[#161618]">
          <span className="text-xs font-medium text-muted-foreground">{t("dash_stats_total_bookings")}</span>
          <span className="tnum font-medium text-2xl tracking-[-0.02em] text-foreground dark:text-[#F4F4F2]">
            {data.kpis.totalBookings}
          </span>
          <span className="text-xs text-muted-foreground">
            {t("dash_kpi_completed")}: {data.kpis.completedBookings}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 dark:border-white/[0.07] dark:bg-[#161618]">
          <span className="text-xs font-medium text-muted-foreground">{t("dash_kpi_completion_rate")}</span>
          <span className="tnum font-medium text-2xl tracking-[-0.02em] text-foreground dark:text-[#F4F4F2]">
            {completionRate !== null ? (isTr ? `%${completionRate}` : `${completionRate}%`) : "—"}
          </span>
          <span className="text-xs text-muted-foreground">
            {data.kpis.completedBookings} / {data.kpis.totalBookings}
          </span>
        </div>

        <div className="flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 dark:border-white/[0.07] dark:bg-[#161618]">
          <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            {t("dash_kpi_no_show")}
            {data.kpis.noShowBookings > 0 && (
              <span className="size-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
            )}
          </span>
          <span className="tnum font-medium text-2xl tracking-[-0.02em] text-foreground dark:text-[#F4F4F2]">
            {data.kpis.noShowBookings}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatPercent(data.kpis.noShowRate)} {t("dash_kpi_rate_suffix")}
          </span>
        </div>

        {canViewFinance && (
          <>
            <div className="flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 dark:border-white/[0.07] dark:bg-[#161618]">
              <span className="text-xs font-medium text-muted-foreground">{t("dash_kpi_revenue")}</span>
              <span className="tnum font-medium text-2xl tracking-[-0.02em] text-foreground dark:text-[#F4F4F2]">
                {formatLira(data.kpis.revenue ?? 0)}
              </span>
              <span className="text-xs text-muted-foreground">{t("dash_stats_realized_revenue")}</span>
            </div>

            <Link
              href="/kasa"
              className="tactile group flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 text-left transition-colors hover:border-foreground/25 dark:border-white/[0.07] dark:bg-[#161618] dark:hover:border-white/[0.16]">
              <span className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{t("dash_kpi_net_cash")}</span>
                <ArrowUpRightIcon
                  className="size-3.5 opacity-40 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </span>
              <span
                className={cn(
                  "tnum font-medium text-2xl tracking-[-0.02em]",
                  (data.kpis.netCash ?? 0) < 0 ? "text-[#F87171]" : "text-foreground dark:text-[#F4F4F2]"
                )}>
                {(data.kpis.netCash ?? 0) < 0
                  ? `-${formatLira(Math.abs(data.kpis.netCash ?? 0))}`
                  : formatLira(data.kpis.netCash ?? 0)}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {t("dash_kpi_income_short")} {formatLira(data.kpis.totalIncome ?? 0)} ·{" "}
                {t("dash_kpi_expense_short")} {formatLira(data.kpis.totalExpense ?? 0)}
              </span>
            </Link>

            <Link
              href="/kasa?kind=credit&status=open"
              className="tactile group flex flex-col gap-1.5 rounded-2xl border border-border/70 bg-card p-4 text-left transition-colors hover:border-foreground/25 dark:border-white/[0.07] dark:bg-[#161618] dark:hover:border-white/[0.16]">
              <span className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{t("dash_kpi_credit")}</span>
                <ArrowUpRightIcon
                  className="size-3.5 opacity-40 group-hover:opacity-100"
                  aria-hidden="true"
                />
              </span>
              <span className="tnum font-medium text-2xl tracking-[-0.02em] text-foreground dark:text-[#F4F4F2]">
                {formatLira(data.kpis.openCreditTotal ?? 0)}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("dash_cash_type_debt")}: {formatLira(data.kpis.openDebtTotal ?? 0)}
              </span>
            </Link>
          </>
        )}
      </div>

      {/* Daily Trend */}
      <DailyTrendChart data={data} metric={chartMetric} onMetricChange={setChartMetric} />

      {/* Services + Top No-Show Clients */}
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title={t("dash_stats_services_title")}>
          {data.services.length === 0 ? (
            <p className="py-6 text-center text-muted-foreground text-sm">{t("dash_stats_empty_range")}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("dash_stats_col_service")}</TableHead>
                    <TableHead className="text-right">{t("dash_stats_metric_bookings")}</TableHead>
                    <TableHead className="text-right">{t("dash_status_no_show")}</TableHead>
                    {canViewFinance && <TableHead className="text-right">{t("dash_kpi_revenue")}</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.services.map((svc) => {
                    const share = Math.round((svc.bookings / totalServiceBookings) * 100);
                    return (
                      <TableRow key={svc.title}>
                        <TableCell>
                          <div className="grid gap-1">
                            <span className="font-medium text-sm">{svc.title}</span>
                            <span className="h-1 w-24 overflow-hidden rounded-full bg-foreground/[0.08] dark:bg-white/[0.08]">
                              <span
                                className="block h-full rounded-full bg-foreground/75 dark:bg-[#F4F4F2]/75"
                                style={{ width: `${Math.max(8, share)}%` }}
                              />
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {svc.bookings}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums">
                          {svc.noShow > 0 ? (
                            <span className="text-[#F59E0B]">{svc.noShow}</span>
                          ) : (
                            <span className="text-muted-foreground">0</span>
                          )}
                        </TableCell>
                        {canViewFinance && (
                          <TableCell className="text-right font-mono text-xs tabular-nums">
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

        <div id="no-show">
          <SectionCard title={t("dash_stats_top_no_show_title")}>
            {data.topNoShowClients.length === 0 ? (
              <p className="py-6 text-center text-muted-foreground text-sm">
                {t("dash_stats_no_show_empty")}
              </p>
            ) : (
              <div className="grid gap-2">
                {data.topNoShowClients.map((client) => (
                  <div
                    key={client.clientKey}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-background/60 px-3.5 py-2.5 dark:border-white/[0.06] dark:bg-[#131315]">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-sm text-foreground">
                        {client.clientName ?? t("dash_unknown_client")}
                      </p>
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {client.clientPhone ?? client.clientEmail ?? "—"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2 py-0.5 font-mono text-[11px] text-[#F59E0B]">
                        {t("dash_no_show_history_badge", { count: client.noShowCount })}
                      </span>
                      <span className="font-mono text-[10px] text-muted-foreground tabular-nums">
                        {dateFmt.format(new Date(client.lastNoShowAt))}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Team Staff Performance (only if viewer has team stats permission) */}
      {data.staff && data.staff.length > 0 && (
        <SectionCard title={t("dash_stats_staff_title")}>
          <div className="overflow-x-auto">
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
                {data.staff.map((member) => (
                  <TableRow key={member.userId}>
                    <TableCell className="font-medium text-sm">{member.name}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {member.bookings}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {member.completed}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {member.noShow > 0 ? (
                        <span className="text-[#F59E0B]">{member.noShow}</span>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </TableCell>
                    {canViewFinance && (
                      <TableCell className="text-right font-mono text-xs tabular-nums">
                        {formatLira(member.revenue ?? 0)}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </SectionCard>
      )}

      {/* Ledger by Category (only if viewer has finance permission) */}
      {canViewFinance && data.ledgerByCategory.length > 0 && (
        <SectionCard
          title={t("dash_stats_categories_title")}
          action={
            <Button size="xs" variant="ghost" render={<Link href="/kasa" />}>
              {t("dash_cash_detailed_link")}
              <ArrowUpRightIcon className="size-3" />
            </Button>
          }>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("dash_cash_col_category")}</TableHead>
                  <TableHead className="text-right">{t("dash_cash_type_income")}</TableHead>
                  <TableHead className="text-right">{t("dash_cash_type_expense")}</TableHead>
                  <TableHead className="text-right">{t("dash_cash_open_credit")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.ledgerByCategory.map((cat) => (
                  <TableRow key={cat.category}>
                    <TableCell className="font-medium text-sm">{cat.category}</TableCell>
                    <TableCell className="text-right font-mono text-xs tabular-nums">
                      {cat.income > 0 ? formatLira(cat.income) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-[#F87171] tabular-nums">
                      {cat.expense > 0 ? `-${formatLira(cat.expense)}` : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs text-[#F59E0B] tabular-nums">
                      {cat.openCredit > 0 ? formatLira(cat.openCredit) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </SectionCard>
      )}
    </div>
  );
}

export default StatsView;
