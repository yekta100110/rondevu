"use client";

import classNames from "@rondevu/ui/classNames";
import { LayoutGroup, m } from "framer-motion";
import * as React from "react";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "../../lib/fluid-motion";

export type SegmentedControlData<T extends string> = T | { value: T; label: string };

export interface SegmentedControlProps<T extends string> {
  data: SegmentedControlData<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
  "data-testid"?: string;
}

const SegmentedControl = <T extends string>({
  data,
  value,
  onChange,
  disabled = false,
  className,
  "data-testid": dataTestId,
  ...props
}: SegmentedControlProps<T>) => {
  const groupId = React.useId();
  const { reducedMotion } = useAccessibilityPrefs();

  const handleChange = (newValue: T) => {
    if (!disabled && newValue !== value) {
      triggerHaptic("selection");
      onChange(newValue);
    }
  };

  return (
    <div className={classNames("max-w-full", className)} data-testid={dataTestId} {...props}>
      <LayoutGroup id={groupId}>
        <div
          className="no-scrollbar relative inline-flex w-full gap-0.5 overflow-x-auto rounded-xl bg-foreground/[0.06] p-1 dark:bg-foreground/[0.08]"
          role="radiogroup">
          {data.map((item, idx) => {
            const itemValue = typeof item === "string" ? item : item.value;
            const itemLabel = typeof item === "string" ? item : item.label;
            const isActive = value === itemValue;
            const inputId = `segmented-control-${groupId}-${itemValue}-${idx}`;

            return (
              <label
                key={itemValue}
                htmlFor={inputId}
                className={classNames(
                  "tactile type-footnote relative z-10 inline-flex h-8 w-full items-center justify-center whitespace-nowrap rounded-[0.52rem] px-3 font-medium transition-colors duration-150 md:mb-0",
                  "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                  isActive ? "text-emphasis" : "text-subtle hover:text-emphasis",
                  disabled ? "pointer-events-none opacity-40" : "cursor-pointer"
                )}>
                {isActive && (
                  <m.span
                    layoutId={`seg-pill-${groupId}`}
                    aria-hidden="true"
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                    className="bg-default ring-default/70 absolute inset-0 -z-10 rounded-[0.52rem] shadow-[inset_0_0.5px_0_var(--surface-rim),var(--elev-sm)] ring-1"
                  />
                )}
                <input
                  type="radio"
                  id={inputId}
                  value={itemValue}
                  checked={isActive}
                  onChange={() => handleChange(itemValue)}
                  disabled={disabled}
                  className="sr-only"
                  aria-checked={isActive}
                />
                <span>{itemLabel}</span>
              </label>
            );
          })}
        </div>
      </LayoutGroup>
    </div>
  );
};

export default SegmentedControl;
