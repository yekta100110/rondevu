"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { triggerHaptic } from "@coss/ui/lib/fluid";
import { cn } from "@coss/ui/lib/utils";

function Switch({ className, onCheckedChange, ...props }: SwitchPrimitive.Root.Props) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "inline-flex h-[calc(var(--thumb-size)+2px)] w-[calc(var(--thumb-size)*2-2px)] shrink-0 cursor-pointer items-center rounded-full p-px outline-none transition-[background-color,box-shadow] duration-180 [--thumb-size:--spacing(5)] focus-visible:ring-3 focus-visible:ring-ring/40 data-checked:bg-primary data-unchecked:bg-input data-disabled:cursor-not-allowed data-disabled:opacity-45 sm:[--thumb-size:--spacing(4.5)]",
        className
      )}
      data-slot="switch"
      onCheckedChange={(checked, eventDetails) => {
        triggerHaptic("light");
        onCheckedChange?.(checked, eventDetails);
      }}
      {...props}>
      <SwitchPrimitive.Thumb
        className={cn(
          "pointer-events-none block aspect-square h-full origin-left in-[[role=switch]:active,[data-slot=label]:active,[data-slot=field-label]:active]:not-data-disabled:scale-x-110 in-[[role=switch]:active,[data-slot=label]:active,[data-slot=field-label]:active]:rounded-[var(--thumb-size)/calc(var(--thumb-size)*1.1)] rounded-(--thumb-size) bg-background shadow-[var(--shadow-switch-thumb)] [transition:translate_.18s_var(--ease-tactile,cubic-bezier(0.2,0,0,1)),border-radius_.15s,scale_.12s,transform-origin_.15s] data-checked:origin-[var(--thumb-size)_50%] data-checked:translate-x-[calc(var(--thumb-size)-4px)] dark:data-checked:bg-primary-foreground"
        )}
        data-slot="switch-thumb"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
