"use client";

import { Button } from "@coss/ui/components/button";
import { Card } from "@coss/ui/components/card";
import { DownloadIcon, RefreshCwIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { toCsv } from "@rondevu/features/dashboard/lib/viewUtils";
import type {
  BucketUnit,
  DashboardStatsDto,
  StatsRange,
  TrendPoint,
} from "@rondevu/features/dashboard/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { motion } from "framer-motion";
import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Bars, CountUp, SectionCard, Segmented, StatCard } from "../components/primitives";
import { StatsSkeleton } from "../components/skeletons";

const RANGE_OPTIONS: { value: StatsRange; labelKey: string }[] = [
  { value: "7", labelKey: "dash_range_7" },
  { value: "30", labelKey: "dash_range_30" },
  { value: "90", labelKey: "dash_range_90" },
  { value: "365", labelKey: "dash_range_365" },
];

const UNIT_DESCRIPTION_KEY: Record<BucketUnit, string> = {
  day: "dash_stats_trend_daily",
  week: "dash_stats_trend_weekly",
  month: "dash_stats_trend_monthly",
};

// Fixed Monday..Sunday dates in UTC for localized short weekday labels (2026-11-16 is a Monday).
const WEEKDAY_ANCHORS = [
  "2026-11-16",
  "2026-11-17",
  "2026-11-18",
  "2026-11-19",
  "2026-11-20",
  "2026-11-21",
  "2026-11-22",
];

function formatPercent(value: number, language: string): string {
  const fixed = value.toFixed(1);
  return language.startsWith("tr") ? `%${fixed}` : `${fixed}%`;
}

function formatSigned(value: number, decimals = 0): string {
  const fixed = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
  return value > 0 ? `+${fixed}` : fixed;
}

