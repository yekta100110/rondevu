"use client";

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "@coss/ui/lib/utils";
import { cva, type VariantProps } from "class-variance-authority";

const badgeVariants = cva(
  "tnum relative inline-flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-transparent font-medium outline-none transition-colors duration-150 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-45 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-3 [&_svg]:pointer-events-none [&_svg]:shrink-0 [button&,a&]:tactile [button&,a&]:cursor-pointer [button&,a&]:pointer-coarse:after:absolute [button&,a&]:pointer-coarse:after:size-full [button&,a&]:pointer-coarse:after:min-h-11 [button&,a&]:pointer-coarse:after:min-w-11",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default: "h-5.5 min-w-5.5 px-2.5 type-caption sm:h-5 sm:min-w-5",
        lg: "h-6.5 min-w-6.5 px-3 type-footnote sm:h-6 sm:min-w-6",
        sm: "h-5 min-w-5 px-2 type-micro sm:h-4.5 sm:min-w-4.5",
      },
      variant: {
        default: "bg-primary text-primary-foreground [button&,a&]:hover:bg-primary/85",
        destructive:
          "bg-destructive/12 text-destructive dark:bg-destructive/20 [button&,a&]:hover:bg-destructive/22",
        error: "bg-destructive/10 text-destructive-foreground dark:bg-destructive/18",
        info: "border-border bg-card text-foreground dark:bg-input/30",
        outline:
          "border-border bg-card/70 text-foreground [button&,a&]:hover:bg-muted dark:[button&,a&]:hover:bg-muted/50",
        secondary: "bg-secondary text-secondary-foreground [button&,a&]:hover:bg-accent",
        success: "border-border bg-card text-foreground dark:bg-input/30",
        warning: "border-dashed border-foreground/35 bg-card text-foreground dark:bg-input/30",
      },
    },
  }
);

interface BadgeProps extends useRender.ComponentProps<"span"> {
  variant?: VariantProps<typeof badgeVariants>["variant"];
  size?: VariantProps<typeof badgeVariants>["size"];
}

function Badge({ className, variant, size, render, ...props }: BadgeProps) {
  const defaultProps = {
    className: cn(badgeVariants({ className, size, variant })),
    "data-slot": "badge",
  };

  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(defaultProps, props),
    render,
  });
}

export { Badge, badgeVariants };
