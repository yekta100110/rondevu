"use client";

import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import classNames from "@rondevu/ui/classNames";
import Link from "next/link";
import type { ComponentProps } from "react";
import { forwardRef } from "react";
import { triggerHaptic } from "../../lib/fluid-motion";
import type { ButtonColor } from "../button";
import type { IconName } from "../icon";
import { Icon } from "../icon";

export const Dropdown = DropdownMenuPrimitive.Root;

type DropdownMenuTriggerProps = ComponentProps<(typeof DropdownMenuPrimitive)["Trigger"]>;
export const DropdownMenuTrigger = forwardRef<HTMLButtonElement, DropdownMenuTriggerProps>(
  ({ className = "", ...props }, forwardedRef) => (
    <DropdownMenuPrimitive.Trigger
      {...props}
      className={classNames(
        !props.asChild &&
          `tactile focus-visible:ring-3 focus-visible:ring-ring/40 hover:bg-subtle text-default group-hover:text-emphasis inline-flex items-center rounded-xl bg-transparent px-3 py-2 type-callout font-medium outline-none transition-colors duration-150 ${className}`
      )}
      ref={forwardedRef}
    />
  )
);
DropdownMenuTrigger.displayName = "DropdownMenuTrigger";

export const DropdownMenuTriggerItem = DropdownMenuPrimitive.Trigger;

export const DropdownMenuPortal = DropdownMenuPrimitive.Portal;

type DropdownMenuContentProps = ComponentProps<(typeof DropdownMenuPrimitive)["Content"]>;
export const DropdownMenuContent = forwardRef<HTMLDivElement, DropdownMenuContentProps>(
  ({ children, sideOffset = 6, align = "end", ...props }, forwardedRef) => {
    return (
      <DropdownMenuPrimitive.Content
        align={align}
        {...props}
        sideOffset={sideOffset}
        className={classNames(
          "material-thin text-popover-foreground border-default relative z-50 w-[224px] origin-[var(--radix-dropdown-menu-content-transform-origin)] stack-y-0.5 rounded-2xl border p-1.5 type-callout",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-180",
          props.className
        )}
        ref={forwardedRef}>
        {children}
      </DropdownMenuPrimitive.Content>
    );
  }
);
DropdownMenuContent.displayName = "DropdownMenuContent";

type DropdownMenuLabelProps = ComponentProps<(typeof DropdownMenuPrimitive)["Label"]>;
export const DropdownMenuLabel = (props: DropdownMenuLabelProps) => (
  <DropdownMenuPrimitive.Label
    {...props}
    className={classNames("type-caption text-subtle px-2.5 pb-1 pt-1.5 font-medium", props.className)}
  />
);

type DropdownMenuItemProps = ComponentProps<(typeof DropdownMenuPrimitive)["CheckboxItem"]>;
export const DropdownMenuItem = forwardRef<HTMLDivElement, DropdownMenuItemProps>(
  ({ className = "", ...props }, forwardedRef) => (
    <DropdownMenuPrimitive.Item
      className={classNames(
        "tactile text-default hover:text-emphasis focus:text-emphasis rounded-xl type-footnote font-medium outline-none hover:bg-foreground/[0.07] focus:bg-foreground/[0.07]",
        className
      )}
      {...props}
      ref={forwardedRef}
    />
  )
);
DropdownMenuItem.displayName = "DropdownMenuItem";

export const DropdownMenuGroup = DropdownMenuPrimitive.Group;

type DropdownMenuCheckboxItemProps = ComponentProps<(typeof DropdownMenuPrimitive)["CheckboxItem"]>;
export const DropdownMenuCheckboxItem = forwardRef<HTMLDivElement, DropdownMenuCheckboxItemProps>(
  ({ children, checked, onCheckedChange, ...props }, forwardedRef) => {
    return (
      <DropdownMenuPrimitive.CheckboxItem
        {...props}
        checked={checked}
        onCheckedChange={(val) => {
          triggerHaptic("selection");
          onCheckedChange?.(val);
        }}
        ref={forwardedRef}
        className="tactile hover:text-emphasis text-default flex flex-1 items-center space-x-2 rounded-xl px-3 py-2 hover:bg-foreground/[0.07] hover:outline-none hover:ring-0 disabled:cursor-not-allowed">
        <div className="w-full">{children}</div>
        {!checked && (
          <input
            aria-disabled={true}
            aria-label={typeof children === "string" ? `Not active ${children}` : undefined}
            aria-readonly
            checked={false}
            readOnly
            type="checkbox"
            className="text-emphasis dark:text-muted focus:ring-emphasis border-default bg-default ml-auto h-4 w-4 rounded transition hover:cursor-pointer"
          />
        )}
        <DropdownMenuPrimitive.ItemIndicator asChild>
          <input
            aria-disabled={true}
            aria-readonly
            aria-label={typeof children === "string" ? `Active ${children}` : undefined}
            checked={true}
            readOnly
            type="checkbox"
            className="text-emphasis dark:text-muted focus:ring-emphasis border-default bg-default h-4 w-4 rounded transition hover:cursor-pointer"
          />
        </DropdownMenuPrimitive.ItemIndicator>
      </DropdownMenuPrimitive.CheckboxItem>
    );
  }
);
DropdownMenuCheckboxItem.displayName = "DropdownMenuCheckboxItem";

