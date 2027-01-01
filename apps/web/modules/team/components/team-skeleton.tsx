"use client";

import { Skeleton } from "@coss/ui/components/skeleton";

export function TeamSkeleton() {
  return (
    <div className="mx-auto grid w-full min-w-0 max-w-6xl grid-cols-1 gap-5" aria-busy="true">
      {/* Header strip skeleton (1:1 match with kartsız header) */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <Skeleton className="size-10 shrink-0 rounded-xl" />
          <div className="grid min-w-0 gap-1.5">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-64 max-w-full" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 md:flex md:items-center">
          <Skeleton className="h-11 w-full rounded-lg md:h-8 md:w-28" />
          <Skeleton className="h-11 w-full rounded-lg md:h-8 md:w-32" />
        </div>
      </div>

      {/* Segmented control skeleton */}
      <Skeleton className="h-10 w-full rounded-xl md:w-80" />

      {/* Roster card skeleton (4 rows) */}
      <div className="surface-card divide-y divide-[var(--hairline)] overflow-hidden rounded-xl">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 px-4 py-3.5 md:grid md:grid-cols-[minmax(200px,1.4fr)_minmax(130px,0.8fr)_minmax(210px,1.2fr)_auto]">
            <div className="flex min-w-0 items-center gap-3">
              <Skeleton className="size-9 shrink-0 rounded-full" />
              <div className="grid min-w-0 gap-1.5">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
            <div className="hidden gap-1.5 md:grid">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="hidden gap-1.5 md:grid">
              <Skeleton className="h-3.5 w-36" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="flex items-center gap-2">
              <Skeleton className="hidden h-3.5 w-16 md:block" />
              <Skeleton className="size-9 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
