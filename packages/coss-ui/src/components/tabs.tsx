"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { triggerHaptic } from "@coss/ui/lib/fluid";
import { cn } from "@coss/ui/lib/utils";

type TabsVariant = "default" | "underline";

function Tabs({ className, ...props }: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      className={cn("flex flex-col gap-2.5 data-[orientation=vertical]:flex-row", className)}
      data-slot="tabs"
      {...props}
    />
  );
}

function TabsList({
  variant = "default",
  className,
  children,
  ...props
}: TabsPrimitive.List.Props & {
  variant?: TabsVariant;
}) {
  return (
    <TabsPrimitive.List
      className={cn(
        "relative z-0 flex w-fit max-w-full items-center justify-center gap-x-0.5 overflow-x-auto text-muted-foreground",
        "data-[orientation=vertical]:flex-col",
        variant === "default"
          ? "rounded-xl bg-foreground/[0.06] p-1 dark:bg-foreground/[0.08]"
          : "data-[orientation=vertical]:px-1 data-[orientation=horizontal]:py-1 *:data-[slot=tabs-tab]:hover:bg-accent/70",
        className
      )}
      data-slot="tabs-list"
      {...props}>
      {children}
      <TabsPrimitive.Indicator
        className={cn(
          "-translate-y-(--active-tab-bottom) absolute bottom-0 left-0 h-(--active-tab-height) w-(--active-tab-width) translate-x-(--active-tab-left) transition-[width,height,translate] duration-240 ease-[var(--ease-tactile,cubic-bezier(0.2,0,0,1))]",
          variant === "underline"
            ? "data-[orientation=vertical]:-translate-x-px z-10 bg-primary data-[orientation=horizontal]:h-0.5 data-[orientation=vertical]:w-0.5 data-[orientation=horizontal]:translate-y-px"
            : "-z-1 rounded-[0.52rem] bg-card shadow-[inset_0_0.5px_0_var(--surface-rim),var(--elev-sm)] ring-1 ring-border/70"
        )}
        data-slot="tab-indicator"
      />
    </TabsPrimitive.List>
  );
}

function TabsTab({ className, onClick, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      className={cn(
        "[&_svg]:-mx-0.5 tactile relative flex h-8.5 shrink-0 grow cursor-pointer select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-[0.52rem] border border-transparent px-3.5 type-footnote font-medium outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 data-disabled:pointer-events-none data-[orientation=vertical]:w-full data-[orientation=vertical]:justify-start data-active:text-foreground data-disabled:opacity-45 sm:h-8 [&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className
      )}
      data-slot="tabs-tab"
      onClick={(event) => {
        triggerHaptic("selection");
        onClick?.(event);
      }}
      {...props}
    />
  );
}

function TabsPanel({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      className={cn("flex-1 outline-none", className)}
      data-slot="tabs-content"
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTab, TabsTab as TabsTrigger, TabsPanel, TabsPanel as TabsContent };
