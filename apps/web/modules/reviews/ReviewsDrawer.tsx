"use client";

import { Button } from "@coss/ui/components/button";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { ShieldCheckIcon, StarIcon } from "lucide-react";
import { useEffect, useState } from "react";

interface ReviewsTriggerPillProps {
  averageRating: number;
  totalCount: number;
  onClick: () => void;
  showWhenEmpty?: boolean;
}

export function ReviewsTriggerPill({
  averageRating,
  totalCount,
  onClick,
  showWhenEmpty = false,
}: ReviewsTriggerPillProps) {
  const { t, i18n } = useLocale();
  if (totalCount <= 0 && !showWhenEmpty) return null;

  const formattedRating = averageRating.toLocaleString(i18n.language === "en" ? "en-US" : "tr-TR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <button
      type="button"
      data-testid="reviews-trigger-pill"
      onClick={() => {
        triggerHaptic("selection");
        onClick();
      }}
      className="tactile inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border/60 bg-card/60 px-2.5 text-sm transition-colors hover:bg-muted/60">
      <StarIcon className="size-3.5 fill-[#F59E0B] text-[#F59E0B]" aria-hidden="true" />
      {totalCount > 0 ? (
        <>
          <span className="tnum font-semibold text-foreground">{formattedRating}</span>
          <span className="text-muted-foreground" aria-hidden="true">
            ·
          </span>
          <span className="tnum text-muted-foreground">
            {t("reviews_count_label", { count: totalCount })}
          </span>
        </>
      ) : (
        <span className="text-muted-foreground text-xs font-medium">{t("reviews_list_heading")}</span>
      )}
    </button>
  );
}

interface StaffRatingBadgeProps {
  averageRating: number;
  count: number;
  onClick?: () => void;
}

export function StaffRatingBadge({ averageRating, count, onClick }: StaffRatingBadgeProps) {
  const { i18n } = useLocale();
  if (count <= 0) return null;

  const formattedRating = averageRating.toLocaleString(i18n.language === "en" ? "en-US" : "tr-TR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  if (onClick) {
    return (
      <span
        role="button"
        tabIndex={0}
        onClick={(e) => {
          e.stopPropagation();
          triggerHaptic("selection");
          onClick();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            e.stopPropagation();
            onClick();
          }
        }}
        className="tactile type-caption tnum inline-flex items-center gap-1 rounded-md px-1 py-0.5 text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
        <StarIcon className="size-3 fill-foreground text-foreground" aria-hidden="true" />
        <span className="font-medium text-foreground">{formattedRating}</span>
        <span>({count})</span>
      </span>
    );
  }

  return (
    <span className="type-caption tnum inline-flex items-center gap-1 text-muted-foreground">
      <StarIcon className="size-3 fill-foreground text-foreground" aria-hidden="true" />
      <span className="font-medium text-foreground">{formattedRating}</span>
      <span>({count})</span>
    </span>
  );
}

interface ReviewsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  username?: string;
  teamSlug?: string;
  initialStaffUserId?: number | null;
  businessName: string;
}

