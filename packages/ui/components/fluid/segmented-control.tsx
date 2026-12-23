"use client";

import classNames from "@rondevu/ui/classNames";
import { m } from "framer-motion";
import * as React from "react";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "../../lib/fluid-motion";

export type SegmentOption<T extends string> = {
  value: T;
  label: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
};

export interface FluidSegmentedControlProps<T extends string> {
  value: T;
  onChange: (next: T) => void;
  options: readonly SegmentOption<T>[];
  ariaLabel?: string;
  id?: string;
  size?: "sm" | "default";
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
}

/**
 * Apple-style tactile segmented control (§1, §4, §13, §14).
 * - Critically damped spring pill (SPRINGS.default, zero bounce) glides via layoutId.
 * - Fires selection haptic on the same frame as state update.
 * - Full keyboard navigation (ArrowLeft / ArrowRight / Home / End).
 */
export function FluidSegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel = "Seçenekler",
  id,
  size = "default",
  disabled = false,
  className,
  "data-testid": dataTestId,
}: FluidSegmentedControlProps<T>) {
  const autoId = React.useId();
  const pillId = id ?? `seg-${autoId}`;
  const { reducedMotion } = useAccessibilityPrefs();

  const enabledOptions = React.useMemo(() => options.filter((o) => !o.disabled), [options]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled || enabledOptions.length === 0) return;
    const idx = enabledOptions.findIndex((o) => o.value === value);
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = enabledOptions[(idx + 1) % enabledOptions.length];
      triggerHaptic("selection");
      onChange(next.value);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = enabledOptions[(idx - 1 + enabledOptions.length) % enabledOptions.length];
      triggerHaptic("selection");
      onChange(prev.value);
    } else if (e.key === "Home") {
      e.preventDefault();
      triggerHaptic("selection");
      onChange(enabledOptions[0].value);
    } else if (e.key === "End") {
      e.preventDefault();
      triggerHaptic("selection");
      onChange(enabledOptions[enabledOptions.length - 1].value);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-testid={dataTestId}
      onKeyDown={handleKeyDown}
      className={classNames(
        "no-scrollbar relative inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-xl bg-foreground/[0.06] p-1 dark:bg-foreground/[0.08]",
        disabled && "pointer-events-none opacity-45",
        className
      )}>
      {options.map((opt) => {
        const active = opt.value === value;
        const itemDisabled = Boolean(disabled || opt.disabled);
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            disabled={itemDisabled}
            aria-selected={active}
            onClick={() => {
              if (!active && !itemDisabled) {
                triggerHaptic("selection");
                onChange(opt.value);
              }
            }}
            className={classNames(
              "tactile relative z-10 inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-[0.52rem] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
              size === "sm" ? "type-caption h-7 px-3" : "type-footnote h-8 px-3.5",
              active ? "text-emphasis" : "text-subtle hover:text-emphasis"
            )}>
            {active && (
              <m.span
                layoutId={pillId}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                className="bg-default ring-default/70 absolute inset-0 -z-10 rounded-[0.52rem] shadow-[inset_0_0.5px_0_var(--surface-rim),var(--elev-sm)] ring-1"
              />
            )}
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge !== null && (
              <span className="tnum type-micro text-emphasis rounded-md bg-foreground/[0.08] px-1.5 py-0.5 font-mono">
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
