"use client";

import { RescheduleDialog } from "@components/dialog/RescheduleDialog";
import { Button } from "@coss/ui/components/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@coss/ui/components/table";
import { cn } from "@coss/ui/lib/utils";
import { assignLanes, localMinuteOfDay } from "@rondevu/features/dashboard/lib/viewUtils";
import type { DashboardBookingDto, DashboardTodayDto } from "@rondevu/features/dashboard/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, m } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fmtClock, StatusBadge, useFormatDuration } from "./primitives";

const PX = 72 / 60;
const PAD = 12;

export function useNowMinute(timeZone: string, initial: number) {
  const [minute, setMinute] = useState(initial);
  useEffect(() => {
    const tick = () => setMinute(localMinuteOfDay(new Date(), timeZone));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [timeZone]);
  return minute;
}

function formatMinutesUntil(diffMinutes: number, isTr: boolean): string {
  if (diffMinutes < 60) {
    return isTr ? `${diffMinutes} dk sonra` : `in ${diffMinutes}m`;
  }
  const h = Math.floor(diffMinutes / 60);
  const m = diffMinutes % 60;
  if (isTr) {
    return m > 0 ? `${h} sa ${m} dk sonra` : `${h} sa sonra`;
  }
  return m > 0 ? `in ${h}h ${m}m` : `in ${h}h`;
}

export function DayTimeline({
  data,
  selected,
  onSelect,
  recentlyConfirmedId,
}: {
  data: DashboardTodayDto;
  selected: number | null;
  onSelect: (id: number) => void;
  recentlyConfirmedId?: number | null;
}) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const { reducedMotion } = useAccessibilityPrefs();
  const now = useNowMinute(data.timeZone, data.nowMinute);
  const { start, end } = data.window;
  const height = PAD + (end - start) * PX + PAD;
  const top = (m: number) => PAD + (m - start) * PX;
  const hours = Array.from({ length: (end - start) / 60 + 1 }, (_, i) => start + i * 60);
  const inWorking = data.workingIntervals.some((w) => now >= w.start && now <= w.end);

  const nextUpcomingDiff = useMemo(() => {
    const next = data.bookings
      .filter((b) => b.displayStatus !== "cancelled" && b.startMinute > now)
      .sort((a, b) => a.startMinute - b.startMinute)[0];
    return next ? next.startMinute - now : null;
  }, [data.bookings, now]);

  const breaks = useMemo(() => {
    const gaps: { start: number; end: number }[] = [];
    const sorted = data.workingIntervals;
    for (let i = 1; i < sorted.length; i++) gaps.push({ start: sorted[i - 1].end, end: sorted[i].start });
    return gaps.filter((g) => g.end > start && g.start < end);
  }, [data.workingIntervals, start, end]);

  const blocks = useMemo(
    () =>
      assignLanes(
        data.bookings.map((b) => ({ ...b, start: b.startMinute, end: b.startMinute + b.durationMinutes }))
      ),
    [data.bookings]
  );

  return (
    <div className="relative pr-3 pl-16" style={{ height }}>
      {hours.map((m) => (
        <div key={m} className="absolute inset-x-0 border-t" style={{ top: top(m), left: 64 }}>
          <span className="-top-2 -left-14 absolute font-mono text-[11px] text-muted-foreground tabular-nums">
            {fmtClock(m)}
          </span>
        </div>
      ))}
      {breaks.map((b) => (
        <div
          key={`break-${b.start}`}
          className="absolute right-3 left-[68px] flex items-center rounded-lg border border-dashed bg-[repeating-linear-gradient(-45deg,var(--muted)_0_6px,transparent_6px_12px)] pl-4 text-[13px] text-muted-foreground"
          style={{ top: top(b.start) + 2, height: Math.max(20, (b.end - b.start) * PX - 4) }}>
          {t("dash_break")}
        </div>
      ))}
      {blocks.map((b, i) => {
        const on = b.id === selected;
        const widthPct = 100 / b.lanes;
        return (
          <m.button
            key={b.id}
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onSelect(b.id);
            }}
            aria-pressed={on}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.default, delay: 0.03 + i * 0.035 }}
            className={cn(
              "tactile group/ev absolute z-[1] flex items-center gap-3 overflow-hidden rounded-lg border bg-card pr-3 pl-4 text-left transition-[border-color,background-color] duration-150 hover:border-foreground/30 hover:bg-accent",
              on && "border-foreground bg-accent",
              b.displayStatus === "cancelled" && "text-muted-foreground line-through"
            )}
            style={{
              top: top(b.start) + 2,
              height: Math.max(24, b.durationMinutes * PX - 4),
              left: `calc(68px + (100% - 68px - 12px) * ${(b.lane * widthPct) / 100})`,
              width: `calc((100% - 68px - 12px) * ${widthPct / 100} - ${b.lanes > 1 ? 4 : 0}px)`,
            }}>
            <m.span
              layout={false}
              initial={false}
              animate={{
                scaleY: b.displayStatus === "confirmed" || b.displayStatus === "completed" ? 1 : 0.72,
                opacity: b.displayStatus === "cancelled" ? 0.35 : 1,
              }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
              className={cn(
                "absolute inset-y-2 left-1.5 w-[3px] origin-center rounded-full transition-colors",
                on || b.displayStatus === "confirmed" || b.displayStatus === "completed"
                  ? "bg-foreground"
                  : "bg-border group-hover/ev:bg-foreground/40"
              )}
            />
            {(b.displayStatus === "confirmed" ||
              b.displayStatus === "completed" ||
              b.id === recentlyConfirmedId) && (
              <svg
                width="8"
                height="8"
                viewBox="0 0 8 8"
                fill="none"
                aria-hidden="true"
                className="shrink-0 text-foreground/75">
                <m.path
                  d="M1.5 4.2L3.2 5.9L6.5 2.2"
                  stroke="currentColor"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : { duration: 0.22, ease: "easeOut" }}
                />
              </svg>
            )}
            <span className="min-w-0 flex-1 truncate text-[13px] leading-none">
              <span className="font-medium">{b.clientName ?? t("dash_unknown_client")}</span>
              <span className="text-muted-foreground"> · {b.service}</span>
            </span>
            {b.lanes === 1 && (
              <span className="hidden shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums sm:inline">
                {fmtClock(b.start)} – {fmtClock(b.end)}
              </span>
            )}
          </m.button>
        );
      })}
      {data.bookings.length === 0 && (
        <div className="absolute inset-x-0 top-1/2 left-16 -translate-y-1/2 text-center text-muted-foreground text-sm">
          {t("dash_no_bookings_today")}
        </div>
      )}
      {inWorking && now >= start && now <= end && (
        <m.div
          className="pointer-events-none absolute right-3 left-14 z-[2] h-px bg-foreground/85"
          initial={false}
          animate={{ top: top(now) }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}>
          <span className="-top-[2px] -left-[2.5px] absolute size-[5px] rounded-full bg-foreground" />
          <span className="-top-2 -left-[54px] absolute bg-background px-1 font-medium font-mono text-[11px] tabular-nums">
            {fmtClock(now)}
          </span>
          {nextUpcomingDiff !== null && (
            <span className="-top-2.5 right-0 absolute rounded bg-background/90 px-1.5 py-px font-mono text-[10px] text-muted-foreground tabular-nums">
              {formatMinutesUntil(nextUpcomingDiff, isTr)}
            </span>
          )}
        </m.div>
      )}
    </div>
  );
}

