"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { MessageSquarePlusIcon, StarIcon } from "lucide-react";
import { useEffect, useState } from "react";

interface ReviewsTriggerPillProps {
  averageRating: number;
  totalCount: number;
  onClick: () => void;
}

export function ReviewsTriggerPill({ averageRating, totalCount, onClick }: ReviewsTriggerPillProps) {
  const { t, i18n } = useLocale();
  if (totalCount <= 0) return null;

  const formattedRating = averageRating.toLocaleString(i18n.language === "en" ? "en-US" : "tr-TR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  return (
    <button
      type="button"
      onClick={() => {
        triggerHaptic("selection");
        onClick();
      }}
      className="tactile inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-border bg-muted/40 px-3.5 text-sm transition-colors hover:border-foreground/30 hover:bg-muted/70">
      <StarIcon className="size-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
      <span className="font-semibold text-foreground tnum">{formattedRating}</span>
      <span className="text-muted-foreground" aria-hidden="true">
        ·
      </span>
      <span className="text-muted-foreground tnum">{t("reviews_count_label", { count: totalCount })}</span>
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
        className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-muted-foreground text-xs tnum transition-colors hover:border-foreground/30 hover:text-foreground">
        <StarIcon className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
        <span className="font-medium text-foreground">{formattedRating}</span>
        <span>({count})</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground text-xs tnum">
      <StarIcon className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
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
  const utils = trpc.useUtils();
  const [selectedStaffId, setSelectedStaffId] = useState<number | null>(initialStaffUserId);
  const [showWriteForm, setShowWriteForm] = useState(false);
  const [bookingUid, setBookingUid] = useState("");
  const [rating, setRating] = useState(5);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [comment, setComment] = useState("");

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

  const submitMutation = trpc.viewer.public.submitPublicReview.useMutation({
    onSuccess: async (res) => {
      triggerHaptic("success");
      showToast(
        res.mode === "PUBLIC_REVIEW" ? t("review_submitted_public") : t("review_submitted_feedback"),
        "success"
      );
      setShowWriteForm(false);
      setBookingUid("");
      setComment("");
      setCustomerName("");
      setCustomerPhone("");
      setRating(5);
      await utils.viewer.public.getPublicReviews.invalidate();
    },
    onError: () => {
      showToast(t("something_went_wrong"), "error");
    },
  });

  const data = reviewsQuery.data;
  const dateLocale = i18n.language === "en" ? "en-GB" : "tr-TR";
  const formattedAvg = (data?.averageRating ?? 0).toLocaleString(dateLocale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customerName.trim().length < 2 || !bookingUid.trim()) return;
    submitMutation.mutate({
      bookingUid: bookingUid.trim(),
      ...(teamSlug ? { teamSlug } : { username }),
      ...(selectedStaffId ? { staffUserId: selectedStaffId } : {}),
      rating,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      comment: comment.trim() || undefined,
    });
  };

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
          <div className="grid grid-cols-[auto_1fr] items-center gap-5 rounded-xl border border-border bg-card/70 p-4">
            <div className="text-center">
              <p className="type-title-1 font-semibold text-foreground tnum">{formattedAvg}</p>
              <div className="mt-1 flex items-center justify-center gap-0.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <StarIcon
                    key={star}
                    className={`size-3.5 ${
                      star <= Math.round(data.averageRating)
                        ? "fill-amber-400 text-amber-400"
                        : "text-muted-foreground/40"
                    }`}
                  />
                ))}
              </div>
              <p className="mt-1 text-muted-foreground text-xs tnum">
                {t("verified_bookings_count", { count: data.totalCount })}
              </p>
            </div>
            <div className="grid gap-1.5">
              {([5, 4, 3, 2, 1] as const).map((star) => {
                const count = data.distribution[star] ?? 0;
                const pct = data.totalCount > 0 ? Math.round((count / data.totalCount) * 100) : 0;
                return (
                  <div key={star} className="flex items-center gap-2 text-xs">
                    <span className="w-3 text-right font-mono text-muted-foreground tnum">{star}</span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="w-6 text-right font-mono text-muted-foreground tnum">{count}</span>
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
              className={`tactile shrink-0 rounded-full border px-3 py-1 text-xs transition-colors ${
                selectedStaffId === null
                  ? "border-foreground bg-foreground font-medium text-background"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}>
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
                  className={`tactile shrink-0 rounded-full border px-3 py-1 text-xs tnum transition-colors ${
                    active
                      ? "border-foreground bg-foreground font-medium text-background"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}>
                  {s.name} ({s.averageRating.toLocaleString(dateLocale, { minimumFractionDigits: 1 })})
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="flex items-center justify-between">
          <span className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
            {t("reviews_list_heading")}
          </span>
          <button
            type="button"
            onClick={() => setShowWriteForm((v) => !v)}
            className="tactile inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 font-medium text-foreground text-xs hover:bg-muted/60">
            <MessageSquarePlusIcon className="size-3.5" />
            {showWriteForm ? t("cancel") : t("write_review_cta")}
          </button>
        </div>

        {showWriteForm ? (
          <form onSubmit={handleSubmit} className="grid gap-3 rounded-xl border border-border bg-card/80 p-4">
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="tactile p-1"
                  aria-label={`${star} / 5`}>
                  <StarIcon
                    className={`size-5 ${
                      star <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"
                    }`}
                  />
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              value={bookingUid}
              onChange={(e) => setBookingUid(e.target.value)}
              placeholder={t("booking_uid_placeholder", { defaultValue: "Randevu kodu" })}
              className="h-9 rounded-lg border border-border bg-background px-3 text-foreground text-sm outline-none focus:border-foreground"
            />
            <input
              type="text"
              required
              minLength={2}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder={t("your_name")}
              className="h-9 rounded-lg border border-border bg-background px-3 text-foreground text-sm outline-none focus:border-foreground"
            />
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder={t("phone_number_optional")}
              className="h-9 rounded-lg border border-border bg-background px-3 text-foreground text-sm outline-none focus:border-foreground"
            />
            <textarea
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={t("review_comment_placeholder")}
              className="rounded-lg border border-border bg-background p-3 text-foreground text-sm outline-none focus:border-foreground"
            />
            <button
              type="submit"
              disabled={submitMutation.isPending || customerName.trim().length < 2 || !bookingUid.trim()}
              className="tactile h-9 rounded-lg bg-foreground px-4 font-medium text-background text-sm disabled:opacity-50">
              {t("submit_review")}
            </button>
          </form>
        ) : null}

        <div className="grid gap-3">
          {data?.reviews.map((review) => (
            <article key={review.id} className="grid gap-2 rounded-xl border border-border bg-card/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <StarIcon
                      key={star}
                      className={`size-3.5 ${
                        star <= review.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
                      }`}
                    />
                  ))}
                </div>
                <time className="text-muted-foreground text-xs tnum">
                  {new Date(review.createdAt).toLocaleDateString(dateLocale, {
                    day: "numeric",
                    month: "long",
                  })}
                </time>
              </div>
              {review.comment ? (
                <p className="type-callout leading-relaxed text-foreground/95">{review.comment}</p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground text-xs">
                <span className="font-medium text-foreground/85">{review.customerName}</span>
                {review.staffName || review.serviceTitle ? (
                  <span>{[review.staffName, review.serviceTitle].filter(Boolean).join(" · ")}</span>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </div>
    </FluidSheet>
  );
}
