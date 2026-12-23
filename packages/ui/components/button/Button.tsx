"use client";

import classNames from "@rondevu/ui/classNames";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import type { LinkProps } from "next/link";
import Link from "next/link";
import type React from "react";
import { forwardRef } from "react";
import type { HapticKind } from "../../lib/fluid-motion";
import { useTactilePress } from "../../lib/fluid-motion";
import type { IconName } from "../icon/Icon";
import { Icon } from "../icon/Icon";
import { Tooltip } from "../tooltip/Tooltip";

type InferredVariantProps = VariantProps<typeof buttonClasses>;

export type ButtonColor = NonNullable<InferredVariantProps["color"]>;
export type ButtonBaseProps = {
  /** Action that happens when the button is clicked */
  onClick?: (event: React.MouseEvent<HTMLElement, MouseEvent>) => void;
  /**Left aligned icon*/
  CustomStartIcon?: React.ReactNode;
  StartIcon?: IconName;
  /**Right aligned icon */
  EndIcon?: IconName;
  shallow?: boolean;
  /**Tool tip used when icon size is set to small */
  tooltip?: string | React.ReactNode;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  tooltipOffset?: number;
  tooltipClassName?: string;
  disabled?: boolean;
  flex?: boolean;
  /** Optional frame-synced haptic cue on commit (§13). */
  haptic?: HapticKind | false;
} & Omit<InferredVariantProps, "color"> & {
    color?: ButtonColor;
  };

export type ButtonProps = ButtonBaseProps &
  (
    | (Omit<JSX.IntrinsicElements["a"], "href" | "onClick" | "ref"> & LinkProps)
    | (Omit<JSX.IntrinsicElements["button"], "onClick" | "ref"> & { href?: never })
  );

export const buttonClasses = cva(
  [
    "tactile group relative inline-flex cursor-pointer select-none items-center gap-1.5 whitespace-nowrap rounded-xl border border-transparent bg-clip-padding type-callout font-medium outline-none",
    "transition-[background-color,border-color,color,box-shadow,opacity,transform] duration-150",
    "disabled:cursor-not-allowed disabled:opacity-50",
    "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40",
  ],
  {
    variants: {
      variant: {
        button: "",
        icon: "flex justify-center",
        fab: "min-w-14 min-h-14 md:min-w-min md:min-h-min rounded-full justify-center md:rounded-xl radix-state-open:rotate-45 md:radix-state-open:rotate-0",
      },
      color: {
        primary: [
          "bg-brand-default",
          "text-brand",
          "shadow-[inset_0_0.5px_0_var(--surface-rim),var(--elev-sm)]",
          "not-disabled:hover:bg-brand-default/88",
        ],
        secondary: [
          "bg-default",
          "text-emphasis",
          "border-default",
          "shadow-[inset_0_0.5px_0_var(--surface-rim)]",
          "not-disabled:hover:bg-subtle",
          "aria-expanded:bg-subtle",
          "dark:bg-subtle/40",
        ],
        minimal: [
          "text-subtle",
          "not-disabled:hover:bg-subtle",
          "not-disabled:hover:text-emphasis",
          "aria-expanded:bg-subtle",
          "aria-expanded:text-emphasis",
        ],
        destructive: [
          "border-default",
          "text-error",
          "not-disabled:hover:border-error",
          "not-disabled:hover:bg-error",
          "focus-visible:border-error",
          "focus-visible:ring-destructive/20",
        ],
      },
      size: {
        xs: "h-7 px-2.5 leading-none type-caption rounded-lg",
        sm: "h-8 px-3 py-1.5 leading-none type-footnote rounded-lg",
        base: "h-9 px-3.5 py-2 leading-none",
        lg: "h-10.5 px-4 py-2.5",
      },
      loading: {
        true: "cursor-wait",
      },
    },
    compoundVariants: [
      {
        loading: true,
        color: "primary",
        className: "opacity-60",
      },
      {
        loading: true,
        color: "secondary",
        className: "bg-subtle",
      },
      {
        loading: true,
        color: "minimal",
        className: "bg-subtle",
      },
      {
        loading: true,
        color: "destructive",
        className: "bg-error",
      },
      {
        variant: "icon",
        size: "base",
        className: "h-8.5 w-8.5 p-0!",
      },
      {
        variant: "icon",
        size: "xs",
        className: "h-6 w-6 p-1! rounded-lg",
      },
      {
        variant: "icon",
        size: "sm",
        className: "h-7.5 w-7.5 p-1! rounded-lg",
      },
      {
        variant: "icon",
        size: "lg",
        className: "h-9.5 w-9.5 p-0!",
      },
      {
        variant: "fab",
        size: "base",
        className: "md:px-4 md:py-2.5",
      },
    ],
    defaultVariants: {
      variant: "button",
      color: "primary",
      size: "base",
    },
  }
);

