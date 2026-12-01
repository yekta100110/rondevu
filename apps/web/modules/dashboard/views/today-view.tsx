"use client";

import { Button } from "@coss/ui/components/button";
import { Card } from "@coss/ui/components/card";
import { CopyIcon, PlusIcon, RefreshCwIcon } from "@coss/ui/icons";
import type { DashboardTodayDto } from "@rondevu/features/dashboard/types";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import Link from "next/link";
import { useState } from "react";
import { CountUp, fmtClock, SectionCard, StatCard, useFormatDuration } from "../components/primitives";
import { TodaySkeleton } from "../components/skeletons";
import { AppointmentDetail, DayTimeline, UpcomingTable, WeekChart } from "../components/today-parts";

function publicPageUrl(username: string | null) {
  return username ? `${WEBAPP_URL}/${username}` : WEBAPP_URL;
}

function TodayHeader({
  data,
  onRefresh,
  isRefreshing,
}: {
  data: DashboardTodayDto | undefined;
  onRefresh: () => void;
  isRefreshing: boolean;
}) {
  const { t, i18n } = useLocale();
  const date = data
    ? new Intl.DateTimeFormat(i18n.language, {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: data.timeZone,
      }).format(new Date(data.now))
    : " ";
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="type-title-2">{t("today")}</h1>
        <p className="text-muted-foreground text-sm">{date}</p>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label={t("dash_refresh")}>
          <RefreshCwIcon className={isRefreshing ? "animate-spin" : undefined} />
          {t("dash_refresh")}
        </Button>
        {data?.username && (
          <Button render={<a href={publicPageUrl(data.username)} target="_blank" rel="noreferrer" />}>
            <PlusIcon />
            {t("dash_new_booking")}
          </Button>
        )}
      </div>
    </div>
  );
}

function EmptyState({ username }: { username: string | null }) {
  const { t } = useLocale();
  const url = publicPageUrl(username);
  const display = url.replace(/^https?:\/\//, "");
  return (
    <Card className="items-center gap-5 px-6 py-14 text-center">
      <div className="grid max-w-md gap-2">
        <h2 className="type-title-2">{t("dash_empty_title")}</h2>
        <p className="text-muted-foreground text-sm">{t("dash_empty_description")}</p>
      </div>
      <div className="flex w-full max-w-md items-center gap-2 rounded-lg border bg-background p-1 pl-3">
        <span className="min-w-0 flex-1 truncate text-left font-mono text-sm">{display}</span>
        <Button
          size="sm"
          variant="outline"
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

function TodayStats({ data }: { data: DashboardTodayDto }) {
  const { t } = useLocale();
  const formatDuration = useFormatDuration();
  const weekDelta =
    data.week.percent !== null && data.week.previousPercent !== null
      ? data.week.percent - data.week.previousPercent
      : null;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        index={0}
        label={t("today")}
        value={<CountUp to={data.today.count} format={(v) => t("dash_bookings_count", { count: v })} />}
        sub={t("dash_completed_count", { count: data.today.completed })}
      />
      <StatCard
        index={1}
        label={t("dash_booked_time")}
        value={<CountUp to={data.today.bookedMinutes} format={formatDuration} />}
        sub={
          data.today.percentOfDay === null
            ? t("dash_no_working_hours_today")
            : t("dash_percent_of_working_hours", { percent: data.today.percentOfDay })
        }
      />
      <StatCard
        index={2}
        label={t("dash_weekly_occupancy")}
        value={data.week.percent === null ? "—" : <CountUp to={data.week.percent} format={(v) => `%${v}`} />}
        sub={
          weekDelta === null
            ? t("dash_this_week")
            : weekDelta === 0
              ? t("dash_same_as_last_week")
              : t("dash_vs_last_week", { delta: `${weekDelta > 0 ? "+" : ""}${weekDelta}` })
        }
      />
      <StatCard
        index={3}
        label={t("dash_month_revenue")}
        value={<CountUp to={data.month.revenue} format={(v) => formatLira(v)} />}
        sub={t("dash_month_revenue_sub", { count: data.month.count })}
      />
    </div>
  );
}

export function TodayView() {
  const { t } = useLocale();
  const { data, isPending, isError, isFetching, refetch } = trpc.viewer.dashboard.today.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const [selected, setSelected] = useState<number | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  if (isPending) return <TodaySkeleton />;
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

  if (!data.hasAnyBooking) {
    return (
      <div className="mx-auto grid w-full max-w-6xl gap-4">
        <TodayHeader data={data} onRefresh={() => void refetch()} isRefreshing={isFetching} />
        <EmptyState username={data.username} />
      </div>
    );
  }

  const fallback =
    data.bookings.find((b) => b.startMinute + b.durationMinutes > data.nowMinute) ?? data.bookings[0] ?? null;
  const current = data.bookings.find((b) => b.id === selected) ?? fallback;

  const handleSelectBooking = (id: number) => {
    setSelected(id);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobileDetailOpen(true);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-4">
      <TodayHeader data={data} onRefresh={() => void refetch()} isRefreshing={isFetching} />
      <TodayStats data={data} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <SectionCard
          title={t("dash_timeline")}
          action={
            <span className="font-mono text-muted-foreground text-xs tabular-nums">
              {fmtClock(data.window.start)} – {fmtClock(data.window.end)}
            </span>
          }
          bodyClassName="max-h-[480px] overflow-auto px-0 py-3">
          <DayTimeline data={data} selected={current?.id ?? null} onSelect={handleSelectBooking} />
        </SectionCard>
        <aside className="material-regular hidden rounded-2xl border border-border/60 p-4 lg:block">
          <AppointmentDetail booking={current} />
        </aside>
      </div>
      <div className="lg:hidden">
        <FluidSheet
          open={mobileDetailOpen && current !== null}
          onOpenChange={setMobileDetailOpen}
          side="bottom"
          modal
          title={current?.clientName ?? t("dash_unknown_client")}
          description={current?.service}>
          <AppointmentDetail booking={current} />
        </FluidSheet>
      </div>
      <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
        <SectionCard title={t("dash_this_week")} description={t("dash_daily_occupancy")}>
          <WeekChart data={data} />
        </SectionCard>
        <SectionCard
          title={t("dash_upcoming")}
          action={
            <Button
              variant="link"
              size="sm"
              className="h-auto px-0"
              render={<Link href="/bookings/upcoming" />}>
              {t("dash_see_all")}
            </Button>
          }
          bodyClassName="px-2 py-1">
          <UpcomingTable data={data} />
        </SectionCard>
      </div>
    </div>
  );
}

export default TodayView;
