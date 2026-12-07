"use client";

import { Button } from "@coss/ui/components/button";
import { CalendarIcon, ClockIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useState } from "react";

const NOTICE_PRESETS_HOURS = [0, 1, 2, 6, 12, 24, 48] as const;
const ADVANCE_PRESETS_DAYS: Array<number | null> = [7, 14, 30, 60, 90, null];

export function BookingLimitsCard({ className }: { className?: string }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const { data, isPending } = trpc.viewer.dashboardHome.getBookingLimits.useQuery();

  const [noticeHours, setNoticeHours] = useState<number>(2);
  const [maxAdvanceDays, setMaxAdvanceDays] = useState<number | null>(30);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!data) return;
    setNoticeHours(data.minimumBookingNoticeHours);
    setMaxAdvanceDays(data.maxAdvanceDays);
    setDirty(false);
  }, [data]);

  const updateMut = trpc.viewer.dashboardHome.updateBookingLimits.useMutation({
    onSuccess: (res) => {
      triggerHaptic("success");
      setDirty(false);
      void utils.viewer.dashboardHome.getBookingLimits.invalidate();
      void utils.viewer.eventTypes.invalidate();
      showToast(t("avail_limits_toast_saved", { count: res.updatedServiceCount }), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const handleSave = () => {
    updateMut.mutate({
      minimumBookingNoticeHours: Math.max(0, Math.min(720, Math.round(noticeHours))),
      maxAdvanceDays: maxAdvanceDays !== null ? Math.max(1, Math.min(365, Math.round(maxAdvanceDays))) : null,
      applyToAllServices: true,
    });
  };

  return (
    <section
      className={cn(
        "rounded-2xl border border-border bg-card p-5 shadow-[inset_0_1px_0_var(--glass-specular)] sm:p-6",
        className
      )}
      data-testid="booking-limits-card">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="type-title-3 font-semibold text-foreground">{t("avail_limits_title")}</h2>
          <p className="type-footnote mt-0.5 text-muted-foreground">{t("avail_limits_desc")}</p>
        </div>
        <Button
          size="sm"
          disabled={isPending || updateMut.isPending || !dirty}
          onClick={handleSave}
          className="mt-3 sm:mt-0">
          {updateMut.isPending ? t("loading") : t("avail_limits_save_btn")}
        </Button>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        {/* Minimum booking notice */}
        <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-4">
          <div className="flex items-center gap-2">
            <ClockIcon className="size-4 text-muted-foreground" />
            <span className="font-medium text-foreground text-sm">{t("avail_limits_min_notice_title")}</span>
          </div>
          <p className="text-muted-foreground text-xs">{t("avail_limits_min_notice_desc")}</p>

          <div className="flex flex-wrap gap-1.5">
            {NOTICE_PRESETS_HOURS.map((hours) => {
              const active = noticeHours === hours;
              return (
                <button
                  key={hours}
                  type="button"
                  onClick={() => {
                    setNoticeHours(hours);
                    setDirty(true);
                  }}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 font-medium text-xs transition-colors",
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  )}>
                  {hours === 0 ? t("avail_limits_no_limit") : t("avail_limits_hours_short", { count: hours })}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <label className="text-muted-foreground text-xs">{t("avail_limits_custom_hours")}</label>
            <input
              type="number"
              min={0}
              max={720}
              value={noticeHours}
              onChange={(e) => {
                const v = Math.max(0, Math.min(720, Number(e.target.value) || 0));
                setNoticeHours(v);
                setDirty(true);
              }}
              className="h-8 w-20 rounded-lg border border-border bg-background px-2.5 font-mono text-foreground text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-muted-foreground text-xs">{t("avail_limits_hour_unit")}</span>
          </div>
        </div>

        {/* Maximum advance booking window */}
        <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-4">
          <div className="flex items-center gap-2">
            <CalendarIcon className="size-4 text-muted-foreground" />
            <span className="font-medium text-foreground text-sm">{t("avail_limits_max_advance_title")}</span>
          </div>
          <p className="text-muted-foreground text-xs">{t("avail_limits_max_advance_desc")}</p>

          <div className="flex flex-wrap gap-1.5">
            {ADVANCE_PRESETS_DAYS.map((days) => {
              const active = maxAdvanceDays === days;
              return (
                <button
                  key={days ?? "unlimited"}
                  type="button"
                  onClick={() => {
                    setMaxAdvanceDays(days);
                    setDirty(true);
                  }}
                  className={cn(
                    "rounded-lg border px-2.5 py-1 font-medium text-xs transition-colors",
                    active
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background text-muted-foreground hover:border-foreground/40 hover:text-foreground"
                  )}>
                  {days === null
                    ? t("avail_limits_unlimited")
                    : t("avail_limits_days_short", { count: days })}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <label className="text-muted-foreground text-xs">{t("avail_limits_custom_days")}</label>
            <input
              type="number"
              min={1}
              max={365}
              value={maxAdvanceDays ?? ""}
              placeholder="∞"
              onChange={(e) => {
                const raw = e.target.value.trim();
                if (!raw) {
                  setMaxAdvanceDays(null);
                } else {
                  setMaxAdvanceDays(Math.max(1, Math.min(365, Number(raw) || 1)));
                }
                setDirty(true);
              }}
              className="h-8 w-20 rounded-lg border border-border bg-background px-2.5 font-mono text-foreground text-xs outline-none focus:ring-2 focus:ring-ring"
            />
            <span className="text-muted-foreground text-xs">{t("avail_limits_day_unit")}</span>
          </div>
        </div>
      </div>

      {/* Live human-readable summary */}
      <div className="mt-4 rounded-xl border border-border/60 bg-background/60 px-4 py-2.5 text-muted-foreground text-xs">
        {maxAdvanceDays !== null
          ? noticeHours > 0
            ? t("avail_limits_summary_both", { hours: noticeHours, days: maxAdvanceDays })
            : t("avail_limits_summary_days_only", { days: maxAdvanceDays })
          : noticeHours > 0
            ? t("avail_limits_summary_hours_only", { hours: noticeHours })
            : t("avail_limits_summary_none")}
      </div>
    </section>
  );
}
