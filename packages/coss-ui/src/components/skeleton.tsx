import { cn } from "@coss/ui/lib/utils";
import type * as React from "react";

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "animate-skeleton rounded-lg [--skeleton-highlight:--alpha(var(--color-white)/60%)] [background:linear-gradient(120deg,transparent_38%,var(--skeleton-highlight),transparent_62%)_var(--color-muted)_0_0/200%_100%_fixed] dark:[--skeleton-highlight:--alpha(var(--color-white)/6%)] motion-reduce:animate-none motion-reduce:[background:var(--color-muted)]",
        className
      )}
      data-slot="skeleton"
      {...props}
    />
  );
}

export { Skeleton };
