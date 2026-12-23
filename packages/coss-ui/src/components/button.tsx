"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { type HapticKind, useTactilePress } from "@coss/ui/lib/fluid";
import { cn } from "@coss/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

const buttonVariants = cva(
  "[&_svg]:-mx-0.5 tactile relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl border font-medium type-callout outline-none transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-xl)-1px)] pointer-coarse:after:absolute pointer-coarse:after:size-full pointer-coarse:after:min-h-11 pointer-coarse:after:min-w-11 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-45 [&_svg:not([class*='opacity-'])]:opacity-85 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default: "h-9 px-3.5 sm:h-8.5",
        icon: "size-9 sm:size-8.5",
        "icon-lg": "size-10 sm:size-9.5",
        "icon-sm": "size-8 rounded-lg sm:size-7.5",
        "icon-xl":
          "size-11 sm:size-10.5 [&_svg:not([class*='size-'])]:size-5 sm:[&_svg:not([class*='size-'])]:size-4.5",
        "icon-xs":
          "size-7 rounded-lg before:rounded-[calc(var(--radius-lg)-1px)] sm:size-6.5 not-in-data-[slot=input-group]:[&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-10.5 px-4 sm:h-9.5",
        sm: "h-8 gap-1.5 rounded-lg px-3 type-footnote sm:h-7.5",
        xl: "h-11 px-5 text-base sm:h-10.5 [&_svg:not([class*='size-'])]:size-5 sm:[&_svg:not([class*='size-'])]:size-4.5",
        xs: "h-7 gap-1 rounded-lg px-2.5 type-caption before:rounded-[calc(var(--radius-lg)-1px)] sm:h-6.5 [&_svg:not([class*='size-'])]:size-3.5",
      },
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow-[inset_0_0.5px_0_var(--surface-rim),var(--elev-sm)] [:hover,[data-pressed]]:bg-primary/88",
        destructive:
          "border-transparent bg-destructive/12 text-destructive focus-visible:ring-destructive/20 dark:bg-destructive/20 [:hover,[data-pressed]]:bg-destructive/22",
        "destructive-outline":
          "border-border bg-card/80 bg-clip-padding text-destructive dark:border-input dark:bg-input/30 [:hover,[data-pressed]]:border-destructive/40 [:hover,[data-pressed]]:bg-destructive/8",
        ghost:
          "border-transparent text-foreground data-pressed:bg-accent/80 [:hover,[data-pressed]]:bg-accent/80",
        link: "border-transparent underline-offset-4 [:hover,[data-pressed]]:underline",
        outline:
          "border-border bg-card/80 bg-clip-padding text-foreground shadow-[inset_0_0.5px_0_var(--surface-rim)] dark:border-input dark:bg-input/30 [:hover,[data-pressed]]:bg-accent/80",
        secondary:
          "border-transparent bg-secondary text-secondary-foreground [:hover,[data-pressed]]:bg-accent",
      },
    },
  }
);

interface ButtonProps extends useRender.ComponentProps<"button"> {
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  haptic?: HapticKind | false;
}

function Button({ className, variant, size, haptic = false, render, disabled, ...props }: ButtonProps) {
  const { tactileProps } = useTactilePress<HTMLButtonElement>({
    disabled: Boolean(disabled),
    haptic,
  });

  const typeValue: React.ButtonHTMLAttributes<HTMLButtonElement>["type"] = render ? undefined : "button";

  const defaultProps = {
    ...tactileProps,
    className: cn(buttonVariants({ className, size, variant })),
    "data-slot": "button",
    disabled,
    type: typeValue,
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render,
  });
}

export { Button, buttonVariants, type ButtonProps };
