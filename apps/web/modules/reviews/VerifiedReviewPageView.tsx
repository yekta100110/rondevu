"use client";

import { Button } from "@coss/ui/components/button";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import {
  CalendarIcon,
  CheckCircle2Icon,
  ClockIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  StarIcon,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";

interface VerifiedReviewPageViewProps {
  token: string;
}

export function VerifiedReviewPageView({ token }: VerifiedReviewPageViewProps) {
  const { t, i18n } = useLocale();
  const dateLocale = i18n.language === "en" ? "en-GB" : "tr-TR";

  const contextQuery = trpc.viewer.public.getReviewLinkContext.useQuery(
    { reviewToken: token },
    {
      enabled: Boolean(token),
      retry: false,
    }
  );

  const [rating, setRating] = useState(5);
  const [customerName, setCustomerName] = useState("");
  const [comment, setComment] = useState("");
  const [submittedMode, setSubmittedMode] = useState<"PUBLIC_REVIEW" | "INTERNAL_FEEDBACK" | null>(null);

  useEffect(() => {
    if (contextQuery.data?.status === "ready" && contextQuery.data.customerName && !customerName) {
      setCustomerName(contextQuery.data.customerName);
    }
  }, [contextQuery.data, customerName]);

  const submitMutation = trpc.viewer.public.submitPublicReview.useMutation({
    onSuccess: (res) => {
      triggerHaptic("success");
      setSubmittedMode(res.mode);
      showToast(
        res.mode === "PUBLIC_REVIEW" ? t("review_submitted_public") : t("review_submitted_feedback"),
        "success"
      );
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const data = contextQuery.data;

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString(dateLocale, {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitMutation.isPending) return;
    submitMutation.mutate({
      reviewToken: token,
      rating,
      customerName: customerName.trim().length >= 2 ? customerName.trim() : undefined,
      comment: comment.trim() || undefined,
    });
  };

  return (
    <div className="min-h-screen bg-background px-4 py-10 sm:py-16">
      <main className="mx-auto flex w-full max-w-md flex-col gap-6">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold tracking-tight text-foreground">rOndevu</span>
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheckIcon className="size-3.5 text-foreground/75" aria-hidden="true" />
            {t("verified_review_badge")}
          </span>
        </div>

        <section className="surface-card rounded-2xl border border-border bg-card p-6 shadow-xs">
          {contextQuery.isLoading ? (
            <div className="grid gap-4" data-testid="verified-review-loading">
              <div className="h-6 w-2/3 animate-pulse rounded-lg bg-muted/60" />
              <div className="h-4 w-1/2 animate-pulse rounded-lg bg-muted/50" />
              <div className="h-28 animate-pulse rounded-xl bg-muted/40" />
            </div>
          ) : contextQuery.isError || !data || data.status === "invalid_token" ? (
            <div className="grid justify-items-center gap-3 py-6 text-center" data-testid="verified-review-invalid">
              <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                <ShieldAlertIcon className="size-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <h1 className="type-title-3 text-foreground">{t("review_link_invalid_title")}</h1>
              <p className="type-footnote max-w-[34ch] text-muted-foreground">
                {data?.status === "invalid_token" && data.reason === "expired"
                  ? t("review_link_expired_desc")
                  : t("review_link_invalid_desc")}
              </p>
            </div>
          ) : submittedMode || data.status === "already_submitted" ? (
            <div className="grid justify-items-center gap-3 py-6 text-center" data-testid="verified-review-submitted">
              <div className="flex size-11 items-center justify-center rounded-full bg-foreground text-background">
                <CheckCircle2Icon className="size-5" aria-hidden="true" />
              </div>
              <h1 className="type-title-3 text-foreground">{t("review_already_submitted_title")}</h1>
              <p className="type-footnote max-w-[34ch] text-muted-foreground">
                {submittedMode === "INTERNAL_FEEDBACK"
                  ? t("review_submitted_feedback")
                  : submittedMode === "PUBLIC_REVIEW"
                    ? t("review_submitted_public")
                    : t("review_already_submitted_desc")}
              </p>
              <div className="mt-2 rounded-xl border border-border/60 bg-muted/30 px-4 py-2.5 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{data.businessName}</span>
                {data.serviceTitle ? ` · ${data.serviceTitle}` : ""}
              </div>
            </div>
          ) : data.status === "not_eligible" ? (
            <div className="grid justify-items-center gap-3 py-6 text-center" data-testid="verified-review-ineligible">
              <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                <ShieldAlertIcon className="size-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <h1 className="type-title-3 text-foreground">{t("review_link_ineligible_title")}</h1>
              <p className="type-footnote max-w-[34ch] text-muted-foreground">
                {t("review_link_ineligible_desc")}
              </p>
            </div>
          ) : data.status === "too_early" ? (
            <div className="grid justify-items-center gap-3 py-6 text-center" data-testid="verified-review-too-early">
              <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                <ClockIcon className="size-5 text-muted-foreground" aria-hidden="true" />
              </div>
              <h1 className="type-title-3 text-foreground">{t("review_link_too_early_title")}</h1>
              <p className="type-footnote max-w-[36ch] text-muted-foreground">
                {t("review_link_too_early_desc")}
              </p>
              <div className="mt-2 grid gap-1 rounded-xl border border-border/60 bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{data.businessName}</span>
                <span>{[data.serviceTitle, data.staffName].filter(Boolean).join(" · ")}</span>
                <span className="tnum inline-flex items-center justify-center gap-1 text-muted-foreground">
                  <CalendarIcon className="size-3.5" aria-hidden="true" />
                  {formatDate(data.startTime)}
                </span>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="grid gap-5" data-testid="verified-review-form">
              <div className="grid gap-1 border-b border-border/60 pb-4">
                <h1 className="type-title-3 text-foreground">{data.businessName}</h1>
                <p className="type-footnote text-muted-foreground">
                  {[data.serviceTitle, data.staffName].filter(Boolean).join(" · ")}
                </p>
                <p className="type-caption tnum mt-1 inline-flex items-center gap-1.5 text-muted-foreground">
                  <CalendarIcon className="size-3.5" aria-hidden="true" />
                  {formatDate(data.startTime)}
                </p>
              </div>

              <div className="grid gap-2">
                <label className="type-caption font-medium text-foreground">
                  {t("review_rate_experience")}
                </label>
                <div
                  className="flex items-center gap-1"
                  role="radiogroup"
                  aria-label={t("feedback_filter_rating")}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      role="radio"
                      aria-checked={rating === star}
                      onClick={() => {
                        triggerHaptic("selection");
                        setRating(star);
                      }}
                      className="tactile inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl hover:bg-muted/60"
                      aria-label={`${star} / 5`}>
                      <StarIcon
                        className={cn(
                          "size-6 transition-colors",
                          star <= rating ? "fill-foreground text-foreground" : "text-muted-foreground/30"
                        )}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="review-customer-name" className="type-caption font-medium text-foreground">
                  {t("your_name")}
                </label>
                <input
                  id="review-customer-name"
                  type="text"
                  minLength={2}
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={t("your_name")}
                  className="h-10 rounded-xl border border-border bg-background px-3 text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="review-comment" className="type-caption font-medium text-foreground">
                  {t("review_comment_label")}
                </label>
                <textarea
                  id="review-comment"
                  rows={4}
                  maxLength={500}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={t("review_comment_placeholder")}
                  className="rounded-xl border border-border bg-background p-3 text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
                />
                <span className="type-micro tnum text-right text-muted-foreground">
                  {comment.length} / 500
                </span>
              </div>

              <Button type="submit" size="sm" disabled={submitMutation.isPending}>
                {submitMutation.isPending ? t("loading") : t("submit_review")}
              </Button>
            </form>
          )}
        </section>

        <p className="text-center text-muted-foreground text-xs">{t("book_built_with")}</p>
      </main>
      <Toaster position="top-center" />
    </div>
  );
}
