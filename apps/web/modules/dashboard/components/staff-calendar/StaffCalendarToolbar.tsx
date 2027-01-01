"use client";

import { Button } from "@coss/ui/components/button";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TeamDailyScheduleStaffDto } from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { OriginPopover, triggerHaptic } from "@rondevu/ui/components/fluid";
import { useMemo, useRef } from "react";
import { type CalendarDensity, type ConfirmationFilter, formatShortDateLabel, shiftDateKey } from "./types";

export function DateNavigator({
  dateKey,
  todayDateKey,
  isToday,
  onDateChange,
  interactive = true,
  fallbackLabel,
}: {
  dateKey: string;
  todayDateKey: string;
  isToday: boolean;
  onDateChange?: (nextDateKey: string) => void;
  interactive?: boolean;
  fallbackLabel?: string;
}) {
  const { t, i18n } = useLocale();
  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const shortDate = useMemo(
    () => fallbackLabel ?? formatShortDateLabel(dateKey, i18n.language),
    [dateKey, fallbackLabel, i18n.language]
  );

  if (!interactive || !onDateChange) {
    return <span className="tnum truncate font-medium text-xs text-muted-foreground">{shortDate}</span>;
  }

  return (
    <div className="flex items-center gap-1" data-testid="date-navigator">
      <div className="inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-card p-0.5">
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t("dash_date_prev")}
          onClick={() => {
            triggerHaptic("selection");
            onDateChange(shiftDateKey(dateKey, -1));
          }}
          className="size-7 rounded-md">
          <ChevronLeftIcon className="size-3.5" />
        </Button>

        <div className="relative">
          <button
            type="button"
            aria-label={t("dash_cal_pick_date")}
            onClick={() => {
              triggerHaptic("selection");
              const input = dateInputRef.current;
              if (!input) return;
              if (typeof input.showPicker === "function") {
                try {
                  input.showPicker();
                  return;
                } catch {
                  // fallback to focus/click
                }
              }
              input.focus();
              input.click();
            }}
            className="tactile tnum h-7 rounded-md px-2 font-medium text-foreground text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.08]">
            {shortDate}
          </button>
          <input
            ref={dateInputRef}
            type="date"
            value={dateKey}
            aria-label={t("dash_cal_pick_date")}
            onChange={(e) => {
              if (e.target.value) {
                triggerHaptic("selection");
                onDateChange(e.target.value);
              }
            }}
            className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
            tabIndex={-1}
          />
        </div>

        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          aria-label={t("dash_date_next")}
          onClick={() => {
            triggerHaptic("selection");
            onDateChange(shiftDateKey(dateKey, 1));
          }}
          className="size-7 rounded-md">
          <ChevronRightIcon className="size-3.5" />
        </Button>
      </div>

      {!isToday && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            onDateChange(todayDateKey);
          }}
          className="tactile h-8 rounded-lg border border-[var(--border)] bg-card px-2 font-medium text-foreground text-xs transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]">
          {t("dash_period_today")}
        </button>
      )}
    </div>
  );
}

export function DensityPopover({
  density,
  onDensityChange,
}: {
  density: CalendarDensity;
  onDensityChange: (next: CalendarDensity) => void;
}) {
  const { t } = useLocale();
  const options: Array<{ value: CalendarDensity; label: string; hint: string }> = [
    { value: "fit", label: t("dash_cal_density_fit"), hint: t("dash_cal_density_fit_hint") },
    { value: "zoom", label: t("dash_cal_density_zoom"), hint: t("dash_cal_density_zoom_hint") },
  ];

  return (
    <OriginPopover
      align="end"
      sideOffset={6}
      className="w-52 p-1.5"
      trigger={
        <Button
          type="button"
          size="xs"
          variant="ghost"
          aria-label={t("dash_cal_density")}
          title={t("dash_cal_density")}
          data-testid="density-toggle-trigger"
          className={cn(
            "h-8 gap-1.5 rounded-lg border px-2 text-xs",
            density === "zoom"
              ? "border-foreground/35 bg-secondary text-foreground"
              : "border-[var(--border)] bg-card text-muted-foreground hover:text-foreground"
          )}>
          <SlidersHorizontalIcon className="size-3.5" />
          <span className="hidden xl:inline">
            {density === "fit" ? t("dash_cal_density_fit") : t("dash_cal_density_zoom")}
          </span>
        </Button>
      }>
      {(close) => (
        <div className="flex flex-col gap-0.5" role="menu">
          <p className="px-2 py-1 font-medium text-[11px] text-muted-foreground">{t("dash_cal_density")}</p>
          {options.map((opt) => {
            const active = density === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                data-testid={`density-option-${opt.value}`}
                onClick={() => {
                  triggerHaptic("selection");
                  onDensityChange(opt.value);
                  close();
                }}
                className={cn(
                  "tactile flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]",
                  active ? "font-medium text-foreground" : "text-muted-foreground"
                )}>
                <span className="inline-flex items-center gap-1.5">
                  <CheckIcon className={cn("size-3", active ? "opacity-100" : "opacity-0")} />
                  <span>{opt.label}</span>
                </span>
                <span className="text-[10.5px] text-muted-foreground">{opt.hint}</span>
              </button>
            );
          })}
        </div>
      )}
    </OriginPopover>
  );
}

