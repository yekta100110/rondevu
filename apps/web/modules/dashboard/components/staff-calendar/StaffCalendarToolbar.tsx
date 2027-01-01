"use client";

import { Button } from "@coss/ui/components/button";
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  SlidersHorizontalIcon,
  UsersIcon,
  XIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { TeamDailyScheduleStaffDto } from "@rondevu/features/voice-confirmation/types";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { OriginPopover, triggerHaptic } from "@rondevu/ui/components/fluid";
import { useMemo, useRef } from "react";
import { Segmented } from "../primitives";
import { type CalendarDensity, type ConfirmationFilter, formatShortDateLabel, shiftDateKey } from "./types";

interface StaffCalendarToolbarProps {
  dateKey: string;
  todayDateKey: string;
  isToday: boolean;
  onDateChange: (nextDateKey: string) => void;
  filter: ConfirmationFilter;
  onFilterChange: (next: ConfirmationFilter) => void;
  counts: Record<ConfirmationFilter, number>;
  mode: "schedule" | "list";
  onModeChange: (next: "schedule" | "list") => void;
  density: CalendarDensity;
  onDensityChange: (next: CalendarDensity) => void;
  staff: TeamDailyScheduleStaffDto[];
  hiddenStaffIds: number[];
  onToggleStaffVisibility: (userId: number) => void;
  onShowAllStaff: () => void;
  focusedStaff: TeamDailyScheduleStaffDto | null;
  onClearFocus: () => void;
  showJumpNow: boolean;
  onJumpNow: () => void;
}

