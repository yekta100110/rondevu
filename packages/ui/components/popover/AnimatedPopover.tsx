"use client";

import * as Popover from "@radix-ui/react-popover";
import classNames from "@rondevu/ui/classNames";
import React from "react";
import { triggerHaptic } from "../../lib/fluid-motion";
import { buttonClasses } from "../button";
import { Icon } from "../icon";
import { Tooltip } from "../tooltip";

export const AnimatedPopover = ({
  text,
  PrefixComponent,
  count,
  popoverTriggerClassNames,
  children,
  Trigger,
  defaultOpen,
  prefix,
}: {
  text: string;
  PrefixComponent?: React.ReactNode;
  count?: number;
  children: React.ReactNode;
  popoverTriggerClassNames?: string;
  Trigger?: React.ReactNode;
  defaultOpen?: boolean;
  prefix?: string;
}) => {
  const [open, setOpen] = React.useState(defaultOpen ?? false);
  const ref = React.useRef<HTMLButtonElement>(null);
  const [align, setAlign] = React.useState<"start" | "end">("start");

  React.useLayoutEffect(() => {
    const handleResize = () => {
      const halfWidth = window.innerWidth / 2;
      const { x } = ref?.current?.getBoundingClientRect() || {
        x: 0,
        y: 0,
      };
      if (x > halfWidth) {
        setAlign("end");
      } else {
        setAlign("start");
      }
    };
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <Popover.Root
      defaultOpen={defaultOpen}
      onOpenChange={(next) => {
        if (next) triggerHaptic("selection");
        setOpen(next);
      }}
      modal={true}>
      <Popover.Trigger asChild>
        <button
          ref={ref}
          type="button"
          className={classNames(
            buttonClasses({
              color: "secondary",
            }),
            popoverTriggerClassNames
          )}>
          {Trigger ? (
            Trigger
          ) : (
            <div className="flex max-w-36 items-center">
              <Tooltip content={prefix ? `${prefix}${text}` : text}>
                <div className="flex select-none items-center truncate font-medium leading-none">
                  {PrefixComponent ? PrefixComponent : null}
                  {prefix && <span className="text-subtle">{prefix}&nbsp;</span>}
                  {text}
                  {count && count > 0 && (
                    <div className="tnum text-emphasis flex items-center justify-center rounded-full font-semibold">
                      <span>&nbsp;</span>
                      {count}
                    </div>
                  )}
                </div>
              </Tooltip>
              <Icon
                name="chevron-down"
                className={classNames("ml-2 w-4 transition-transform duration-180", open && "rotate-180")}
              />
            </div>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="bottom"
          align={align}
          sideOffset={6}
          className={classNames(
            "material-thin border-default scroll-bar z-50 max-h-64 w-56 origin-[var(--radix-popover-content-transform-origin)] select-none overflow-y-auto rounded-2xl border p-1.5 focus-within:outline-none",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-180"
          )}>
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};