export function StaffVisibilityPopover({
  staff,
  hiddenStaffIds,
  onToggleStaffVisibility,
  onShowAllStaff,
}: {
  staff: TeamDailyScheduleStaffDto[];
  hiddenStaffIds: number[];
  onToggleStaffVisibility: (userId: number) => void;
  onShowAllStaff: () => void;
}) {
  const { t } = useLocale();
  if (staff.length < 4) return null;
  const hiddenCount = hiddenStaffIds.length;

  return (
    <OriginPopover
      align="end"
      sideOffset={6}
      className="w-56 p-1.5"
      trigger={
        <Button
          type="button"
          size="xs"
          variant="ghost"
          aria-label={t("dash_cal_staff_visibility")}
          className={cn(
            "h-8 gap-1 rounded-lg border px-2 text-xs",
            hiddenCount > 0
              ? "border-foreground/40 bg-secondary text-foreground"
              : "border-[var(--border)] bg-card text-muted-foreground hover:text-foreground"
          )}>
          <UsersIcon className="size-3.5" />
          <span className="tnum font-mono text-[11px]">
            {staff.length - hiddenCount}/{staff.length}
          </span>
        </Button>
      }>
      {(close) => (
        <div className="flex flex-col gap-0.5" role="menu">
          <div className="flex items-center justify-between px-2 py-1">
            <span className="font-medium text-[11px] text-muted-foreground">
              {t("dash_cal_staff_visibility")}
            </span>
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  onShowAllStaff();
                  close();
                }}
                className="font-medium text-[11px] text-foreground hover:underline">
                {t("dash_cal_staff_show_all")}
              </button>
            )}
          </div>
          <div className="max-h-60 overflow-y-auto">
            {staff.map((member) => {
              const visible = !hiddenStaffIds.includes(member.userId);
              return (
                <button
                  key={member.userId}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={visible}
                  onClick={() => {
                    triggerHaptic("selection");
                    onToggleStaffVisibility(member.userId);
                  }}
                  className="tactile flex w-full items-center justify-between gap-2 rounded-[8px] px-2.5 py-1.5 text-left text-xs text-foreground transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]">
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <CheckIcon
                      className={cn("size-3 shrink-0", visible ? "text-foreground opacity-100" : "opacity-0")}
                    />
                    <span className="truncate">{member.name}</span>
                  </span>
                  <span className="tnum shrink-0 font-mono text-[10.5px] text-muted-foreground">
                    {member.bookings.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </OriginPopover>
  );
}

export function FocusedStaffChip({
  focusedStaff,
  onClearFocus,
}: {
  focusedStaff: TeamDailyScheduleStaffDto | null;
  onClearFocus: () => void;
}) {
  const { t } = useLocale();
  if (!focusedStaff) return null;

  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic("selection");
        onClearFocus();
      }}
      className="tactile inline-flex h-6 items-center gap-1 rounded-md bg-secondary px-2 font-medium text-[11px] text-foreground transition-colors hover:bg-[var(--surface-elevated)]">
      <span className="max-w-[110px] truncate">
        {t("dash_cal_focus_badge")}: {focusedStaff.name}
      </span>
      <XIcon className="size-3 text-muted-foreground" />
    </button>
  );
}

export function StatusFilterTabs({
  filter,
  onFilterChange,
  counts,
}: {
  filter: ConfirmationFilter;
  onFilterChange: (next: ConfirmationFilter) => void;
  counts: Record<ConfirmationFilter, number>;
}) {
  const { t } = useLocale();

  const filterItems = useMemo(() => {
    const items: Array<{
      value: ConfirmationFilter;
      label: string;
      count: number;
      dotClass?: string;
    }> = [
      { value: "all", label: t("confirm_status_all"), count: counts.all },
      {
        value: "pending",
        label: t("confirm_status_pending"),
        count: counts.pending,
        dotClass: "bg-transparent ring-[1.5px] ring-amber-400/90 ring-inset",
      },
    ];
    if (counts.called > 0 || filter === "called") {
      items.push({
        value: "called",
        label: t("confirm_status_called"),
        count: counts.called,
        dotClass: "bg-[var(--signal-warn)]",
      });
    }
    items.push({
      value: "confirmed",
      label: t("confirm_status_confirmed"),
      count: counts.confirmed,
      dotClass: "bg-emerald-500/90",
    });
    if (counts.trusted > 0 || filter === "trusted") {
      items.push({
        value: "trusted",
        label: t("confirm_status_trusted"),
        count: counts.trusted,
        dotClass: "bg-emerald-500/90",
      });
    }
    if (counts.cancelled > 0 || filter === "cancelled") {
      items.push({
        value: "cancelled",
        label: t("confirm_status_cancelled"),
        count: counts.cancelled,
        dotClass: "bg-muted-foreground/40",
      });
    }
    return items;
  }, [counts, filter, t]);

  return (
    <div
      className="no-scrollbar flex items-center gap-0.5 overflow-x-auto"
      role="tablist"
      aria-label={t("dash_col_confirmation")}>
      {filterItems.map((item) => {
        const active = filter === item.value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              triggerHaptic("selection");
              onFilterChange(item.value);
            }}
            className={cn(
              "tactile inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11.5px] transition-colors",
              active
                ? "bg-secondary font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}>
            {item.dotClass && (
              <span className={cn("size-1.5 shrink-0 rounded-full", item.dotClass)} aria-hidden="true" />
            )}
            <span>{item.label}</span>
            <span className="tnum font-mono text-[10.5px] opacity-75">{item.count}</span>
          </button>
        );
      })}
    </div>
  );
}
