"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Badge } from "@coss/ui/components/badge";
import { Button } from "@coss/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import {
  ArrowUpRightIcon,
  DownloadIcon,
  MessageCircleIcon,
  PhoneCallIcon,
  RefreshCwIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { toCsv } from "@rondevu/features/dashboard/lib/viewUtils";
import type { DetailedStatsDto, DetailedStatsRange } from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  FluidSheet,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { SectionCard, Segmented } from "../components/primitives";
import { StatsSkeleton } from "../components/skeletons";

function toWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 11) return `90${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith("5")) return `90${digits}`;
  return digits;
}

function computePeriodDelta(series: number[]): number | null {
  if (series.length < 4) return null;
  const mid = Math.floor(series.length / 2);
  const firstHalf = series.slice(0, mid).reduce((acc, v) => acc + v, 0);
  const secondHalf = series.slice(mid).reduce((acc, v) => acc + v, 0);
  if (firstHalf === 0 && secondHalf === 0) return null;
  if (firstHalf === 0) return 100;
  return Math.round(((secondHalf - firstHalf) / firstHalf) * 100);
}

function formatDeltaText(delta: number | null, isTr: boolean): string | null {
  if (delta === null) return null;
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  const abs = Math.abs(delta);
  return isTr ? `${sign}%${abs}` : `${sign}${abs}%`;
}

function KpiSparkline({ values, className }: { values: number[]; className?: string }) {
  const width = 48;
  const height = 18;
  const padX = 2;
  const padY = 2.5;

  const points = useMemo(() => {
    if (values.length < 2) return null;
    const max = Math.max(...values);
    const min = Math.min(...values);
    if (max === 0 && min === 0) return null;
    const span = Math.max(1, max - min);
    const stepX = (width - padX * 2) / (values.length - 1);
    return values.map((v, i) => ({
      x: Number((padX + i * stepX).toFixed(2)),
      y: Number((height - padY - ((v - min) / span) * (height - padY * 2)).toFixed(2)),
    }));
  }, [values]);

  if (!points) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        aria-hidden="true"
        className={cn("shrink-0", className)}>
        <line x1="2" y1="14" x2="46" y2="14" className="stroke-border" strokeWidth="1" strokeDasharray="2 2" />
      </svg>
    );
  }

  const d = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const last = points[points.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}>
      <path d={d} className="stroke-foreground/70" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last.x} cy={last.y} r="1.75" className="fill-foreground" />
    </svg>
  );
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
  const isTr = i18n.language.startsWith("tr");
  const { reducedMotion } = useAccessibilityPrefs();
  const canViewFinance = data.permissions.canViewFinance;
  const effectiveMetric = canViewFinance ? metric : "bookings";
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const chartAreaRef = useRef<HTMLDivElement>(null);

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
  const avgLinePct = Math.min(96, Math.max(4, Math.round((dailyAvg / maxVal) * 100)));
  const labelStride =
    data.dailyTrend.length > 24 ? Math.ceil(data.dailyTrend.length / 8) : data.dailyTrend.length > 10 ? 2 : 1;

  const hoveredPoint = hoveredIdx !== null ? data.dailyTrend[hoveredIdx] : null;
  const tooltipX = useMemo(() => {
    if (hoveredIdx === null || !chartAreaRef.current) return 0;
    const width = chartAreaRef.current.clientWidth || 320;
    const count = Math.max(1, data.dailyTrend.length);
    const barCenter = ((hoveredIdx + 0.5) / count) * width;
    const tooltipW = 180;
    return Math.max(0, Math.min(width - tooltipW, barCenter - tooltipW / 2));
  }, [hoveredIdx, data.dailyTrend.length]);

  const yTicks = [maxVal, Math.round(maxVal * 0.66), Math.round(maxVal * 0.33), 0];

  const hasAnyActivity = periodTotal > 0;

  // Calm single-line data insight below the chart
  const insightLine = useMemo(() => {
    if (!hasAnyActivity || data.dailyTrend.length === 0) return null;
    let peakIdx = 0;
    for (let i = 1; i < values.length; i += 1) {
      if (values[i] > values[peakIdx]) peakIdx = i;
    }
    const peakDate = dayFmt.format(new Date(`${data.dailyTrend[peakIdx].dateKey}T12:00:00Z`));
    const peakValLabel =
      effectiveMetric === "revenue" ? formatLira(values[peakIdx]) : `${values[peakIdx]} randevu`;
    const avgValLabel =
      effectiveMetric === "revenue" ? formatLira(Math.round(dailyAvg)) : `${dailyAvg.toFixed(1)} randevu`;
    const delta = computePeriodDelta(values);
    const deltaNote =
      delta !== null && delta !== 0
        ? delta > 0
          ? ` · Dönemin ikinci yarısında %${delta} artış`
          : ` · Dönemin ikinci yarısında %${Math.abs(delta)} düşüş`
        : "";
    return `En yoğun gün ${peakDate} (${peakValLabel}) · Günlük ortalama ${avgValLabel}${deltaNote}.`;
  }, [dailyAvg, data.dailyTrend, dayFmt, effectiveMetric, hasAnyActivity, values]);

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
        <div className="relative grid gap-3 pt-2">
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

            {/* Bars + horizontal guide lines + dashed average reference line + x-tracking glass tooltip */}
            <div
              ref={chartAreaRef}
              className="relative flex h-52 min-w-0 flex-1 items-end gap-1 pb-5 sm:gap-1.5"
              role="img"
              aria-label={t("dash_stats_trend_title")}
              onMouseLeave={() => setHoveredIdx(null)}>
              {/* Floating x-tracking .material-thin glass tooltip */}
              <AnimatePresence>
                {hoveredPoint && (
                  <m.div
                    key="trend-glass-tooltip"
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, x: tooltipX }}
                    animate={reducedMotion ? { opacity: 1, x: tooltipX } : { opacity: 1, y: 0, x: tooltipX }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                    className="material-thin pointer-events-none absolute -top-2 left-0 z-20 w-[180px] rounded-xl border border-border/80 px-3 py-2 shadow-[var(--elev-md)]">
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
                  </m.div>
                )}
              </AnimatePresence>

              {/* 4 subtle horizontal guide lines */}
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-5 flex flex-col justify-between">
                {[0, 1, 2, 3].map((line) => (
                  <div key={line} className="h-px w-full bg-border/40" />
                ))}
              </div>

              {/* Dashed horizontal average reference line */}
              {dailyAvg > 0 && (
                <m.div
                  aria-hidden="true"
                  initial={false}
                  animate={{ bottom: `calc(1.25rem + ${(avgLinePct / 100) * 188}px)` }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-foreground/35">
                  <span className="type-micro tnum absolute right-0 -top-4 rounded bg-card/85 px-1 text-[10px] text-muted-foreground">
                    {isTr ? "Ort." : "Avg."}{" "}
                    {effectiveMetric === "revenue" ? formatLira(Math.round(dailyAvg)) : dailyAvg.toFixed(1)}
                  </span>
                </m.div>
              )}

              {data.dailyTrend.map((point, idx) => {
                const val = effectiveMetric === "revenue" ? (point.revenue ?? 0) : point.bookings;
                const totalPct = val > 0 ? Math.max(5, Math.round((val / maxVal) * 100)) : 0;
                const noShowRatio =
                  effectiveMetric === "bookings" && point.bookings > 0 ? point.noShow / point.bookings : 0;
                const dateLabel = dayFmt.format(new Date(`${point.dateKey}T12:00:00Z`));
                const isHovered = hoveredIdx === idx;

                return (
                  <button
                    key={point.dateKey}
                    type="button"
                    aria-label={`${dateLabel} · ${effectiveMetric === "revenue" ? formatLira(val) : `${val} ${t("dash_stats_metric_bookings")}`}`}
                    aria-pressed={isHovered}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onFocus={() => setHoveredIdx(idx)}
                    onBlur={() => setHoveredIdx(null)}
                    onClick={() => {
                      triggerHaptic("selection");
                      setHoveredIdx(isHovered ? null : idx);
                    }}
                    className="group relative flex h-full min-w-0 flex-1 flex-col justify-end rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    {isHovered && (
                      <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-foreground/25" />
                    )}
                    <div className="relative flex h-full w-full items-end">
                      {val > 0 ? (
                        <m.div
                          initial={reducedMotion ? false : { height: 0 }}
                          animate={{ height: `${totalPct}%` }}
                          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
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
                        </m.div>
                      ) : (
                        <div className="h-[2px] w-full rounded-full bg-border/60" />
                      )}
                    </div>
                    {idx % labelStride === 0 && (
                      <span className="type-micro tnum pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-muted-foreground">
                        {dateLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Calm single-line data insight strip */}
          {insightLine && (
            <p
              data-testid="stats-trend-insight"
              className="type-micro tnum truncate border-t border-border/60 pt-2.5 text-muted-foreground">
              {insightLine}
            </p>
          )}
        </div>
      )}
    </SectionCard>
  );
}

function heatCellTone(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) return "bg-muted/30";
  const ratio = count / maxCount;
  if (ratio <= 0.25) return "bg-foreground/15";
  if (ratio <= 0.5) return "bg-foreground/35";
  if (ratio <= 0.75) return "bg-foreground/60";
  return "bg-foreground/90";
}

function DensityHeatmapCard({ data }: { data: DetailedStatsDto }) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const [hovered, setHovered] = useState<{ dayIndex: number; hour: number; count: number } | null>(null);

  const dayShort = isTr
    ? ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]
    : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const dayFull = isTr
    ? ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
    : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  const { hours, grid, maxCount, peak } = data.heatmap;

  return (
    <SectionCard
      title={t("dash_stats_heatmap_title")}
      description={
        peak
          ? t("dash_stats_heatmap_peak", {
              day: dayShort[peak.dayIndex] ?? "",
              hour: `${String(peak.hour).padStart(2, "0")}:00`,
              count: peak.count,
            })
          : t("dash_stats_heatmap_subtitle")
      }
      className="flex h-full flex-col overflow-hidden"
      bodyClassName="flex flex-1 flex-col justify-between gap-3">
      {maxCount === 0 ? (
        <PanelEmptyState
          variant="clear"
          sketch="stats"
          compact
          title={t("dash_stats_empty_range")}
          className="border-0 bg-transparent shadow-none"
        />
      ) : (
        <>
          <div className="relative overflow-x-auto pb-1">
            <div className="min-w-[440px]">
              {/* Hour header row */}
              <div
                className="mb-1.5 grid items-center gap-1"
                style={{ gridTemplateColumns: `36px repeat(${hours.length}, minmax(0, 1fr))` }}>
                <span />
                {hours.map((h) => (
                  <span key={h} className="type-micro tnum text-center font-mono text-muted-foreground/80">
                    {String(h).padStart(2, "0")}
                  </span>
                ))}
              </div>

              {/* 7 day rows */}
              <div className="grid gap-1">
                {grid.map((row, dayIdx) => (
                  <div
                    key={dayIdx}
                    className="grid h-7 items-center gap-1"
                    style={{ gridTemplateColumns: `36px repeat(${hours.length}, minmax(0, 1fr))` }}>
                    <span className="type-micro font-medium text-muted-foreground">{dayShort[dayIdx]}</span>
                    {row.map((count, colIdx) => {
                      const hour = hours[colIdx];
                      const isActive = hovered?.dayIndex === dayIdx && hovered?.hour === hour;
                      return (
                        <button
                          key={`${dayIdx}-${hour}`}
                          type="button"
                          aria-pressed={isActive}
                          onMouseEnter={() => setHovered({ dayIndex: dayIdx, hour, count })}
                          onMouseLeave={() => setHovered(null)}
                          onFocus={() => setHovered({ dayIndex: dayIdx, hour, count })}
                          onBlur={() => setHovered(null)}
                          onClick={() => {
                            triggerHaptic("selection");
                            setHovered(isActive ? null : { dayIndex: dayIdx, hour, count });
                          }}
                          aria-label={`${dayFull[dayIdx]} ${String(hour).padStart(2, "0")}:00 · ${t("dash_bookings_count", { count })}`}
                          className={cn(
                            "h-full w-full rounded-[5px] outline-none transition-all focus-visible:ring-2 focus-visible:ring-ring",
                            heatCellTone(count, maxCount),
                            isActive && "ring-1 ring-foreground/60"
                          )}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Footer: Active hover readout or Peak + Monochrome 5-step legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
            <span className="type-micro tnum text-muted-foreground">
              {hovered
                ? `${dayFull[hovered.dayIndex]} ${String(hovered.hour).padStart(2, "0")}:00 · ${t("dash_bookings_count", { count: hovered.count })}`
                : peak
                  ? t("dash_stats_heatmap_peak", {
                      day: dayShort[peak.dayIndex] ?? "",
                      hour: `${String(peak.hour).padStart(2, "0")}:00`,
                      count: peak.count,
                    })
                  : "—"}
            </span>
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="type-micro text-muted-foreground">{t("dash_stats_heatmap_low")}</span>
              <span className="size-2.5 rounded-[3px] bg-muted/30" />
              <span className="size-2.5 rounded-[3px] bg-foreground/15" />
              <span className="size-2.5 rounded-[3px] bg-foreground/35" />
              <span className="size-2.5 rounded-[3px] bg-foreground/60" />
              <span className="size-2.5 rounded-[3px] bg-foreground/90" />
              <span className="type-micro text-muted-foreground">{t("dash_stats_heatmap_high")}</span>
            </div>
          </div>
        </>
      )}
    </SectionCard>
  );
}

export function StatsView() {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");

  const [statsTab, setStatsTab] = useState<"overview" | "confirmation" | "services">("overview");
  const [range, setRange] = useState<DetailedStatsRange>("30d");
  const [fromDateKey, setFromDateKey] = useState("");
  const [toDateKey, setToDateKey] = useState("");
  const [chartMetric, setChartMetric] = useState<"bookings" | "revenue">("revenue");
  const [serviceMetric, setServiceMetric] = useState<"revenue" | "bookings">("revenue");
  const [voiceLossTab, setVoiceLossTab] = useState<"voice" | "loss">("voice");
  const [noShowSheetOpen, setNoShowSheetOpen] = useState(false);
  const [servicesSheetOpen, setServicesSheetOpen] = useState(false);
  const [staffSheetOpen, setStaffSheetOpen] = useState(false);

  const queryInput = useMemo(
    () => ({
      range,
      ...(range === "custom" && fromDateKey ? { fromDateKey } : {}),
      ...(range === "custom" && toDateKey ? { toDateKey } : {}),
    }),
    [range, fromDateKey, toDateKey]
  );

  const { data: me } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 60_000 });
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

  if (isPending && !data) return <StatsSkeleton />;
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

  const effectiveServiceMetric = canViewFinance ? serviceMetric : "bookings";
  const sortedServices = [...data.services].sort((a, b) =>
    effectiveServiceMetric === "revenue"
      ? (b.revenue ?? 0) - (a.revenue ?? 0) || b.bookings - a.bookings
      : b.bookings - a.bookings || (b.revenue ?? 0) - (a.revenue ?? 0)
  );
  const topServices = sortedServices.slice(0, 6);
  const topNoShowClients = data.topNoShowClients.slice(0, 3);

  const hasStaff = Boolean(data.staff && data.staff.length > 0);

  const revenueTotal = data.revenueSummary?.total ?? data.kpis.revenue ?? 0;
  const realizedRevenue = data.revenueSummary?.completedRevenue ?? data.kpis.revenue ?? 0;
  const upcomingRevenue = data.revenueSummary?.confirmedRevenue ?? 0;
  const avgBookingValue = data.revenueSummary?.averageBookingValue ?? 0;
  const realizedSharePct =
    revenueTotal > 0 ? Math.min(100, Math.round((realizedRevenue / revenueTotal) * 100)) : 0;

  const vc = data.voiceConfirmation;
  const voiceTotal = vc.total;
  const voiceConfirmedShare = voiceTotal > 0 ? Math.round((vc.confirmed / voiceTotal) * 100) : 0;
  const voiceTrustedShare = voiceTotal > 0 ? Math.round((vc.skippedTrusted / voiceTotal) * 100) : 0;
  const voiceCancelledShare = voiceTotal > 0 ? Math.round((vc.cancelled / voiceTotal) * 100) : 0;
  const voiceUnansweredCount = vc.noAnswer + vc.failed;
  const voiceUnansweredShare =
    voiceTotal > 0 ? Math.max(0, 100 - voiceConfirmedShare - voiceTrustedShare - voiceCancelledShare) : 0;

  const totalOutcomes = data.kpis.completedBookings + data.kpis.cancelledBookings + data.kpis.noShowBookings;
  const completedSharePct =
    totalOutcomes > 0 ? Math.round((data.kpis.completedBookings / totalOutcomes) * 100) : 0;
  const cancelledSharePct =
    totalOutcomes > 0 ? Math.round((data.kpis.cancelledBookings / totalOutcomes) * 100) : 0;
  const noShowSharePct = totalOutcomes > 0 ? Math.max(0, 100 - completedSharePct - cancelledSharePct) : 0;
  const highLossWarn = (data.kpis.lossRate ?? 0) >= 10;

  // Sparkline series & previous-period deltas (plain typography, zero pill badges)
  const revenueSeries = data.dailyTrend.map((d) => d.revenue ?? 0);
  const bookingsSeries = data.dailyTrend.map((d) => d.bookings);
  const completedSeries = data.dailyTrend.map((d) => d.completed);
  const noShowSeries = data.dailyTrend.map((d) => d.noShow);
  const revenueDeltaText = formatDeltaText(computePeriodDelta(revenueSeries), isTr);
  const bookingsDeltaText = formatDeltaText(computePeriodDelta(bookingsSeries), isTr);
  const completedDeltaText = formatDeltaText(computePeriodDelta(completedSeries), isTr);
  const noShowDeltaText = formatDeltaText(computePeriodDelta(noShowSeries), isTr);

  const kpiCardClass =
    "relative flex h-full min-h-[116px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-border bg-card p-4 shadow-[inset_0_1px_0_var(--glass-specular)]";
  const kpiLinkCardClass =
    "tactile group relative flex h-full min-h-[116px] min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-border bg-card p-4 text-left shadow-[inset_0_1px_0_var(--glass-specular)] transition-colors hover:border-foreground/25";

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
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/settings/my-account/voice-confirmation" />}>
            <PhoneCallIcon className="size-3.5" />
            {t("voice_settings_title")}
          </Button>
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

      {/* 3 Focused Analysis Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FluidSegmentedControl<"overview" | "confirmation" | "services">
          id="stats-focus-tabs"
          size="sm"
          value={statsTab}
          onChange={setStatsTab}
          options={[
            { value: "overview", label: t("dash_stats_tab_overview") },
            { value: "confirmation", label: t("dash_stats_tab_confirmation") },
            { value: "services", label: t("dash_stats_tab_services") },
          ]}
        />
      </div>

      {/* Row 1: 4 Equal 3-Slot KPI Cards (Overview tab) */}
      {statsTab === "overview" && (
        <div className="grid grid-cols-2 items-stretch gap-3 lg:grid-cols-4" data-testid="stats-kpi-grid">
          {canViewFinance ? (
            <>
              {/* 1. Gerçekleşen Ciro */}
              <div className={kpiCardClass}>
                <div className="flex items-center justify-between gap-2">
                  <span className="type-caption truncate font-medium text-muted-foreground">
                    {t("stats_kpi_realized_revenue")}
                  </span>
                  {revenueDeltaText && (
                    <span className="type-micro tnum shrink-0 font-medium text-muted-foreground">
                      {revenueDeltaText}
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {formatLira(realizedRevenue)}
                  </span>
                  <KpiSparkline values={revenueSeries} />
                </div>
                {revenueTotal === 0 ? (
                  <Link
                    href="/event-types"
                    className="type-micro truncate text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                    {t("stats_revenue_empty_hint")}
                  </Link>
                ) : (
                  <span className="type-micro tnum truncate text-muted-foreground">
                    {t("stats_kpi_avg_booking_sub", { amount: formatLira(avgBookingValue) })}
                  </span>
                )}
              </div>

              {/* 2. Beklenen Toplam Ciro */}
              <div className={kpiCardClass}>
                <div className="flex items-center justify-between gap-2">
                  <span className="type-caption truncate font-medium text-muted-foreground">
                    {t("stats_kpi_expected_revenue")}
                  </span>
                  {revenueDeltaText && (
                    <span className="type-micro tnum shrink-0 font-medium text-muted-foreground">
                      {revenueDeltaText}
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {formatLira(revenueTotal)}
                  </span>
                  <KpiSparkline values={revenueSeries} />
                </div>
                <span className="type-micro tnum truncate text-muted-foreground">
                  {t("stats_kpi_upcoming_revenue_sub", { amount: formatLira(upcomingRevenue) })}
                </span>
                <span
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-border/60"
                  aria-hidden="true">
                  <span
                    className="block h-full bg-foreground/80 transition-all"
                    style={{ width: `${realizedSharePct}%` }}
                  />
                </span>
              </div>

              {/* 3. Toplam Randevu */}
              <div className={kpiCardClass}>
                <div className="flex items-center justify-between gap-2">
                  <span className="type-caption truncate font-medium text-muted-foreground">
                    {t("dash_stats_total_bookings")}
                  </span>
                  {bookingsDeltaText && (
                    <span className="type-micro tnum shrink-0 font-medium text-muted-foreground">
                      {bookingsDeltaText}
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {data.kpis.totalBookings}
                  </span>
                  <KpiSparkline values={bookingsSeries} />
                </div>
                <span className="type-micro tnum truncate text-muted-foreground">
                  {data.kpis.completedBookings} {t("dash_kpi_completed").toLowerCase()}
                  {completionRate !== null ? ` · ${isTr ? `%${completionRate}` : `${completionRate}%`}` : ""}
                </span>
                <span
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-border/60"
                  aria-hidden="true">
                  <span
                    className="block h-full bg-foreground/80 transition-all"
                    style={{ width: `${completionRate ?? 0}%` }}
                  />
                </span>
              </div>

              {/* 4. Sesli Teyit Onay Oranı -> /settings/my-account/voice-confirmation */}
              <Link href="/settings/my-account/voice-confirmation" className={kpiLinkCardClass}>
                <span className="type-caption flex items-center justify-between gap-1 font-medium text-muted-foreground">
                  <span className="truncate">{t("stats_kpi_voice_rate")}</span>
                  <ArrowUpRightIcon
                    className="size-3.5 shrink-0 opacity-40 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100"
                    aria-hidden="true"
                  />
                </span>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {vc.confirmRate !== null
                      ? isTr
                        ? `%${Math.round(vc.confirmRate)}`
                        : `${Math.round(vc.confirmRate)}%`
                      : t("stats_kpi_voice_off")}
                  </span>
                  <KpiSparkline values={completedSeries} />
                </div>
                <span className="type-micro tnum truncate text-muted-foreground">
                  {voiceTotal > 0
                    ? t("stats_kpi_voice_summary", {
                        confirmed: vc.confirmed + vc.skippedTrusted,
                        cancelled: vc.cancelled,
                        unanswered: voiceUnansweredCount,
                      })
                    : t("stats_kpi_voice_setup")}
                </span>
              </Link>
            </>
          ) : (
            <>
              <div className={kpiCardClass}>
                <div className="flex items-center justify-between gap-2">
                  <span className="type-caption truncate font-medium text-muted-foreground">
                    {t("dash_stats_total_bookings")}
                  </span>
                  {bookingsDeltaText && (
                    <span className="type-micro tnum shrink-0 font-medium text-muted-foreground">
                      {bookingsDeltaText}
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {data.kpis.totalBookings}
                  </span>
                  <KpiSparkline values={bookingsSeries} />
                </div>
                <span className="type-micro truncate text-muted-foreground">
                  {t("dash_kpi_completed")}: {data.kpis.completedBookings}
                </span>
              </div>
              <div className={kpiCardClass}>
                <div className="flex items-center justify-between gap-2">
                  <span className="type-caption truncate font-medium text-muted-foreground">
                    {t("dash_kpi_completed")}
                  </span>
                  {completedDeltaText && (
                    <span className="type-micro tnum shrink-0 font-medium text-muted-foreground">
                      {completedDeltaText}
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {data.kpis.completedBookings}
                  </span>
                  <KpiSparkline values={completedSeries} />
                </div>
                <span className="type-micro tnum truncate text-muted-foreground">
                  {data.kpis.completedBookings} / {data.kpis.totalBookings}
                </span>
              </div>
              <div className={kpiCardClass}>
                <span className="type-caption flex items-center justify-between gap-1 font-medium text-muted-foreground">
                  <span className="truncate">{t("dash_stats_loss_rate_title")}</span>
                  <span className="inline-flex items-center gap-1.5">
                    {noShowDeltaText && (
                      <span className="type-micro tnum font-medium text-muted-foreground">{noShowDeltaText}</span>
                    )}
                    {highLossWarn && (
                      <span
                        className="size-1.5 shrink-0 rounded-full bg-[var(--signal-warn)]"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                </span>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {formatPercent(data.kpis.lossRate)}
                  </span>
                  <KpiSparkline values={noShowSeries} />
                </div>
                <span className="type-micro tnum truncate text-muted-foreground">
                  {data.kpis.cancelledBookings} {t("dash_status_cancelled").toLowerCase()} ·{" "}
                  {data.kpis.noShowBookings} {t("dash_status_no_show").toLowerCase()}
                </span>
              </div>
              <div className={kpiCardClass}>
                <span className="type-caption truncate font-medium text-muted-foreground">
                  {t("stats_kpi_voice_rate")}
                </span>
                <div className="flex items-end justify-between gap-2">
                  <span className="tnum text-2xl font-semibold tracking-[-0.025em] text-foreground">
                    {vc.confirmRate !== null
                      ? isTr
                        ? `%${Math.round(vc.confirmRate)}`
                        : `${Math.round(vc.confirmRate)}%`
                      : "—"}
                  </span>
                  <KpiSparkline values={completedSeries} />
                </div>
                <span className="type-micro tnum truncate text-muted-foreground">
                  {voiceTotal > 0
                    ? t("stats_kpi_voice_summary", {
                        confirmed: vc.confirmed + vc.skippedTrusted,
                        cancelled: vc.cancelled,
                        unanswered: voiceUnansweredCount,
                      })
                    : t("dash_kpi_my_performance")}
                </span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Row 2+: Unified low-data empty state when fewer than 3 bookings exist in range */}
      {data.kpis.totalBookings < 3 ? (
        <PanelEmptyState
          variant="first-use"
          sketch="stats"
          title={t("panel_empty_stats_title")}
          description={t("panel_empty_stats_desc")}
          primaryAction={
            range !== "90d" ? (
              <Button
                size="sm"
                onClick={() => {
                  triggerHaptic("selection");
                  setRange("90d");
                }}>
                {t("panel_empty_stats_cta_90d")}
              </Button>
            ) : (
              <Button size="sm" render={<Link href="/bugun?manual=1" />}>
                {t("dash_manual_booking_btn")}
              </Button>
            )
          }
          secondaryAction={
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                const slug =
                  me?.accountMode === "team" && me?.teamSummary?.slug
                    ? `team/${me.teamSummary.slug}`
                    : me?.username;
                const url = slug ? `${window.location.origin}/${slug}` : window.location.origin;
                try {
                  await navigator.clipboard.writeText(url);
                  triggerHaptic("success");
                  showToast(t("link_copied"), "success");
                } catch {
                  showToast(t("something_went_wrong"), "error");
                }
              }}>
              {t("dash_copy_link")}
            </Button>
          }
        />
      ) : (
        <>
          {/* Row 2: Interactive Daily Trend Chart (12 cols — Overview tab) */}
          {statsTab === "overview" && (
            <DailyTrendChart
              data={data}
              metric={chartMetric}
              onMetricChange={setChartMetric}
              onSelectLongerRange={() => setRange("90d")}
            />
          )}

          {/* Row 3: Density Heatmap (7 cols) + Voice Confirmation & Loss Analysis (5 cols — Confirmation tab) */}
          {statsTab === "confirmation" && (
            <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-7">
                <DensityHeatmapCard data={data} />
              </div>

              <div id="no-show" className="min-w-0 lg:col-span-5">
                <SectionCard
                  className="flex h-full min-w-0 flex-col overflow-hidden"
                  bodyClassName="flex flex-1 flex-col justify-between gap-4"
                  title={t("stats_voice_card_title")}
                  action={
                    <FluidSegmentedControl
                      id="stats-voice-loss-tab"
                      size="sm"
                      value={voiceLossTab}
                      onChange={(next) => setVoiceLossTab(next)}
                      options={[
                        { value: "voice", label: t("stats_tab_voice") },
                        { value: "loss", label: t("stats_tab_loss") },
                      ]}
                    />
                  }>
                  {voiceLossTab === "voice" ? (
                    voiceTotal === 0 ? (
                      <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border/60 border-dashed px-4 py-8 text-center">
                        <PhoneCallIcon className="size-5 text-muted-foreground/60" />
                        <p className="max-w-xs text-muted-foreground text-xs leading-relaxed">
                          {t("stats_voice_empty_desc")}
                        </p>
                        <Button
                          size="sm"
                          variant="outline"
                          render={<Link href="/settings/my-account/voice-confirmation" />}>
                          {t("stats_voice_empty_cta")}
                          <ArrowUpRightIcon className="size-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="grid gap-3">
                          {/* Single Horizontal Stacked Ratio Bar */}
                          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted/40">
                            {voiceConfirmedShare > 0 && (
                              <span
                                className="h-full bg-foreground/85 transition-all"
                                style={{ width: `${voiceConfirmedShare}%` }}
                              />
                            )}
                            {voiceTrustedShare > 0 && (
                              <span
                                className="h-full bg-foreground/55 transition-all"
                                style={{ width: `${voiceTrustedShare}%` }}
                              />
                            )}
                            {voiceUnansweredShare > 0 && (
                              <span
                                className="h-full bg-[var(--signal-warn)]/80 transition-all"
                                style={{ width: `${voiceUnansweredShare}%` }}
                              />
                            )}
                            {voiceCancelledShare > 0 && (
                              <span
                                className="h-full bg-foreground/25 transition-all"
                                style={{ width: `${voiceCancelledShare}%` }}
                              />
                            )}
                          </div>

                          {/* 4 Compact Mini Metrics */}
                          <div className="grid grid-cols-2 gap-2">
                            <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="size-1.5 rounded-full bg-emerald-500/90"
                                  aria-hidden="true"
                                />
                                <span className="type-micro truncate text-muted-foreground">
                                  {t("stats_voice_metric_confirmed")}
                                </span>
                              </div>
                              <p className="tnum mt-0.5 font-semibold text-sm">
                                {isTr ? `%${voiceConfirmedShare}` : `${voiceConfirmedShare}%`}
                                <span className="ml-1.5 font-normal text-muted-foreground text-xs">
                                  · {vc.confirmed}
                                </span>
                              </p>
                            </div>

                            <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                              <div className="flex items-center gap-1.5">
                                <span className="size-1.5 rounded-full bg-foreground/55" aria-hidden="true" />
                                <span className="type-micro truncate text-muted-foreground">
                                  {t("stats_voice_metric_trusted")}
                                </span>
                              </div>
                              <p className="tnum mt-0.5 font-semibold text-sm">
                                {isTr ? `%${voiceTrustedShare}` : `${voiceTrustedShare}%`}
                                <span className="ml-1.5 font-normal text-muted-foreground text-xs">
                                  · {vc.skippedTrusted}
                                </span>
                              </p>
                            </div>

                            <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="size-1.5 rounded-full bg-muted-foreground/45"
                                  aria-hidden="true"
                                />
                                <span className="type-micro truncate text-muted-foreground">
                                  {t("stats_voice_metric_cancelled")}
                                </span>
                              </div>
                              <p className="tnum mt-0.5 font-semibold text-sm">
                                {isTr ? `%${voiceCancelledShare}` : `${voiceCancelledShare}%`}
                                <span className="ml-1.5 font-normal text-muted-foreground text-xs">
                                  · {vc.cancelled}
                                </span>
                              </p>
                            </div>

                            <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="size-1.5 rounded-full bg-[var(--signal-warn)]"
                                  aria-hidden="true"
                                />
                                <span className="type-micro truncate text-muted-foreground">
                                  {t("stats_voice_metric_unanswered")}
                                </span>
                              </div>
                              <p className="tnum mt-0.5 font-semibold text-sm">
                                {isTr ? `%${voiceUnansweredShare}` : `${voiceUnansweredShare}%`}
                                <span className="ml-1.5 font-normal text-muted-foreground text-xs">
                                  · {voiceUnansweredCount}
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-border/60 border-t pt-3">
                          <Link
                            href="/settings/my-account/voice-confirmation"
                            className="inline-flex items-center gap-1 font-medium text-muted-foreground text-xs transition-colors hover:text-foreground">
                            <span>{t("stats_voice_manage_link")}</span>
                            <ArrowUpRightIcon className="size-3.5" />
                          </Link>
                        </div>
                      </>
                    )
                  ) : (
                    <>
                      <div className="grid gap-3">
                        {/* Single Horizontal Stacked Ratio Bar */}
                        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-muted/40">
                          {completedSharePct > 0 && (
                            <span
                              className="h-full bg-foreground/85 transition-all"
                              style={{ width: `${completedSharePct}%` }}
                            />
                          )}
                          {cancelledSharePct > 0 && (
                            <span
                              className="h-full bg-foreground/30 transition-all"
                              style={{ width: `${cancelledSharePct}%` }}
                            />
                          )}
                          {noShowSharePct > 0 && (
                            <span
                              className="h-full bg-[var(--signal-warn)]/80 transition-all"
                              style={{ width: `${noShowSharePct}%` }}
                            />
                          )}
                        </div>

                        {/* 3 Equal Mini Metrics */}
                        <div className="grid grid-cols-3 gap-2">
                          <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="size-1.5 rounded-full bg-foreground/85" aria-hidden="true" />
                              <span className="type-micro truncate text-muted-foreground">
                                {t("dash_kpi_completed")}
                              </span>
                            </div>
                            <p className="tnum mt-0.5 font-semibold text-sm">
                              {isTr ? `%${completedSharePct}` : `${completedSharePct}%`}
                            </p>
                            <p className="type-micro tnum text-muted-foreground">
                              {data.kpis.completedBookings}
                            </p>
                          </div>

                          <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <span className="size-1.5 rounded-full bg-foreground/35" aria-hidden="true" />
                              <span className="type-micro truncate text-muted-foreground">
                                {t("dash_status_cancelled")}
                              </span>
                            </div>
                            <p className="tnum mt-0.5 font-semibold text-sm">
                              {formatPercent(data.kpis.cancelRate)}
                            </p>
                            <p className="type-micro tnum text-muted-foreground">
                              {data.kpis.cancelledBookings}
                            </p>
                          </div>

                          <div className="rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2">
                            <div className="flex items-center gap-1.5">
                              <span
                                className="size-1.5 rounded-full bg-[var(--signal-warn)]"
                                aria-hidden="true"
                              />
                              <span className="type-micro truncate text-muted-foreground">
                                {t("dash_status_no_show")}
                              </span>
                            </div>
                            <p className="tnum mt-0.5 font-semibold text-sm">
                              {formatPercent(data.kpis.noShowRate)}
                            </p>
                            <p className="type-micro tnum text-muted-foreground">
                              {data.kpis.noShowBookings}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Frequent No-Show Clients (Top 3) */}
                      <div className="grid gap-2 border-border/60 border-t pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="type-caption font-medium text-muted-foreground">
                            {t("dash_stats_top_no_show_title")}
                          </span>
                          {data.topNoShowClients.length > 3 && (
                            <Button size="xs" variant="ghost" onClick={() => setNoShowSheetOpen(true)}>
                              {t("dash_view_all")} ({data.topNoShowClients.length})
                            </Button>
                          )}
                        </div>
                        {topNoShowClients.length === 0 ? (
                          <p className="type-micro py-2 text-muted-foreground">
                            {t("panel_empty_noshow_desc")}
                          </p>
                        ) : (
                          <div className="grid gap-1.5">
                            {topNoShowClients.map((client) => (
                              <div
                                key={client.clientKey}
                                className="flex min-w-0 items-center justify-between gap-2.5 rounded-lg border border-border/60 bg-muted/20 px-3 py-2">
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-medium text-foreground text-xs">
                                    {client.clientName ?? t("dash_unknown_client")}
                                  </p>
                                  <p className="tnum truncate font-mono text-[11px] text-muted-foreground">
                                    {client.clientPhone ??
                                      (client.clientEmail && !isSmsCalEmail(client.clientEmail)
                                        ? client.clientEmail
                                        : "—")}
                                  </p>
                                </div>
                                <div className="flex shrink-0 items-center gap-1.5">
                                  {client.clientPhone && (
                                    <a
                                      href={`https://wa.me/${toWhatsAppDigits(client.clientPhone)}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      aria-label="WhatsApp"
                                      className="tactile flex size-7 items-center justify-center rounded-lg border border-border/70 bg-background/70 text-muted-foreground hover:text-foreground">
                                      <MessageCircleIcon className="size-3.5" aria-hidden="true" />
                                    </a>
                                  )}
                                  <span className="type-micro tnum inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 font-medium text-foreground">
                                    <span
                                      className="size-1.5 rounded-full bg-[var(--signal-warn)]"
                                      aria-hidden="true"
                                    />
                                    {t("dash_no_show_history_badge", { count: client.noShowCount })}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </SectionCard>
              </div>
            </div>
          )}

          {/* Row 4: Service Popularity & Revenue + Staff Breakdown (Services tab) */}
          {statsTab === "services" && (
            <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
              <div className={cn("min-w-0", hasStaff ? "lg:col-span-6" : "lg:col-span-12")}>
                <SectionCard
                  title={t("dash_stats_services_title")}
                  className="flex h-full min-w-0 flex-col overflow-hidden"
                  bodyClassName="flex-1"
                  action={
                    <div className="flex items-center gap-2">
                      {canViewFinance && (
                        <FluidSegmentedControl
                          id="stats-service-metric"
                          size="sm"
                          value={effectiveServiceMetric}
                          onChange={(next) => setServiceMetric(next)}
                          options={[
                            { value: "revenue", label: t("dash_kpi_revenue") },
                            { value: "bookings", label: t("dash_stats_metric_count") },
                          ]}
                        />
                      )}
                      {sortedServices.length > 6 && (
                        <Button size="xs" variant="ghost" onClick={() => setServicesSheetOpen(true)}>
                          {t("dash_view_all")}
                        </Button>
                      )}
                    </div>
                  }>
                  {topServices.length === 0 ? (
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
                            <TableHead className="text-right">{t("dash_stats_metric_count")}</TableHead>
                            <TableHead className="text-right">{t("dash_status_no_show")}</TableHead>
                            {canViewFinance && (
                              <TableHead className="text-right">{t("stats_staff_col_revenue")}</TableHead>
                            )}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {topServices.map((svc) => {
                            const share =
                              effectiveServiceMetric === "revenue" && totalServiceRevenue > 1
                                ? Math.round(((svc.revenue ?? 0) / totalServiceRevenue) * 100)
                                : Math.round((svc.bookings / totalServiceBookings) * 100);
                            return (
                              <TableRow key={svc.title}>
                                <TableCell>
                                  <div className="grid gap-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="type-callout truncate font-medium text-foreground">
                                        {svc.title}
                                      </span>
                                      <span className="type-micro tnum shrink-0 text-muted-foreground">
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
                                <TableCell className="tnum text-right font-mono text-xs">
                                  {svc.bookings}
                                </TableCell>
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

              {hasStaff && data.staff && (
                <div className="min-w-0 lg:col-span-6">
                  <SectionCard
                    className="flex h-full min-w-0 flex-col overflow-hidden"
                    bodyClassName="flex-1"
                    title={t("dash_stats_staff_title")}
                    action={
                      data.staff.length > 6 ? (
                        <Button size="xs" variant="ghost" onClick={() => setStaffSheetOpen(true)}>
                          {t("dash_view_all")} ({data.staff.length})
                        </Button>
                      ) : undefined
                    }>
                    <div className="w-full overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>{t("team_step_staff")}</TableHead>
                            <TableHead className="text-right">{t("dash_stats_metric_count")}</TableHead>
                            <TableHead className="text-right">{t("dash_kpi_completed")}</TableHead>
                            <TableHead className="text-right">{t("dash_status_no_show")}</TableHead>
                            {canViewFinance && (
                              <TableHead className="text-right">{t("stats_staff_col_revenue")}</TableHead>
                            )}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {data.staff.slice(0, 6).map((member) => {
                            const memberRate =
                              member.bookings > 0
                                ? Math.round((member.completed / member.bookings) * 100)
                                : 0;
                            return (
                              <TableRow key={member.userId}>
                                <TableCell>
                                  <div className="grid gap-1">
                                    <span className="type-callout font-medium text-foreground">
                                      {member.name}
                                    </span>
                                    <div className="h-[3px] w-20 overflow-hidden rounded-full bg-muted/60">
                                      <div
                                        className="h-full rounded-full bg-foreground/75"
                                        style={{ width: `${memberRate}%` }}
                                      />
                                    </div>
                                  </div>
                                </TableCell>
                                <TableCell className="tnum text-right font-mono text-xs">
                                  {member.bookings}
                                </TableCell>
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
                </div>
              )}
            </div>
          )}

          {canViewFinance && (
            <p className="type-micro text-muted-foreground">{t("stats_revenue_footnote")}</p>
          )}

          {/* Sheet: All No-Show Clients */}
          <FluidSheet
            open={noShowSheetOpen}
            onOpenChange={setNoShowSheetOpen}
            side="right"
            title={t("dash_stats_top_no_show_title")}
            closeLabel={t("close")}>
            <div className="grid gap-2 pt-2">
              {data.topNoShowClients.map((client) => (
                <div
                  key={client.clientKey}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="type-callout truncate font-medium text-foreground">
                      {client.clientName ?? t("dash_unknown_client")}
                    </p>
                    <p className="tnum truncate font-mono text-[11px] text-muted-foreground">
                      {client.clientPhone ??
                        (client.clientEmail && !isSmsCalEmail(client.clientEmail) ? client.clientEmail : "—")}
                    </p>
                  </div>
                  <span className="type-micro tnum inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 font-medium text-foreground">
                    <span className="size-1.5 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
                    {t("dash_no_show_history_badge", { count: client.noShowCount })}
                  </span>
                </div>
              ))}
            </div>
          </FluidSheet>

          {/* Sheet: All Staff */}
          {hasStaff && data.staff && (
            <FluidSheet
              open={staffSheetOpen}
              onOpenChange={setStaffSheetOpen}
              side="right"
              title={t("dash_stats_staff_title")}
              closeLabel={t("close")}>
              <div className="grid gap-2 pt-2">
                {data.staff.map((member) => (
                  <div
                    key={member.userId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-sm">{member.name}</p>
                      <p className="type-micro tnum text-muted-foreground">
                        {member.bookings} {t("dash_stats_metric_count").toLowerCase()} · {member.completed}{" "}
                        {t("dash_kpi_completed").toLowerCase()}
                      </p>
                    </div>
                    {canViewFinance && (
                      <span className="tnum shrink-0 font-mono text-xs font-medium">
                        {formatLira(member.revenue ?? 0)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </FluidSheet>
          )}
        </>
      )}

      {/* Sheet: All Services */}
      <FluidSheet
        open={servicesSheetOpen}
        onOpenChange={setServicesSheetOpen}
        side="right"
        title={t("dash_stats_services_title")}
        closeLabel={t("close")}>
        <div className="grid gap-2 pt-2">
          {sortedServices.map((svc) => (
            <div
              key={svc.title}
              className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-medium text-sm">{svc.title}</p>
                <p className="type-micro tnum text-muted-foreground">
                  {svc.bookings} {t("dash_stats_metric_count").toLowerCase()}
                  {svc.noShow > 0 ? ` · ${svc.noShow} ${t("dash_status_no_show").toLowerCase()}` : ""}
                </p>
              </div>
              {canViewFinance && (
                <span className="tnum shrink-0 font-mono text-xs font-medium">
                  {formatLira(svc.revenue ?? 0)}
                </span>
              )}
            </div>
          ))}
        </div>
      </FluidSheet>
    </div>
  );
}

export default StatsView;