export function StaffCalendarToolbar({
  dateKey,
  todayDateKey,
  isToday,
  onDateChange,
  filter,
  onFilterChange,
  counts,
  mode,
  onModeChange,
  density,
  onDensityChange,
  staff,
  hiddenStaffIds,
  onToggleStaffVisibility,
  onShowAllStaff,
  focusedStaff,
  onClearFocus,
  showJumpNow,
  onJumpNow,
}: StaffCalendarToolbarProps) {
  const { t, i18n } = useLocale();
  const dateInputRef = useRef<HTMLInputElement | null>(null);

  const shortDate = useMemo(() => formatShortDateLabel(dateKey, i18n.language), [dateKey, i18n.language]);

  const modeOptions = useMemo(
    () => [
      { value: "schedule" as const, label: t("dash_cal_view_calendar") },
      { value: "list" as const, label: t("dash_cal_view_list") },
    ],
    [t]
  );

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

  const densityOptions: Array<{ value: CalendarDensity; label: string; hint: string }> = [
    { value: "compact", label: t("dash_cal_density_compact"), hint: "56px" },
    { value: "comfortable", label: t("dash_cal_density_comfortable"), hint: "76px" },
    { value: "spacious", label: t("dash_cal_density_spacious"), hint: "104px" },
  ];

  const hiddenCount = hiddenStaffIds.length;

  return (
    <div
      data-testid="staff-calendar-toolbar"
      className="material-regular hidden flex-wrap items-center justify-between gap-2 rounded-t-xl border-[var(--hairline)] border-b px-3 py-2 md:flex">
      {/* Left Group: Date navigation + date picker + Jump to Now */}
      <div className="flex items-center gap-1.5">
        <div className="inline-flex items-center rounded-lg border border-border/70 bg-background/60 p-0.5">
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
          <button
            type="button"
            disabled={isToday}
            onClick={() => {
              triggerHaptic("selection");
              onDateChange(todayDateKey);
            }}
            className={cn(
              "tactile h-7 rounded-md px-2 font-medium text-xs transition-colors",
              isToday
                ? "cursor-default text-muted-foreground/65"
                : "text-foreground hover:bg-foreground/[0.06] dark:hover:bg-white/[0.08]"
            )}>
            {t("dash_period_today")}
          </button>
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

        {/* Clickable short date label -> opens native date picker */}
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
            className="tactile tnum rounded-md px-2 py-1 font-medium text-foreground text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.08]">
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

        {isToday && mode === "schedule" && showJumpNow && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onJumpNow();
            }}
            className="tactile inline-flex h-7 items-center gap-1.5 rounded-md border border-border/70 bg-background/70 px-2 font-medium text-[11px] text-foreground transition-colors hover:border-foreground/30">
            <ClockIcon className="size-3 text-muted-foreground" />
            <span>{t("dash_cal_jump_now")}</span>
            <kbd className="type-micro hidden rounded border border-border/70 bg-muted/60 px-1 font-mono text-[10px] text-muted-foreground sm:inline">
              T
            </kbd>
          </button>
        )}

        {focusedStaff && mode === "schedule" && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              onClearFocus();
            }}
            className="tactile inline-flex h-7 items-center gap-1.5 rounded-md bg-foreground/[0.08] px-2 font-medium text-[11px] text-foreground transition-colors hover:bg-foreground/[0.13] dark:bg-white/[0.10]">
            <span className="max-w-[120px] truncate">
              {t("dash_cal_focus_badge")}: {focusedStaff.name}
            </span>
            <XIcon className="size-3 text-muted-foreground" />
          </button>
        )}
      </div>

      {/* Center Group: Clean zero-pill confirmation status filter */}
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
                "tactile inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2 text-xs transition-colors",
                active
                  ? "bg-foreground/[0.08] font-medium text-foreground dark:bg-white/[0.10]"
                  : "text-muted-foreground hover:text-foreground"
              )}>
              {item.dotClass && (
                <span className={cn("size-1.5 shrink-0 rounded-full", item.dotClass)} aria-hidden="true" />
              )}
              <span>{item.label}</span>
              <span className="tnum font-mono text-[11px] opacity-75">{item.count}</span>
            </button>
          );
        })}
      </div>

      {/* Right Group: Calendar|List segmented + Density + Staff visibility */}
      <div className="flex items-center gap-1.5">
        <Segmented
          value={mode}
          options={modeOptions}
          onChange={onModeChange}
          label={t("dash_view_label")}
          layoutId="staff-calendar-mode"
          className="inline-flex h-7"
        />

        {mode === "schedule" && (
          <>
            {/* Density Popover */}
            <OriginPopover
              align="end"
              sideOffset={6}
              className="w-44 p-1.5"
              trigger={
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={t("dash_cal_density")}
                  title={t("dash_cal_density")}
                  className="size-7 rounded-md border border-border/70 bg-background/60 text-muted-foreground hover:text-foreground">
                  <SlidersHorizontalIcon className="size-3.5" />
                </Button>
              }>
              {(close) => (
                <div className="flex flex-col gap-0.5" role="menu">
                  <p className="px-2 py-1 font-medium text-[11px] text-muted-foreground">
                    {t("dash_cal_density")}
                  </p>
                  {densityOptions.map((opt) => {
                    const active = density === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          triggerHaptic("selection");
                          onDensityChange(opt.value);
                          close();
                        }}
                        className={cn(
                          "tactile flex w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.07]",
                          active ? "font-medium text-foreground" : "text-muted-foreground"
                        )}>
                        <span className="inline-flex items-center gap-1.5">
                          <CheckIcon className={cn("size-3", active ? "opacity-100" : "opacity-0")} />
                          <span>{opt.label}</span>
                        </span>
                        <span className="tnum font-mono text-[10px] text-muted-foreground">{opt.hint}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </OriginPopover>

            {/* Staff Visibility Popover (shown when 4+ staff) */}
            {staff.length >= 4 && (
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
                      "h-7 gap-1 rounded-md border px-2 text-xs",
                      hiddenCount > 0
                        ? "border-foreground/40 bg-foreground/[0.08] text-foreground"
                        : "border-border/70 bg-background/60 text-muted-foreground hover:text-foreground"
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
                                className={cn(
                                  "size-3 shrink-0",
                                  visible ? "text-foreground opacity-100" : "opacity-0"
                                )}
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
            )}
          </>
        )}
      </div>
    </div>
  );
}