export function ReviewsDrawer({
  open,
  onOpenChange,
  username,
  teamSlug,
  initialStaffUserId = null,
  businessName,
}: ReviewsDrawerProps) {
  const { t, i18n } = useLocale();
  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(initialStaffUserId);

  useEffect(() => {
    if (open) {
      setSelectedStaffId(initialStaffUserId);
    }
  }, [open, initialStaffUserId]);

  const reviewsQuery = trpc.viewer.public.getPublicReviews.useQuery(
    {
      ...(teamSlug ? { teamSlug } : { username }),
      ...(selectedStaffId ? { staffUserId: selectedStaffId } : {}),
    },
    { enabled: open && Boolean(teamSlug || username) }
  );

  const data = reviewsQuery.data;
  const dateLocale = i18n.language === "en" ? "en-GB" : "tr-TR";
  const formattedAvg = (data?.averageRating ?? 0).toLocaleString(dateLocale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <FluidSheet
      open={open}
      onOpenChange={onOpenChange}
      side="responsive"
      title={t("customer_reviews_title")}
      description={businessName}
      closeLabel={t("close")}
      className="sm:w-[440px]">
      <div className="grid gap-5 pb-4">
        {data && data.totalCount > 0 ? (
          <div className="surface-card grid grid-cols-[auto_1fr] items-center gap-5 rounded-xl p-4">
            <div className="text-center">
              <p className="type-kpi tnum text-foreground">{formattedAvg}</p>
              <div className="mt-1 flex items-center justify-center gap-0.5" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((star) => (
                  <StarIcon
                    key={star}
                    className={cn(
                      "size-3.5",
                      star <= Math.round(data.averageRating)
                        ? "fill-foreground text-foreground"
                        : "text-muted-foreground/25"
                    )}
                  />
                ))}
              </div>
              <p className="type-caption tnum mt-1 text-muted-foreground">
                {t("verified_bookings_count", { count: data.totalCount })}
              </p>
            </div>
            <div className="grid gap-1.5">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = data.distribution[star] ?? 0;
                const pct = data.totalCount > 0 ? Math.round((count / data.totalCount) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 type-caption">
                    <span className="tnum w-3 text-right font-mono text-muted-foreground">{star}</span>
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="tnum w-6 text-right font-mono text-muted-foreground">{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {data && data.staffSummaries.length > 0 && data.scope !== "BUSINESS" ? (
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                setSelectedStaffId(null);
              }}
              className={cn(
                "tactile type-caption shrink-0 rounded-lg border px-2.5 py-1 transition-colors",
                selectedStaffId === null
                  ? "border-foreground bg-foreground font-medium text-background"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}>
              {t("all")}
            </button>
            {data.staffSummaries.map((s) => {
              const active = selectedStaffId === s.staffUserId;
              return (
                <button
                  key={s.staffUserId}
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setSelectedStaffId(s.staffUserId);
                  }}
                  className={cn(
                    "tactile type-caption tnum shrink-0 rounded-lg border px-2.5 py-1 transition-colors",
                    active
                      ? "border-foreground bg-foreground font-medium text-background"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  )}>
                  {s.name} ({s.averageRating.toLocaleString(dateLocale, { minimumFractionDigits: 1 })})
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <span className="type-callout font-medium text-foreground">{t("reviews_list_heading")}</span>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2.5 text-muted-foreground">
          <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-foreground/70" aria-hidden="true" />
          <p className="type-caption leading-relaxed">{t("reviews_verified_only_note")}</p>
        </div>

        {reviewsQuery.isLoading ? (
          <div className="grid gap-3">
            <div className="h-20 animate-pulse rounded-xl bg-muted/50" />
            <div className="h-20 animate-pulse rounded-xl bg-muted/50" />
          </div>
        ) : reviewsQuery.isError ? (
          <div className="surface-card rounded-xl p-5 text-center">
            <p className="type-footnote text-muted-foreground">{t("reviews_load_error")}</p>
            <Button
              type="button"
              size="xs"
              variant="outline"
              className="mt-3"
              onClick={() => void reviewsQuery.refetch()}>
              {t("try_again")}
            </Button>
          </div>
        ) : !data?.reviews || data.reviews.length === 0 ? (
          <div className="surface-card rounded-xl p-5 text-center">
            <p className="type-footnote text-muted-foreground">{t("reviews_drawer_empty")}</p>
          </div>
        ) : (
          <div className="scroll-edge-mask-y divide-y divide-border/60">
            {data.reviews.map((review) => (
              <article key={review.id} className="grid gap-2 py-4 first:pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <StarIcon
                        key={star}
                        className={cn(
                          "size-3.5",
                          star <= review.rating
                            ? "fill-foreground text-foreground"
                            : "text-muted-foreground/25"
                        )}
                      />
                    ))}
                  </div>
                  <time className="type-caption tnum text-muted-foreground">
                    {new Date(review.createdAt).toLocaleDateString(dateLocale, {
                      day: "numeric",
                      month: "long",
                    })}
                  </time>
                </div>
                {review.comment ? (
                  <p className="type-body leading-relaxed text-foreground">{review.comment}</p>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2 type-caption text-muted-foreground">
                  <span className="font-medium text-foreground">{review.customerName}</span>
                  {review.staffName || review.serviceTitle ? (
                    <span>{[review.staffName, review.serviceTitle].filter(Boolean).join(" · ")}</span>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </FluidSheet>
  );
}
