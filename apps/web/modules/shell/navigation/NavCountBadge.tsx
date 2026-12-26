"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import Link from "next/link";

export function UnconfirmedCountBadge() {
  const { t } = useLocale();
  const { data: unconfirmedBookingCount } = trpc.viewer.me.bookingUnconfirmedCount.useQuery();
  if (!unconfirmedBookingCount) return null;
  return (
    <Link
      href="/bookings/unconfirmed"
      title={t("unconfirmed_bookings_tooltip")}
      className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-md px-1 font-mono text-[11px] text-muted-foreground tabular-nums transition-colors hover:text-foreground">
      {unconfirmedBookingCount}
    </Link>
  );
}

export function UnreadReviewsCountBadge() {
  const { data } = trpc.viewer.dashboardHome.listReviews.useQuery(undefined, {
    staleTime: 60_000,
  });
  const count = data?.unreadCount ?? 0;
  if (count <= 0) return null;
  return <span className="tnum text-[11px] font-medium text-muted-foreground">{count}</span>;
}

export function PendingWaitlistOffersBadge() {
  const { data } = trpc.viewer.waitlist.getStats.useQuery(undefined, {
    staleTime: 30_000,
  });
  const count = data?.offeredEntries ?? 0;
  if (count <= 0) return null;
  return (
    <span className="tnum inline-flex items-center gap-1 text-[11px] font-medium text-amber-500">
      <span className="size-1.5 rounded-full bg-amber-500" aria-hidden="true" />
      {count}
    </span>
  );
}
