"use client";

import { Button } from "@coss/ui/components/button";
import { MessageCircleIcon, PhoneIcon } from "@coss/ui/icons";
import { CheckCircle2Icon } from "lucide-react";
import type { CustomerBookingNoShowCheckDto } from "@rondevu/features/noShow/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { NoShowDiscountType } from "@rondevu/prisma/enums";
import { trpc } from "@rondevu/trpc/react";
import { useMemo } from "react";

function normalizeLookupPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 10) return null;
  return raw.trim();
}

function normalizeLookupEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.includes("@") || trimmed.length < 5) return null;
  return trimmed;
}

function buildWhatsAppHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const e164 = digits.startsWith("90")
    ? digits
    : digits.startsWith("0")
      ? `9${digits}`
      : digits.length === 10
        ? `90${digits}`
        : digits;
  return `https://wa.me/${e164}`;
}

export function useCustomerNoShowStatus({
  eventTypeId,
  attendeeEmail,
  attendeePhone,
}: {
  eventTypeId?: number | null;
  attendeeEmail?: string | null;
  attendeePhone?: string | null;
}) {
  const cleanPhone = useMemo(() => normalizeLookupPhone(attendeePhone), [attendeePhone]);
  const cleanEmail = useMemo(() => normalizeLookupEmail(attendeeEmail), [attendeeEmail]);
  const enabled = Boolean(eventTypeId && (cleanPhone || cleanEmail));

  const query = trpc.viewer.public.checkCustomerNoShowStatus.useQuery(
    {
      eventTypeId: eventTypeId ?? 0,
      email: cleanEmail,
      phone: cleanPhone,
    },
    {
      enabled,
      staleTime: 30_000,
      retry: false,
    }
  );

  return {
    status: (query.data ?? null) as CustomerBookingNoShowCheckDto | null,
    isLoading: query.isLoading,
  };
}

export function LoyaltyDiscountSummaryStrip({
  status,
  hasCouponApplied,
}: {
  status: CustomerBookingNoShowCheckDto | null;
  hasCouponApplied?: boolean;
}) {
  const { t } = useLocale();
  if (!status || !status.loyalty.enabled || status.restricted) return null;

  const { loyalty } = status;
  const discountLabel =
    loyalty.discountType === NoShowDiscountType.FIXED
      ? `−${formatLira(loyalty.discountValue)}`
      : `−%${loyalty.discountValue}`;

  if (loyalty.eligible && !hasCouponApplied) {
    return (
      <div className="grid gap-1.5 border-t border-border/60 pt-2.5">
        {loyalty.previewDiscount && (
          <div className="flex items-baseline justify-between gap-2">
            <span className="type-caption text-muted-foreground">{t("loyalty_booking_net_label")}</span>
            <span className="flex items-baseline gap-2">
              <span className="tnum text-xs text-muted-foreground line-through">
                {formatLira(loyalty.previewDiscount.originalAmount)}
              </span>
              <span className="tnum font-semibold text-sm text-foreground">
                {formatLira(loyalty.previewDiscount.netAmount)}
              </span>
            </span>
          </div>
        )}
        <div className="flex items-center gap-1.5 type-caption text-foreground">
          <CheckCircle2Icon className="size-3.5 shrink-0 text-foreground" />
          <span>{t("loyalty_booking_applied_banner", { discount: discountLabel })}</span>
        </div>
      </div>
    );
  }

  if (loyalty.consecutiveAttendedCount > 0 && loyalty.remainingToReward > 0) {
    const rewardLabel =
      loyalty.discountType === NoShowDiscountType.FIXED
        ? formatLira(loyalty.discountValue)
        : `%${loyalty.discountValue}`;
    return (
      <p className="type-caption tnum border-t border-border/60 pt-2.5 text-muted-foreground">
        {t("loyalty_booking_progress_hint", {
          current: loyalty.consecutiveAttendedCount,
          target: loyalty.requiredStreak,
          remaining: loyalty.remainingToReward,
          discount: rewardLabel,
        })}
      </p>
    );
  }

  return null;
}

export function CustomerRestrictionCard({
  status,
  businessPhone,
}: {
  status: CustomerBookingNoShowCheckDto | null;
  businessPhone?: string | null;
}) {
  const { t, i18n } = useLocale();
  if (!status?.restricted) return null;

  const formattedDate = status.restrictedUntil
    ? (() => {
        try {
          return new Intl.DateTimeFormat(i18n.language, {
            day: "numeric",
            month: "long",
            year: "numeric",
          }).format(new Date(status.restrictedUntil));
        } catch {
          return status.restrictedUntil.slice(0, 10);
        }
      })()
    : "";

  const cleanBusinessPhone = businessPhone?.trim() || null;

  return (
    <div
      role="status"
      data-testid="customer-restriction-card"
      className="rounded-xl border border-border bg-card p-5">
      <h3 className="type-title-3 text-foreground">{t("noshow_customer_restricted_title")}</h3>
      <p className="type-callout mt-1.5 text-muted-foreground">
        {formattedDate
          ? t("noshow_customer_restricted_desc_with_date", { date: formattedDate })
          : status.restrictionMessage || t("noshow_customer_restricted_desc_generic")}
      </p>
      {cleanBusinessPhone && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            render={<a href={`tel:${cleanBusinessPhone.replace(/\s+/g, "")}`} />}>
            <PhoneIcon className="size-3.5" />
            {t("noshow_contact_call_business")}
          </Button>
          <Button
            size="sm"
            variant="outline"
            render={
              <a href={buildWhatsAppHref(cleanBusinessPhone)} target="_blank" rel="noreferrer noopener" />
            }>
            <MessageCircleIcon className="size-3.5" />
            {t("noshow_contact_whatsapp_business")}
          </Button>
        </div>
      )}
    </div>
  );
}