export const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

export const DropdownMenuSub = DropdownMenuPrimitive.Sub;

type DropdownMenuSubTriggerProps = ComponentProps<(typeof DropdownMenuPrimitive)["SubTrigger"]>;
export const DropdownMenuSubTrigger = forwardRef<HTMLDivElement, DropdownMenuSubTriggerProps>(
  ({ className = "", children, ...props }, forwardedRef) => (
    <DropdownMenuPrimitive.SubTrigger
      className={classNames(
        "tactile hover:text-emphasis text-default flex cursor-pointer select-none items-center justify-between rounded-xl px-2.5 py-2 type-footnote font-medium outline-none hover:bg-foreground/[0.07] focus:bg-foreground/[0.07] focus:text-emphasis",
        className
      )}
      {...props}
      ref={forwardedRef}>
      {children}
      <Icon name="chevron-right" className="ml-auto h-4 w-4" />
    </DropdownMenuPrimitive.SubTrigger>
  )
);
DropdownMenuSubTrigger.displayName = "DropdownMenuSubTrigger";

type DropdownMenuSubContentProps = ComponentProps<(typeof DropdownMenuPrimitive)["SubContent"]>;
export const DropdownMenuSubContent = forwardRef<HTMLDivElement, DropdownMenuSubContentProps>(
  ({ children, sideOffset = 4, alignOffset = -5, ...props }, forwardedRef) => {
    return (
      <DropdownMenuPrimitive.SubContent
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        {...props}
        className={classNames(
          "material-thin text-popover-foreground border-default relative z-50 min-w-[184px] origin-[var(--radix-dropdown-menu-content-transform-origin)] stack-y-0.5 rounded-2xl border p-1.5 type-callout",
          "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 duration-180",
          props.className
        )}
        ref={forwardedRef}>
        {children}
      </DropdownMenuPrimitive.SubContent>
    );
  }
);
DropdownMenuSubContent.displayName = "DropdownMenuSubContent";

type DropdownMenuRadioItemProps = ComponentProps<(typeof DropdownMenuPrimitive)["RadioItem"]>;
export const DropdownMenuRadioItem = forwardRef<HTMLDivElement, DropdownMenuRadioItemProps>(
  ({ children, ...props }, forwardedRef) => {
    return (
      <DropdownMenuPrimitive.RadioItem {...props} ref={forwardedRef}>
        {children}
        <DropdownMenuPrimitive.ItemIndicator>
          <Icon name="circle-check" />
        </DropdownMenuPrimitive.ItemIndicator>
      </DropdownMenuPrimitive.RadioItem>
    );
  }
);
DropdownMenuRadioItem.displayName = "DropdownMenuRadioItem";

type DropdownItemProps = {
  children: React.ReactNode;
  color?: ButtonColor;
  StartIcon?: IconName;
  CustomStartIcon?: React.ReactNode;
  kbd?: string;
  EndIcon?: IconName;
  href?: string;
  disabled?: boolean;
  childrenClassName?: string;
} & ButtonOrLinkProps;

type ButtonOrLinkProps = ComponentProps<"button"> & ComponentProps<"a">;

export function ButtonOrLink({ href, ...props }: ButtonOrLinkProps) {
  const isLink = typeof href !== "undefined";

  if (isLink) {
    const { ref: _ref, ...linkProps } = props;
    return <Link href={href} {...linkProps} />;
  }

  return <button {...props} />;
}

export const DropdownItem = (props: DropdownItemProps) => {
  const { CustomStartIcon, StartIcon, EndIcon, children, color, childrenClassName, onClick, ...rest } = props;

  return (
    <ButtonOrLink
      {...rest}
      onClick={(e: React.MouseEvent<HTMLButtonElement & HTMLAnchorElement>) => {
        if (!props.disabled) {
          triggerHaptic(color === "destructive" ? "warning" : "selection");
        }
        onClick?.(e);
      }}
      className={classNames(
        "tactile hover:text-emphasis text-default inline-flex w-full items-center gap-2 rounded-xl px-2.5 py-2 outline-none transition-colors duration-150 focus-visible:bg-foreground/[0.07] disabled:cursor-not-allowed disabled:opacity-45",
        color === "destructive"
          ? "hover:bg-error/70 hover:text-error text-error"
          : "hover:bg-foreground/[0.07]",
        props.className
      )}>
      <>
        {CustomStartIcon || (StartIcon && <Icon name={StartIcon} className="text-subtle h-4 w-4 shrink-0" />)}
        <div className={classNames("type-footnote w-full text-left font-medium", childrenClassName)}>
          {children}
        </div>
        {EndIcon && <Icon name={EndIcon} className="h-4 w-4" />}
      </>
    </ButtonOrLink>
  );
};

type DropdownMenuSeparatorProps = ComponentProps<(typeof DropdownMenuPrimitive)["Separator"]>;
export const DropdownMenuSeparator = forwardRef<HTMLDivElement, DropdownMenuSeparatorProps>(
  ({ className = "", ...props }, forwardedRef) => {
    return (
      <DropdownMenuPrimitive.Separator
        className={classNames("bg-subtle mx-1.5 my-1 h-px", className)}
        {...props}
        ref={forwardedRef}
      />
    );
  }
);
DropdownMenuSeparator.displayName = "DropdownMenuSeparator";

export default Dropdown;