function formatBucketLabel(dateKey: string, unit: BucketUnit, language: string): string {
  const date = new Date(`${dateKey}T12:00:00Z`);
  if (unit === "month") {
    return new Intl.DateTimeFormat(language, { month: "short", timeZone: "UTC" }).format(date);
  }
  return new Intl.DateTimeFormat(language, { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
}

function Delta({ value, text, invert = false }: { value: number; text: string; invert?: boolean }) {
  const { t } = useLocale();
  const good = invert ? value < 0 : value > 0;
  return (
    <span
      className={cn("font-mono text-xs tabular-nums", good ? "text-foreground" : "text-muted-foreground")}>
      {text} <span className="font-sans text-muted-foreground">{t("dash_stats_vs_prev")}</span>
    </span>
  );
}

function StatsKpis({ data }: { data: DashboardStatsDto }) {
  const { t, i18n } = useLocale();
  const { bookings, revenue, noShowRate, repeatClientRate } = data.kpis;

  const bookingsVal = bookings.value ?? 0;
  const bookingsDelta = bookings.previous !== null ? bookingsVal - bookings.previous : null;

  const revenueVal = revenue.value ?? 0;
  const revenuePctDelta =
    revenue.previous !== null && revenue.previous > 0
      ? Math.round(((revenueVal - revenue.previous) / revenue.previous) * 100)
      : null;

  const noShowDelta =
    noShowRate.value !== null && noShowRate.previous !== null
      ? Math.round((noShowRate.value - noShowRate.previous) * 10) / 10
      : null;

  const repeatDelta =
    repeatClientRate.value !== null && repeatClientRate.previous !== null
      ? Math.round((repeatClientRate.value - repeatClientRate.previous) * 10) / 10
      : null;

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        index={0}
        label={t("dash_stats_bookings")}
        value={<CountUp key={`b-${data.range}-${bookingsVal}`} to={bookingsVal} />}
        sub={
          bookingsDelta !== null ? (
            <Delta value={bookingsDelta} text={formatSigned(bookingsDelta)} />
          ) : (
            t("dash_stats_no_prev")
          )
        }
      />
      <StatCard
        index={1}
        label={t("dash_stats_estimated_revenue")}
        value={
          <CountUp key={`r-${data.range}-${revenueVal}`} to={revenueVal} format={(v) => formatLira(v)} />
        }
        sub={
          revenuePctDelta !== null ? (
            <Delta
              value={revenuePctDelta}
              text={
                i18n.language.startsWith("tr")
                  ? `${revenuePctDelta > 0 ? "+" : revenuePctDelta < 0 ? "-" : ""}%${Math.abs(revenuePctDelta)}`
                  : `${formatSigned(revenuePctDelta)}%`
              }
            />
          ) : (
            t("dash_stats_revenue_note")
          )
        }
      />
      <StatCard
        index={2}
        label={t("dash_stats_no_show_rate")}
        value={
          noShowRate.value === null ? (
            "—"
          ) : (
            <CountUp
              key={`ns-${data.range}-${noShowRate.value}`}
              to={Math.round(noShowRate.value * 10)}
              format={(v) => formatPercent(v / 10, i18n.language)}
            />
          )
        }
        sub={
          noShowDelta !== null ? (
            <Delta
              value={noShowDelta}
              text={t("dash_stats_delta_pts", { delta: formatSigned(noShowDelta, 1) })}
              invert
            />
          ) : (
            t("dash_stats_no_prev")
          )
        }
      />
      <StatCard
        index={3}
        label={t("dash_stats_repeat_clients")}
        value={
          repeatClientRate.value === null ? (
            "—"
          ) : (
            <CountUp
              key={`rp-${data.range}-${repeatClientRate.value}`}
              to={Math.round(repeatClientRate.value * 10)}
              format={(v) => formatPercent(v / 10, i18n.language)}
            />
          )
        }
        sub={
          repeatDelta !== null ? (
            <Delta
              value={repeatDelta}
              text={t("dash_stats_delta_pts", { delta: formatSigned(repeatDelta, 1) })}
            />
          ) : (
            t("dash_stats_no_prev")
          )
        }
      />
    </div>
  );
}

const CHART_W = 600;
const CHART_H = 220;
const PAD_L = 36;
const PAD_R = 12;
const PAD_T = 14;
const PAD_B = 28;

function TrendChart({ points, unit }: { points: TrendPoint[]; unit: BucketUnit }) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const gradientId = useId();
  const [hovered, setHovered] = useState<number | null>(null);

  const plotW = CHART_W - PAD_L - PAD_R;
  const plotH = CHART_H - PAD_T - PAD_B;
  const maxVal = Math.max(1, ...points.map((p) => p.booked));
  // Round ceiling up to a clean tick multiple so grid lines land on whole integers.
  const yStep = Math.max(1, Math.ceil(maxVal / 4));
  const yMax = yStep * 4;
  const yTicks = [0, yStep * 2, yMax];

  const coords = useMemo(() => {
    const n = points.length;
    if (n === 0) return [];
    return points.map((p, i) => {
      const x = n === 1 ? PAD_L + plotW / 2 : PAD_L + (i / (n - 1)) * plotW;
      const y = PAD_T + plotH - (p.booked / yMax) * plotH;
      return { x, y, point: p };
    });
  }, [points, plotW, plotH, yMax]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return "";
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 1; i < coords.length; i++) {
      const prev = coords[i - 1];
      const curr = coords[i];
      const cx = ((prev.x + curr.x) / 2).toFixed(1);
      d += ` C ${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
    }
    return d;
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return "";
    const baseY = (PAD_T + plotH).toFixed(1);
    if (coords.length === 1) {
      const x = coords[0].x.toFixed(1);
      return `M ${x} ${baseY} L ${x} ${coords[0].y.toFixed(1)} L ${x} ${baseY} Z`;
    }
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} ${baseY} L ${first.x.toFixed(1)} ${baseY} Z`;
  }, [coords, linePath, plotH]);

  const tickStride = points.length <= 12 ? 1 : Math.ceil(points.length / 6);
  const active = hovered !== null ? coords[hovered] : null;

  return (
    <div className="grid gap-2">
      <div className="flex h-5 items-center justify-between text-xs">
        {active ? (
          <>
            <span className="font-mono text-muted-foreground tabular-nums">
              {formatBucketLabel(active.point.key, unit, i18n.language)}
            </span>
            <span className="font-mono tabular-nums">
              {t("dash_bookings_count", { count: active.point.booked })}
              {active.point.revenue > 0 && (
                <span className="text-muted-foreground"> · {formatLira(active.point.revenue)}</span>
              )}
            </span>
          </>
        ) : (
          <span className="text-muted-foreground">&nbsp;</span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
        className="h-[220px] w-full overflow-visible select-none"
        role="img"
        aria-label={t("dash_stats_trend_title")}
        onMouseLeave={() => setHovered(null)}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--foreground)" stopOpacity={0.16} />
            <stop offset="100%" stopColor="var(--foreground)" stopOpacity={0} />
          </linearGradient>
        </defs>

        {yTicks.map((tick) => {
          const y = PAD_T + plotH - (tick / yMax) * plotH;
          return (
            <g key={tick}>
              <line
                x1={PAD_L}
                x2={CHART_W - PAD_R}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="3 3"
              />
              <text
                x={PAD_L - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-muted-foreground font-mono text-[10px]">
                {tick}
              </text>
            </g>
          );
        })}

        {areaPath && (
          <motion.path
            d={areaPath}
            fill={`url(#${gradientId})`}
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
          />
        )}
        {linePath && (
          <motion.path
            d={linePath}
            fill="none"
            stroke="var(--foreground)"
            strokeWidth={1.5}
            initial={reducedMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
          />
        )}

        {active && (
          <g className="pointer-events-none">
            <line x1={active.x} x2={active.x} y1={PAD_T} y2={PAD_T + plotH} stroke="var(--border)" />
            <circle cx={active.x} cy={active.y} r={3.5} fill="var(--foreground)" />
          </g>
        )}

        {coords.map((c, i) => {
          const showLabel = i % tickStride === 0 || i === coords.length - 1;
          const slotW = coords.length > 1 ? plotW / (coords.length - 1) : plotW;
          return (
            <g key={c.point.key}>
              {showLabel && (
                <text
                  x={c.x}
                  y={CHART_H - 6}
                  textAnchor={i === 0 ? "start" : i === coords.length - 1 ? "end" : "middle"}
                  className="fill-muted-foreground font-mono text-[10px]">
                  {formatBucketLabel(c.point.key, unit, i18n.language)}
                </text>
              )}
              <rect
                x={Math.max(PAD_L, c.x - slotW / 2)}
                y={PAD_T}
                width={slotW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHovered(i)}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function OutcomeChart({ outcome }: { outcome: DashboardStatsDto["outcome"] }) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const total = outcome.completed + outcome.noShow + outcome.cancelled;
  if (total === 0) {
    return <p className="py-8 text-center text-muted-foreground text-sm">{t("dash_stats_outcome_empty")}</p>;
  }

  const parts = [
    { key: "completed", label: t("dash_status_completed"), value: outcome.completed, cls: "bg-foreground" },
    { key: "no_show", label: t("dash_status_no_show"), value: outcome.noShow, cls: "bg-foreground/45" },
    {
      key: "cancelled",
      label: t("dash_status_cancelled"),
      value: outcome.cancelled,
      cls: "bg-foreground/15",
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted">
        {parts
          .filter((p) => p.value > 0)
          .map((p, i) => (
            <motion.span
              key={p.key}
              className={p.cls}
              initial={reducedMotion ? false : { flexGrow: 0 }}
              animate={{ flexGrow: p.value }}
              transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay: i * 0.05 }}
              style={{ flexBasis: 0 }}
            />
          ))}
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {parts.map((p) => {
          const pct = Math.round((p.value / total) * 100);
          const pctText = i18n.language.startsWith("tr") ? `%${pct}` : `${pct}%`;
          return (
            <div key={p.key} className="grid gap-0.5">
              <dt className="flex items-center gap-1.5 text-muted-foreground text-xs">
                <span className={cn("size-2 rounded-full", p.cls)} />
                <span className="truncate">{p.label}</span>
              </dt>
              <dd className="font-mono text-lg tabular-nums">
                {p.value}
                <span className="text-muted-foreground text-xs"> · {pctText}</span>
              </dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

function Heatmap({ grid }: { grid: number[][] }) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const weekdayFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { weekday: "short", timeZone: "UTC" }),
    [i18n.language]
  );
  const dayLabels = useMemo(
    () => WEEKDAY_ANCHORS.map((d) => weekdayFmt.format(new Date(`${d}T12:00:00Z`))),
    [weekdayFmt]
  );

  // Default 09..18 (10 hours) matching the design; expand automatically if bookings exist outside it.
  const { hours, max } = useMemo(() => {
    let minH = 9;
    let maxH = 18;
    let peak = 0;
    for (const row of grid) {
      for (let h = 0; h < row.length; h++) {
        const v = row[h] ?? 0;
        if (v > peak) peak = v;
        if (v > 0) {
          if (h < minH) minH = h;
          if (h > maxH) maxH = h;
        }
      }
    }
    const cols: number[] = [];
    for (let h = minH; h <= maxH; h++) cols.push(h);
    return { hours: cols, max: peak };
  }, [grid]);

  const colTemplate = `32px repeat(${hours.length}, minmax(18px, 1fr))`;

  return (
    <div className="grid gap-2 overflow-x-auto">
      <div className="grid min-w-[260px] gap-1.5">
        <div className="grid gap-1.5" style={{ gridTemplateColumns: colTemplate }}>
          <span />
          {hours.map((h) => (
            <span key={h} className="text-center font-mono text-[10px] text-muted-foreground tabular-nums">
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
        {grid.map((row, d) => (
          <div
            key={WEEKDAY_ANCHORS[d]}
            className="grid items-center gap-1.5"
            style={{ gridTemplateColumns: colTemplate }}>
            <span className="truncate font-mono text-[11px] text-muted-foreground">{dayLabels[d]}</span>
            {hours.map((h, colIdx) => {
              const v = row[h] ?? 0;
              const opacity = v === 0 || max === 0 ? 0.05 : 0.12 + (v / max) * 0.88;
              return (
                <motion.span
                  key={h}
                  title={`${dayLabels[d]} ${String(h).padStart(2, "0")}:00 · ${t("dash_bookings_count", { count: v })}`}
                  className="aspect-square rounded-[3px] bg-foreground sm:aspect-[4/3]"
                  initial={reducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity }}
                  transition={
                    reducedMotion
                      ? REDUCED_TRANSITION
                      : { ...SPRINGS.default, delay: (d * hours.length + colIdx) * 0.003 }
                  }
                />
              );
            })}
          </div>
        ))}
        <div className="flex items-center justify-end gap-1.5 pt-1 text-[11px] text-muted-foreground">
          <span>{t("dash_stats_heatmap_less")}</span>
          {[0.1, 0.3, 0.55, 0.8, 1].map((o) => (
            <span key={o} className="size-2.5 rounded-[2px] bg-foreground" style={{ opacity: o }} />
          ))}
          <span>{t("dash_stats_heatmap_more")}</span>
        </div>
      </div>
    </div>
  );
}

export function StatsView() {
  const { t } = useLocale();
  const [range, setRange] = useState<StatsRange>("30");

  const { data, isPending, isError, isFetching, refetch } = trpc.viewer.dashboard.stats.useQuery(
    { range },
    { placeholderData: (prev) => prev }
  );

  const rangeOptions = useMemo(
    () => RANGE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) })),
    [t]
  );
  const currentRangeLabel = rangeOptions.find((o) => o.value === range)?.label ?? "";

  if (isPending && !data) return <StatsSkeleton />;
  if (isError && !data) {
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
  if (!data) return null;

  const isEmpty = (data.kpis.bookings.value ?? 0) === 0 && data.outcome.cancelled === 0;

  const handleDownloadCsv = () => {
    const header = [
      t("dash_csv_period"),
      t("dash_csv_booked"),
      t("dash_csv_completed"),
      t("dash_csv_no_show"),
      t("dash_csv_cancelled"),
      t("dash_csv_revenue"),
    ];
    const rows = data.trend.map((p) => [p.key, p.booked, p.completed, p.noShow, p.cancelled, p.revenue]);
    const csv = `\uFEFF${toCsv([header, ...rows])}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rondevu-istatistik-${data.range}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    triggerHaptic("success");
  };

  const serviceRows = data.services.map((s) => {
    const label = s.title ?? t("dash_stats_untitled_service");
    const right =
      s.revenue > 0
        ? `${s.booked} · ${formatLira(s.revenue)}`
        : s.price === 0
          ? `${s.booked} · ${t("dash_free")}`
          : t("dash_bookings_count", { count: s.booked });
    return { key: String(s.eventTypeId ?? label), label, value: s.booked, right };
  });

  return (
    <div
      className={cn(
        "mx-auto grid w-full max-w-6xl gap-4 transition-opacity duration-200",
        isFetching && "opacity-75"
      )}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="type-title-2">{t("dash_stats_title")}</h1>
          <p className="text-muted-foreground text-sm">
            {t("dash_stats_subtitle", { range: currentRangeLabel })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            value={range}
            options={rangeOptions}
            onChange={setRange}
            label={t("dash_range_label")}
            layoutId="dash-stats-range"
          />
          <Button variant="outline" size="sm" onClick={handleDownloadCsv} disabled={isEmpty}>
            <DownloadIcon />
            {t("dash_csv")}
          </Button>
        </div>
      </div>

      {isEmpty ? (
        <Card className="items-center gap-4 px-6 py-14 text-center">
          <div className="grid max-w-md gap-1.5">
            <h2 className="type-title-2">{t("dash_stats_empty_title")}</h2>
            <p className="text-muted-foreground text-sm">{t("dash_stats_empty_description")}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            {range !== "365" && (
              <Button variant="outline" size="sm" onClick={() => setRange("365")}>
                {t("dash_stats_try_12m")}
              </Button>
            )}
            <Button variant="ghost" size="sm" render={<Link href="/bugun" />}>
              {t("today")}
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <StatsKpis data={data} />

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
            <SectionCard title={t("dash_stats_trend_title")} description={t(UNIT_DESCRIPTION_KEY[data.unit])}>
              <TrendChart points={data.trend} unit={data.unit} />
            </SectionCard>
            <SectionCard title={t("dash_stats_outcome_title")} description={t("dash_stats_outcome_desc")}>
              <OutcomeChart outcome={data.outcome} />
            </SectionCard>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionCard title={t("dash_stats_heatmap_title")} description={t("dash_stats_heatmap_desc")}>
              <Heatmap grid={data.heatmap} />
            </SectionCard>
            <SectionCard title={t("dash_stats_services_title")} description={t("dash_stats_services_desc")}>
              {serviceRows.length > 0 ? (
                <Bars rows={serviceRows} />
              ) : (
                <p className="py-8 text-center text-muted-foreground text-sm">
                  {t("dash_stats_services_empty")}
                </p>
              )}
            </SectionCard>
          </div>

          {data.staff !== null && (
            <SectionCard title={t("dash_stats_team_title")} description={t("dash_stats_team_desc")}>
              {data.staff.length > 0 ? (
                <Bars
                  rows={data.staff.map((member) => ({
                    key: String(member.userId),
                    label: member.name,
                    value: member.booked,
                    right: t("dash_bookings_count", { count: member.booked }),
                  }))}
                />
              ) : (
                <p className="py-6 text-center text-muted-foreground text-sm">{t("dash_stats_team_empty")}</p>
              )}
            </SectionCard>
          )}
        </>
      )}
    </div>
  );
}

export default StatsView;
