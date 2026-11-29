"use client";

import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "@coss/ui/lib/utils";
import type * as React from "react";

type InputProps = Omit<InputPrimitive.Props & React.RefAttributes<HTMLInputElement>, "size"> & {
  size?: "sm" | "default" | "lg" | number;
  unstyled?: boolean;
  nativeInput?: boolean;
};

function Input({ className, size = "default", unstyled = false, nativeInput = false, ...props }: InputProps) {
  const inputClassName = cn(
    "h-9 w-full min-w-0 rounded-[inherit] px-3 type-callout outline-none placeholder:text-muted-foreground/75 sm:h-8.5 [transition:background-color_5000000s_ease-in-out_0s]",
    size === "sm" && "h-8 px-2.5 type-footnote sm:h-7.5",
    size === "lg" && "h-10.5 px-3.5 text-base sm:h-9.5",
    props.type === "search" &&
      "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none [&::-webkit-search-results-button]:appearance-none [&::-webkit-search-results-decoration]:appearance-none",
    props.type === "file" &&
      "text-muted-foreground file:me-3 file:bg-transparent file:font-medium file:text-foreground file:type-footnote"
  );

  return (
    <span
      className={
        cn(
          !unstyled &&
            "relative inline-flex w-full rounded-xl border border-input bg-card not-dark:bg-clip-padding text-foreground ring-ring/40 transition-[border-color,box-shadow,background-color] duration-150 before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-xl)-1px)] has-focus-visible:has-aria-invalid:border-destructive/64 has-focus-visible:has-aria-invalid:ring-destructive/20 has-aria-invalid:border-destructive/45 has-focus-visible:border-ring has-autofill:bg-foreground/4 has-disabled:opacity-50 has-[:disabled,:focus-visible,[aria-invalid]]:shadow-none has-focus-visible:ring-[3px] dark:bg-input/30 dark:has-autofill:bg-foreground/8 dark:has-aria-invalid:ring-destructive/24",
          className
        ) || undefined
      }
      data-size={size}
      data-slot="input-control">
      {nativeInput ? (
        <input
          className={inputClassName}
          data-slot="input"
          size={typeof size === "number" ? size : undefined}
          {...props}
        />
      ) : (
        <InputPrimitive
          className={inputClassName}
          data-slot="input"
          size={typeof size === "number" ? size : undefined}
          {...props}
        />
      )}
    </span>
  );
}

export { Input, type InputProps };
