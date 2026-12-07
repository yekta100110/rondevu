"use client";

import { TagsIcon, XIcon } from "@coss/ui/icons";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { AppliedCouponMetadata } from "@rondevu/prisma/zod-utils";
import { useState } from "react";

interface CouponCodeInputProps {
  eventTypeId: number;
  hasPrice: boolean;
  attendeeEmail?: string | null;
  attendeePhone?: string | null;
  appliedCoupon: AppliedCouponMetadata | null;
  onApply: (coupon: AppliedCouponMetadata | null) => void;
  className?: string;
}

export function CouponCodeInput({
  eventTypeId,
  hasPrice,
  attendeeEmail,
  attendeePhone,
  appliedCoupon,
  onApply,
  className,
}: CouponCodeInputProps) {
  const { t } = useLocale();
  const [code, setCode] = useState(appliedCoupon?.code ?? "");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!hasPrice) return null;

  const reasonToText = (reason?: string) => {
    switch (reason) {
      case "inactive":
        return t("coupon_error_inactive");
      case "expired":
        return t("coupon_error_expired");
      case "usage_limit_reached":
        return t("coupon_error_limit_reached");
      case "customer_already_used":
        return t("coupon_error_customer_used");
      case "no_price":
        return t("coupon_error_no_price");
      default:
        return t("coupon_error_not_found");
    }
  };

  const handleApply = async () => {
    const trimmed = code.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await fetch("/api/public/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventTypeId,
          code: trimmed,
          attendeeEmail: attendeeEmail || null,
          attendeePhone: attendeePhone || null,
        }),
      });
      const data = (await res.json()) as
        | { valid: true; appliedCoupon: AppliedCouponMetadata }
        | { valid: false; reason?: string };

      if (data.valid && data.appliedCoupon) {
        onApply(data.appliedCoupon);
        setCode(data.appliedCoupon.code);
      } else {
        onApply(null);
        setErrorMessage(reasonToText(!data.valid ? data.reason : undefined));
      }
    } catch {
      setErrorMessage(t("something_went_wrong"));
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = () => {
    onApply(null);
    setCode("");
    setErrorMessage(null);
  };

  return (
    <div className={className}>
      <label className="mb-1.5 flex items-center gap-1.5 font-medium text-foreground text-xs">
        <TagsIcon className="size-3.5 text-muted-foreground" />
        {t("coupon_booker_label")}
      </label>

      {appliedCoupon ? (
        <div className="rounded-xl border border-border bg-muted/30 p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground text-xs">
              <span className="rounded bg-foreground/10 px-1.5 py-0.5 font-mono font-semibold">
                {appliedCoupon.code}
              </span>
              <span className="text-emerald-600 dark:text-emerald-400">{t("coupon_booker_applied")}</span>
            </span>
            <button
              type="button"
              onClick={handleRemove}
              aria-label={t("remove")}
              className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground">
              <XIcon className="size-3.5" />
            </button>
          </div>
          <dl className="mt-2.5 grid grid-cols-[1fr_auto] gap-y-1 border-t border-border/60 pt-2 text-xs">
            <dt className="text-muted-foreground">{t("coupon_original_price")}</dt>
            <dd className="font-mono text-muted-foreground line-through tabular-nums">
              {formatLira(appliedCoupon.originalAmount)}
            </dd>
            <dt className="text-emerald-600 dark:text-emerald-400">{t("coupon_discount_amount")}</dt>
            <dd className="font-mono text-emerald-600 tabular-nums dark:text-emerald-400">
              -{formatLira(appliedCoupon.discountAmount)}
            </dd>
            <dt className="font-semibold text-foreground">{t("coupon_net_payable")}</dt>
            <dd className="font-mono font-semibold text-foreground tabular-nums">
              {formatLira(appliedCoupon.netAmount)}
            </dd>
          </dl>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (errorMessage) setErrorMessage(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleApply();
              }
            }}
            placeholder={t("coupon_booker_placeholder")}
            className="h-9 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 font-mono text-foreground text-xs uppercase outline-none focus:ring-2 focus:ring-[var(--brand,var(--ring))]"
          />
          <button
            type="button"
            disabled={loading || !code.trim()}
            onClick={() => void handleApply()}
            className="h-9 shrink-0 rounded-lg border border-border bg-muted px-3 font-medium text-foreground text-xs transition-colors hover:bg-accent disabled:opacity-50">
            {loading ? t("loading") : t("coupon_booker_apply")}
          </button>
        </div>
      )}

      {errorMessage && <p className="mt-1.5 text-destructive text-xs">{errorMessage}</p>}
    </div>
  );
}
