"use client";

import { useId } from "@radix-ui/react-id";
import * as Label from "@radix-ui/react-label";
import * as PrimitiveSwitch from "@radix-ui/react-switch";
import cx from "@rondevu/ui/classNames";
import { m } from "framer-motion";
import * as React from "react";
import type { ReactNode } from "react";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "../../../lib/fluid-motion";
import { Tooltip } from "../../tooltip";

const Wrapper = ({ children, tooltip }: { tooltip?: string; children: React.ReactNode }) => {
  if (!tooltip) {
    return <>{children}</>;
  }
  return <Tooltip content={tooltip}>{children}</Tooltip>;
};

export const Switch = (
  props: React.ComponentProps<typeof PrimitiveSwitch.Root> & {
    label?: string | ReactNode;
    fitToHeight?: boolean;
    disabled?: boolean;
    tooltip?: string;
    labelOnLeading?: boolean;
    size?: "base" | "sm";
    classNames?: {
      container?: string;
      thumb?: string;
    };
    LockedIcon?: React.ReactNode;
    padding?: boolean;
  }
) => {
  const {
    label,
    fitToHeight,
    classNames,
    labelOnLeading,
    LockedIcon,
    padding,
    size = "base",
    onCheckedChange,
    ...primitiveProps
  } = props;
  const id = useId();
  const { reducedMotion } = useAccessibilityPrefs();
  const [uncontrolledChecked, setUncontrolledChecked] = React.useState(
    Boolean(primitiveProps.defaultChecked)
  );
  const isChecked =
    primitiveProps.checked !== undefined ? Boolean(primitiveProps.checked) : uncontrolledChecked;
  const travelX = size === "sm" ? 12 : 16;

  return (
    <Wrapper tooltip={props.tooltip}>
      <div
        className={cx(
          "flex h-auto w-fit flex-row items-center",
          fitToHeight && "h-fit",
          labelOnLeading && "flex-row-reverse justify-between",
          padding && "hover:bg-subtle rounded-xl p-1.5",
          classNames?.container
        )}>
        {LockedIcon && <div className="mr-2">{LockedIcon}</div>}
        <PrimitiveSwitch.Root
          {...primitiveProps}
          id={id}
          onCheckedChange={(checked) => {
            if (primitiveProps.checked === undefined) {
              setUncontrolledChecked(checked);
            }
            triggerHaptic("light");
            onCheckedChange?.(checked);
          }}
          className={cx(
            "peer inline-flex shrink-0 cursor-pointer items-center rounded-full border border-transparent p-0.5 outline-none transition-colors duration-180",
            "data-[state=checked]:bg-brand-default data-[state=unchecked]:bg-emphasis",
            "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-45",
            size === "sm" ? "h-[16px] w-7" : "h-[20px] w-9",
            classNames?.container
          )}>
          <PrimitiveSwitch.Thumb asChild>
            <m.span
              initial={false}
              animate={{ x: isChecked ? travelX : 0 }}
              transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
              className={cx(
                "bg-default data-[state=checked]:bg-(--rondevu-brand-text) pointer-events-none block rounded-full shadow-[var(--shadow-switch-thumb)] ring-0",
                size === "sm" ? "h-3 w-3" : "h-4 w-4",
                classNames?.thumb
              )}
            />
          </PrimitiveSwitch.Thumb>
        </PrimitiveSwitch.Root>
        {label && (
          <Label.Root
            htmlFor={id}
            className={cx(
              "text-emphasis font-medium",
              size === "sm"
                ? "type-caption m-1"
                : labelOnLeading
                  ? "type-callout mr-2.5"
                  : "type-callout ml-2.5",
              primitiveProps.disabled ? "cursor-not-allowed opacity-35" : "cursor-pointer",
              labelOnLeading && "flex-1"
            )}>
            {label}
          </Label.Root>
        )}
      </div>
    </Wrapper>
  );
};