export function AppointmentDetail({ booking }: { booking: DashboardBookingDto | null }) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const formatDuration = useFormatDuration();
  const utils = trpc.useUtils();
  const [rescheduleOpen, setRescheduleOpen] = useState(false);

  const confirm = trpc.viewer.bookings.confirm.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      showToast(t("booking_confirmation_success"), "success");
      utils.viewer.dashboard.invalidate();
      utils.viewer.bookings.invalidate();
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
        <p className="text-muted-foreground text-sm">{t("dash_detail_empty_description")}</p>
      </div>
    );
  }

  const isActive = booking.displayStatus === "confirmed" || booking.displayStatus === "pending";
  const contact = booking.clientPhone ?? booking.clientEmail;

  return (
    <AnimatePresence mode="wait">
      <m.div
        key={booking.id}
        className="grid gap-4"
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, filter: "blur(6px)" }}
        animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, filter: "blur(6px)" }}
        transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}>
        <StatusBadge status={booking.displayStatus} className="justify-self-start" />
        <div className="min-w-0">
          <p className="truncate font-medium text-lg tracking-tight">
            {booking.clientName ?? t("dash_unknown_client")}
          </p>
          <p className="text-muted-foreground text-sm">
            {booking.service} · {t("dash_visit_n", { count: booking.visits })}
          </p>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 border-t pt-4 text-sm">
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
              <dd className="truncate font-mono text-xs leading-5">{contact}</dd>
            </>
          )}
        </dl>
        {booking.note && (
          <p className="whitespace-pre-wrap rounded-md border bg-muted/50 px-3 py-2.5 text-sm">
            {booking.note}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {booking.displayStatus === "pending" && (
            <>
              <Button
                size="sm"
                disabled={confirm.isPending}
                onClick={() => confirm.mutate({ bookingId: booking.id, confirmed: true })}>
                {t("confirm")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={confirm.isPending}
                onClick={() => confirm.mutate({ bookingId: booking.id, confirmed: false })}>
                {t("reject")}
              </Button>
            </>
          )}
          {isActive && (
            <Button size="sm" variant="outline" onClick={() => setRescheduleOpen(true)}>
              {t("reschedule")}
            </Button>
          )}
          {isActive && (
            <Button
              size="sm"
              variant="ghost"
              className="text-muted-foreground"
              render={<Link href={`/booking/${booking.uid}?cancel=true`} />}>
              {t("cancel")}
            </Button>
          )}
          <Button
            size="sm"
            variant="link"
            className="px-0"
            render={<Link href={`/booking/${booking.uid}`} />}>
            {t("dash_open_booking")}
          </Button>
        </div>
        <RescheduleDialog
          isOpenDialog={rescheduleOpen}
          setIsOpenDialog={(value) => {
            setRescheduleOpen(value);
            utils.viewer.dashboard.invalidate();
          }}
          bookingUid={booking.uid}
        />
      </m.div>
    </AnimatePresence>
  );
}

export function WeekChart({ data }: { data: DashboardTodayDto }) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const formatDuration = useFormatDuration();
  const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: "short", timeZone: "UTC" });
  return (
    <div className="grid h-[180px] grid-cols-7 items-end gap-2 pt-2">
      {data.week.days.map((d, i) => {
        const today = d.dateKey === data.dateKey;
        const pct = d.percent ?? 0;
        return (
          <div
            key={d.dateKey}
            className="grid h-full grid-rows-[1fr_auto] gap-2"
            title={
              d.percent === null
                ? t("dash_day_off")
                : `%${d.percent} · ${formatDuration(d.bookedMinutes)} / ${formatDuration(d.workingMinutes)}`
            }>
            <div className="relative flex items-end justify-center border-b border-dashed">
              {d.percent !== null && (
                <span
                  className="-translate-x-1/2 absolute left-1/2 font-mono text-[10px] text-muted-foreground tabular-nums"
                  style={{ bottom: `calc(${pct}% + 4px)` }}>
                  %{d.percent}
                </span>
              )}
              <m.span
                className={cn("w-full max-w-8 rounded-t-[4px]", today ? "bg-foreground" : "bg-foreground/35")}
                initial={reducedMotion ? false : { height: 0 }}
                animate={{ height: `${pct}%` }}
                transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.reposition, delay: i * 0.04 }}
              />
            </div>
            <span
              className={cn(
                "text-center font-mono text-[11px]",
                today ? "font-medium text-foreground" : "text-muted-foreground"
              )}>
              {weekday.format(new Date(`${d.dateKey}T12:00:00Z`))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function UpcomingTable({ data }: { data: DashboardTodayDto }) {
  const { t, i18n } = useLocale();
  const dayFormat = new Intl.DateTimeFormat(i18n.language, {
    day: "numeric",
    month: "short",
    timeZone: data.timeZone,
  });
  if (data.upcoming.length === 0) {
    return <p className="py-6 text-center text-muted-foreground text-sm">{t("dash_no_upcoming")}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("dash_time")}</TableHead>
          <TableHead>{t("dash_client")}</TableHead>
          <TableHead className="hidden sm:table-cell">{t("dash_service")}</TableHead>
          <TableHead className="hidden text-right md:table-cell">{t("dash_price")}</TableHead>
          <TableHead>{t("dash_status")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {data.upcoming.map((u) => (
          <TableRow key={u.id} className="relative">
            <TableCell className="font-mono text-xs tabular-nums">
              <span className="text-muted-foreground">{dayFormat.format(new Date(u.start))}</span>{" "}
              {fmtClock(u.startMinute)}
            </TableCell>
            <TableCell className="max-w-40 truncate font-medium">
              <Link
                href={`/booking/${u.uid}`}
                className="after:absolute after:inset-0 focus-visible:underline">
                {u.clientName ?? t("dash_unknown_client")}
              </Link>
            </TableCell>
            <TableCell className="hidden max-w-48 truncate text-muted-foreground sm:table-cell">
              {u.service}
            </TableCell>
            <TableCell className="hidden text-right font-mono text-xs tabular-nums md:table-cell">
              {u.price === null ? "—" : u.price === 0 ? t("dash_free") : formatLira(u.price)}
            </TableCell>
            <TableCell>
              <StatusBadge status={u.displayStatus} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
