"use client";

import { Button } from "@coss/ui/components/button";
import { Spinner } from "@coss/ui/components/spinner";
import { cn } from "@coss/ui/lib/utils";
import { BRAND_BUTTON_CLASS, BRAND_SCOPE_CLASS } from "@rondevu/features/bookings/components/brandScope";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { WaitlistOfferStatus } from "@rondevu/prisma/enums";
import { trpc } from "@rondevu/trpc/react";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { domMax, LazyMotion, m } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Toaster } from "sonner";
import { formatCountdownMmSs, formatSlotDateRangeLabel } from "../lib/waitlistFormatters";

interface WaitlistOfferViewProps {
  token: string;
}

export function WaitlistOfferView({ token }: WaitlistOfferViewProps) {
  const { t, i18n } = useLocale();
  const locale = i18n.language || "tr";
  const { reducedMotion } = useAccessibilityPrefs();

  const offerQuery = trpc.viewer.waitlist.getOfferDetails.useQuery(
    { token },
    {
      enabled: Boolean(token),
      retry: false,
      refetchOnWindowFocus: true,
    }
  );

  const respondMutation = trpc.viewer.waitlist.respondToOffer.useMutation();
  const leaveMutation = trpc.viewer.waitlist.cancelEntryByToken.useMutation();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localOutcome, setLocalOutcome] = useState<
    null | { kind: "confirmed"; bookingUid: string | null } | { kind: "declined" } | { kind: "left" }
  >(null);

  const offer = offerQuery.data ?? null;

  useEffect(() => {
    if (!offer || !offer.canRespond || localOutcome) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [offer, localOutcome]);

  const remainingMs = useMemo(() => {
    if (!offer) return 0;
    return Math.max(0, new Date(offer.expiresAt).getTime() - nowMs);
  }, [offer, nowMs]);

  const totalDurationMs = useMemo(() => {
    if (!offer?.sentAt) return 10 * 60 * 1000;
    const diff = new Date(offer.expiresAt).getTime() - new Date(offer.sentAt).getTime();
    return diff > 0 ? diff : 10 * 60 * 1000;
  }, [offer]);

  const progressRatio = Math.max(0, Math.min(1, remainingMs / totalDurationMs));
  const isFinalTwoMinutes = remainingMs > 0 && remainingMs <= 120_000;
  const remainingWholeMinutes = Math.ceil(remainingMs / 60_000);

  const handleRespond = async (action: "accept" | "decline") => {
    try {
      const res = await respondMutation.mutateAsync({ token, action });
      if (res.status === WaitlistOfferStatus.CONFIRMED) {
        triggerHaptic("success");
        setLocalOutcome({ kind: "confirmed", bookingUid: res.bookingUid ?? null });
      } else if (res.status === WaitlistOfferStatus.DECLINED) {
        triggerHaptic("warning");
        setLocalOutcome({ kind: "declined" });
      } else {
        await offerQuery.refetch();
      }
    } catch (err) {
      triggerHaptic("error");
      showToast(err instanceof Error ? err.message : t("waitlist_network_error"), "error");
      await offerQuery.refetch();
    }
  };

  const handleLeaveWaitlist = async () => {
    const entryToken = offer?.entryPublicToken;
    if (!entryToken) return;
    try {
      await leaveMutation.mutateAsync({ token: entryToken });
      triggerHaptic("selection");
      setLocalOutcome({ kind: "left" });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("waitlist_network_error"), "error");
    }
  };

  const effectiveExpired = Boolean(offer && (offer.isExpired || remainingMs <= 0));
  const slotLabels = offer
    ? formatSlotDateRangeLabel(offer.startTime, offer.endTime, offer.timeZone, locale)
    : null;

  return (
    <LazyMotion features={domMax} strict>
      <div className={cn("min-h-[100dvh] bg-background text-foreground antialiased", BRAND_SCOPE_CLASS)}>
        <main className="mx-auto flex min-h-[100dvh] max-w-[440px] flex-col justify-between px-4 py-6">
          {/* 1. Compact Business Identity Strip */}
          <header className="flex h-11 items-center gap-2.5">
            {offer && (
              <>
                <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/[0.08] text-xs font-semibold text-foreground">
                  {offer.businessName.slice(0, 2).toUpperCase()}
                </div>
                <span className="type-callout truncate font-semibold text-foreground">
                  {offer.businessName}
                </span>
              </>
            )}
          </header>

          {/* 2. Center Focused Stage */}
          <div className="my-auto py-6">
            {offerQuery.isLoading ? (
              <div className="surface-elevated grid justify-items-center gap-3 rounded-2xl p-8">
                <Spinner className="size-6" />
              </div>
            ) : offerQuery.isError || !offer ? (
              <div className="surface-elevated grid gap-4 rounded-2xl p-6 text-center">
                <h1 className="type-title-3 font-semibold text-foreground">{t("offer_invalid_title")}</h1>
                <p className="type-callout text-muted-foreground">{t("offer_invalid_subtitle")}</p>
                <Link
                  href="/"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-border px-4 text-sm font-medium text-foreground">
                  {t("offer_browse_available")}
                </Link>
              </div>
            ) : localOutcome?.kind === "confirmed" || offer.status === WaitlistOfferStatus.CONFIRMED ? (
              <m.div
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                className="grid gap-5">
                <div className="flex flex-col items-center gap-3 text-center">
                  <svg
                    className="size-14 text-emerald-500"
                    viewBox="0 0 48 48"
                    fill="none"
                    aria-hidden="true">
                    <m.circle
                      cx="24"
                      cy="24"
                      r="21"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: reducedMotion ? 0.01 : 0.45 }}
                    />
                    <m.path
                      d="M15 24.5L21 30.5L33.5 18"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ delay: reducedMotion ? 0 : 0.2, duration: reducedMotion ? 0.01 : 0.3 }}
                    />
                  </svg>
                  <h1 className="type-title-2 font-semibold text-foreground">
                    {localOutcome?.kind === "confirmed"
                      ? t("offer_confirmed_title")
                      : t("offer_already_accepted_title")}
                  </h1>
                  <p className="type-callout text-muted-foreground">{t("offer_confirmed_subtitle")}</p>
                </div>

                {slotLabels && (
                  <div className="surface-elevated grid gap-3 rounded-2xl p-5">
                    <p className="type-title-3 tnum font-semibold text-foreground">{slotLabels.fullLabel}</p>
                    <div className="grid divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                      <div className="flex items-baseline justify-between gap-4 py-2.5">
                        <span className="type-caption text-muted-foreground">
                          {t("waitlist_service_label")}
                        </span>
                        <span className="type-callout text-right font-medium text-foreground">
                          {offer.serviceTitle}
                        </span>
                      </div>
                      {offer.staffName && (
                        <div className="flex items-baseline justify-between gap-4 py-2.5">
                          <span className="type-caption text-muted-foreground">
                            {t("waitlist_staff_label")}
                          </span>
                          <span className="type-callout text-right font-medium text-foreground">
                            {offer.staffName}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {(localOutcome?.kind === "confirmed" ? localOutcome.bookingUid : offer.bookingUid) && (
                  <Link
                    href={`/booking/${localOutcome?.kind === "confirmed" ? localOutcome.bookingUid : offer.bookingUid}`}
                    className={cn(
                      "inline-flex min-h-[48px] w-full items-center justify-center rounded-xl border border-transparent px-4 text-sm font-medium",
                      BRAND_BUTTON_CLASS
                    )}>
                    {t("offer_view_booking")}
                  </Link>
                )}
              </m.div>
            ) : localOutcome?.kind === "left" ? (
              <div className="surface-elevated grid gap-3 rounded-2xl p-6 text-center">
                <h1 className="type-title-3 font-semibold text-foreground">
                  {t("offer_left_waitlist_title")}
                </h1>
                <p className="type-callout text-muted-foreground">{t("offer_left_waitlist_subtitle")}</p>
              </div>
            ) : localOutcome?.kind === "declined" || offer.status === WaitlistOfferStatus.DECLINED ? (
              <div className="surface-elevated grid gap-4 rounded-2xl p-6 text-center">
                <h1 className="type-title-3 font-semibold text-foreground">{t("offer_passed_title")}</h1>
                <p className="type-callout text-muted-foreground">{t("offer_passed_subtitle")}</p>
                {offer.entryPublicToken && (
                  <button
                    type="button"
                    disabled={leaveMutation.isPending}
                    onClick={() => void handleLeaveWaitlist()}
                    className="mx-auto text-xs font-medium text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground">
                    {t("offer_leave_waitlist")}
                  </button>
                )}
              </div>
            ) : effectiveExpired || offer.status === WaitlistOfferStatus.EXPIRED ? (
              <div className="surface-elevated grid gap-4 rounded-2xl p-6 text-center">
                <h1 className="type-title-3 font-semibold text-foreground">{t("offer_expired_title")}</h1>
                <p className="type-callout text-muted-foreground">{t("offer_expired_subtitle")}</p>
              </div>
            ) : offer.status !== WaitlistOfferStatus.PENDING ? (
              <div className="surface-elevated grid gap-4 rounded-2xl p-6 text-center">
                <h1 className="type-title-3 font-semibold text-foreground">{t("offer_claimed_title")}</h1>
                <p className="type-callout text-muted-foreground">{t("offer_claimed_subtitle")}</p>
              </div>
            ) : (
              <div className="grid gap-6">
                {/* Live Countdown Block */}
                <section className="grid gap-2 text-center">
                  <p className="type-caption font-medium text-muted-foreground">
                    {t("offer_reserved_label")}
                  </p>
                  <p className="type-kpi tnum text-foreground">
                    {t("offer_time_remaining", { time: formatCountdownMmSs(remainingMs) })}
                  </p>
                  <span className="sr-only" aria-live="polite">
                    {remainingWholeMinutes > 0
                      ? t("offer_time_remaining", { time: `${remainingWholeMinutes} dk` })
                      : t("offer_expired_title")}
                  </span>
                  <div className="mx-auto h-[3px] w-full max-w-[260px] overflow-hidden rounded-full bg-border">
                    <div
                      className={cn(
                        "h-full rounded-full transition-[width,background-color] duration-500",
                        isFinalTwoMinutes ? "bg-amber-500" : "bg-[var(--brand)]"
                      )}
                      style={{ width: `${Math.round(progressRatio * 100)}%` }}
                    />
                  </div>
                  <p className="type-footnote text-muted-foreground">{t("offer_timeout_hint")}</p>
                </section>

                {/* Slot Ticket Card */}
                {slotLabels && (
                  <section className="surface-elevated grid gap-3 rounded-2xl p-5">
                    <h1 className="type-title-2 tnum font-semibold text-foreground">
                      {slotLabels.fullLabel}
                    </h1>
                    <div className="grid divide-y divide-[var(--hairline)] border-t border-[var(--hairline)]">
                      <div className="flex items-baseline justify-between gap-4 py-3">
                        <span className="type-caption text-muted-foreground">
                          {t("waitlist_service_label")}
                        </span>
                        <span className="type-callout text-right font-medium text-foreground">
                          {offer.serviceTitle}
                        </span>
                      </div>
                      {offer.staffName && (
                        <div className="flex items-baseline justify-between gap-4 py-3">
                          <span className="type-caption text-muted-foreground">
                            {t("waitlist_staff_label")}
                          </span>
                          <span className="type-callout text-right font-medium text-foreground">
                            {offer.staffName}
                          </span>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* One-Tap Decision Pair */}
                <div className="grid gap-2.5">
                  <Button
                    type="button"
                    onClick={() => void handleRespond("accept")}
                    disabled={respondMutation.isPending}
                    className={cn(
                      "tactile min-h-[52px] w-full border-transparent text-base",
                      BRAND_BUTTON_CLASS
                    )}>
                    {respondMutation.isPending ? <Spinner className="size-4" /> : t("offer_accept_cta")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleRespond("decline")}
                    disabled={respondMutation.isPending}
                    className="tactile min-h-[44px] w-full">
                    {t("offer_pass_cta")}
                  </Button>
                </div>
              </div>
            )}
          </div>

          <footer className="py-2 text-center">
            <p className="text-muted-foreground text-xs">{t("book_built_with")}</p>
          </footer>
        </main>
        <Toaster position="bottom-center" />
      </div>
    </LazyMotion>
  );
}