export const Button = forwardRef<HTMLAnchorElement | HTMLButtonElement, ButtonProps>(function Button(
  props: ButtonProps,
  forwardedRef
) {
  const {
    loading = false,
    color = "primary",
    size,
    variant = "button",
    type = "button",
    tooltipSide = "top",
    tooltipOffset = 4,
    tooltipClassName,
    StartIcon,
    CustomStartIcon,
    EndIcon,
    shallow,
    haptic = false,
    ...passThroughProps
  } = props;

  const disabled = props.disabled || loading || false;
  const isLink = typeof props.href !== "undefined";
  const { tactileProps } = useTactilePress<HTMLElement>({
    disabled,
    haptic,
    onPointerDown: passThroughProps.onPointerDown as React.PointerEventHandler<HTMLElement> | undefined,
    onPointerMove: passThroughProps.onPointerMove as React.PointerEventHandler<HTMLElement> | undefined,
    onPointerUp: passThroughProps.onPointerUp as React.PointerEventHandler<HTMLElement> | undefined,
    onPointerCancel: passThroughProps.onPointerCancel as React.PointerEventHandler<HTMLElement> | undefined,
  });

  const buttonClassName = classNames(buttonClasses({ color, size, loading, variant }), props.className);
  const handleClick = disabled
    ? (e: React.MouseEvent<HTMLElement, MouseEvent>) => {
        e.preventDefault();
      }
    : props.onClick;

  const buttonContent = (
    <>
      {CustomStartIcon ||
        (StartIcon && (
          <>
            {variant === "fab" ? (
              <>
                <Icon name={StartIcon} className="hidden h-4 w-4 shrink-0 stroke-[1.5px] md:inline-flex" />
                <Icon name="plus" data-testid="plus" className="inline h-6 w-6 shrink-0 md:hidden" />
              </>
            ) : (
              <Icon
                data-name="start-icon"
                name={StartIcon}
                className={classNames(
                  "shrink-0",
                  loading ? "invisible" : "visible",
                  "button-icon",
                  (StartIcon === "arrow-left" || StartIcon === "chevron-left") &&
                    "transition-transform duration-150 group-hover:-translate-x-0.5",
                  variant === "icon" && "h-4 w-4",
                  variant === "button" && "h-4 w-4 stroke-[1.5px]"
                )}
              />
            )}
          </>
        ))}
      <div
        className={classNames(
          "contents",
          loading ? "invisible" : "visible",
          variant === "fab" ? "hidden md:contents" : ""
        )}>
        {props.children}
      </div>
      {loading && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 transform">
          <svg
            className="mx-4 h-4 w-4 animate-spin text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        </div>
      )}
      {EndIcon && (
        <>
          {variant === "fab" ? (
            <>
              <Icon name={EndIcon} className="hidden h-4 w-4 shrink-0 stroke-[1.5px] md:inline-flex" />
              <Icon name="plus" data-testid="plus" className="inline h-6 w-6 shrink-0 md:hidden" />
            </>
          ) : (
            <Icon
              name={EndIcon}
              className={classNames(
                "shrink-0",
                loading ? "invisible" : "visible",
                (EndIcon === "arrow-right" || EndIcon === "chevron-right") &&
                  "transition-transform duration-150 group-hover:translate-x-0.5",
                variant === "icon" && "h-4 w-4",
                variant === "button" && "h-4 w-4 stroke-[1.5px]"
              )}
            />
          )}
        </>
      )}
    </>
  );

  if (isLink) {
    return (
      <Link
        {...(passThroughProps as Omit<JSX.IntrinsicElements["a"], "href" | "onClick" | "ref"> & LinkProps)}
        data-pressed={tactileProps["data-pressed"]}
        onPointerDown={tactileProps.onPointerDown as React.PointerEventHandler<HTMLAnchorElement>}
        onPointerMove={tactileProps.onPointerMove as React.PointerEventHandler<HTMLAnchorElement>}
        onPointerUp={tactileProps.onPointerUp as React.PointerEventHandler<HTMLAnchorElement>}
        onPointerCancel={tactileProps.onPointerCancel as React.PointerEventHandler<HTMLAnchorElement>}
        shallow={shallow && shallow}
        className={buttonClassName}
        onClick={handleClick}>
        {buttonContent}
      </Link>
    );
  }

  return (
    <Wrapper
      data-testid="wrapper"
      tooltip={props.tooltip}
      tooltipSide={tooltipSide}
      tooltipOffset={tooltipOffset}
      tooltipClassName={tooltipClassName}>
      <button
        {...(passThroughProps as Omit<JSX.IntrinsicElements["button"], "onClick" | "ref">)}
        ref={forwardedRef as React.Ref<HTMLButtonElement>}
        data-pressed={tactileProps["data-pressed"]}
        onPointerDown={tactileProps.onPointerDown as React.PointerEventHandler<HTMLButtonElement>}
        onPointerMove={tactileProps.onPointerMove as React.PointerEventHandler<HTMLButtonElement>}
        onPointerUp={tactileProps.onPointerUp as React.PointerEventHandler<HTMLButtonElement>}
        onPointerCancel={tactileProps.onPointerCancel as React.PointerEventHandler<HTMLButtonElement>}
        disabled={disabled}
        type={type as "button" | "submit" | "reset"}
        className={buttonClassName}
        onClick={handleClick}>
        {buttonContent}
      </button>
    </Wrapper>
  );
});

const Wrapper = ({
  children,
  tooltip,
  tooltipSide,
  tooltipOffset,
  tooltipClassName,
}: {
  tooltip?: string | React.ReactNode;
  children: React.ReactNode;
  tooltipSide?: "top" | "right" | "bottom" | "left";
  tooltipOffset?: number;
  tooltipClassName?: string;
}) => {
  if (!tooltip) {
    return <>{children}</>;
  }

  return (
    <Tooltip
      data-testid="tooltip"
      className={tooltipClassName}
      content={tooltip}
      side={tooltipSide}
      sideOffset={tooltipOffset}>
      {children}
    </Tooltip>
  );
};

Button.displayName = "Button";
