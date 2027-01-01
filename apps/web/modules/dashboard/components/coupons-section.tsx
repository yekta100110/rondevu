"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import { PencilIcon, PlusIcon, TagsIcon, Trash2Icon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import { FluidSegmentedControl, FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useState } from "react";
import { SectionCard } from "./primitives";

type CouponItem = RouterOutputs["viewer"]["dashboardHome"]["listCoupons"][number];

interface CouponsSectionProps {
  canViewFinance: boolean;
  canManageFinance: boolean;
}

export function CouponsSection({ canViewFinance, canManageFinance }: CouponsSectionProps) {
  const { t } = useLocale();
  const utils = trpc.useUtils();

  const { data: coupons = [], isPending } = trpc.viewer.dashboardHome.listCoupons.useQuery(undefined, {
    enabled: canViewFinance,
  });

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<CouponItem | null>(null);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "amount">("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [allowRepeatPerCustomer, setAllowRepeatPerCustomer] = useState(false);
  const [maxTotalUses, setMaxTotalUses] = useState("");

  const invalidate = () => {
    void utils.viewer.dashboardHome.listCoupons.invalidate();
  };

  const createMut = trpc.viewer.dashboardHome.createCoupon.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      invalidate();
      showToast(t("coupon_toast_created"), "success");
      setSheetOpen(false);
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const updateMut = trpc.viewer.dashboardHome.updateCoupon.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      invalidate();
      showToast(t("coupon_toast_updated"), "success");
      setSheetOpen(false);
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const deleteMut = trpc.viewer.dashboardHome.deleteCoupon.useMutation({
    onSuccess: () => {
      triggerHaptic("light");
      invalidate();
      showToast(t("coupon_toast_deleted"), "success");
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setDiscountType("percent");
    setDiscountValue("10");
    setExpiresAt("");
    setAllowRepeatPerCustomer(false);
    setMaxTotalUses("");
    setSheetOpen(true);
  };

  const openEdit = (item: CouponItem) => {
    setEditing(item);
    setCode(item.code);
    setDiscountType(item.discountType);
    setDiscountValue(String(item.discountValue));
    setExpiresAt(item.expiresAt ?? "");
    setAllowRepeatPerCustomer(item.allowRepeatPerCustomer);
    setMaxTotalUses(item.maxTotalUses != null ? String(item.maxTotalUses) : "");
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(discountValue);
    if (!code.trim() || !Number.isFinite(numericVal) || numericVal <= 0) return;

    const parsedMaxUses = maxTotalUses.trim() ? Number(maxTotalUses) : null;
    const payload = {
      code: code.trim(),
      discountType,
      discountValue: numericVal,
      expiresAt: expiresAt.trim() || null,
      allowRepeatPerCustomer,
      maxTotalUses:
        parsedMaxUses !== null && Number.isInteger(parsedMaxUses) && parsedMaxUses > 0 ? parsedMaxUses : null,
    };

    if (editing) {
      updateMut.mutate({ couponId: editing.id, ...payload });
    } else {
      createMut.mutate(payload);
    }
  };

  const isMutating = createMut.isPending || updateMut.isPending || deleteMut.isPending;

  return (
    <>
      <SectionCard
        title={t("coupon_section_title")}
        description={t("coupon_section_desc")}
        action={
          canManageFinance ? (
            <Button size="sm" variant="outline" onClick={openCreate}>
              <PlusIcon className="mr-1.5 size-3.5" />
              {t("coupon_add")}
            </Button>
          ) : null
        }>
        {isPending ? (
          <div className="py-6 text-center text-muted-foreground text-sm">{t("loading")}</div>
        ) : coupons.length === 0 ? (
          <PanelEmptyState
            variant="first-use"
            sketch="coupons"
            compact
            title={t("coupon_empty_title")}
            description={t("coupon_empty_desc")}
            primaryAction={
              canManageFinance ? (
                <Button size="sm" onClick={openCreate}>
                  <PlusIcon className="mr-1.5 size-3.5" />
                  {t("coupon_add")}
                </Button>
              ) : undefined
            }
            className="border-0 bg-transparent shadow-none"
          />
        ) : (
          <div className="grid gap-2.5">
            {coupons.map((item) => {
              const valueLabel =
                item.discountType === "percent" ? `%${item.discountValue}` : formatLira(item.discountValue);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "relative flex flex-col overflow-hidden rounded-xl border border-border/80 bg-card sm:flex-row sm:items-stretch",
                    !item.active && "opacity-60"
                  )}>
                  {/* Left Ticket Stub */}
                  <div className="flex shrink-0 items-center justify-between gap-3 bg-muted/30 px-4 py-3 sm:w-28 sm:flex-col sm:justify-center sm:gap-0.5 sm:text-center">
                    <span className="tnum font-semibold text-base tracking-[-0.02em] text-foreground">
                      −{valueLabel}
                    </span>
                    <span className="type-micro text-muted-foreground">
                      {item.active ? t("coupon_status_active") : t("coupon_status_inactive")}
                    </span>
                  </div>

                  {/* Minimal Monochrome SVG Perforated Ticket Notch */}
                  <svg
                    viewBox="0 0 14 72"
                    preserveAspectRatio="none"
                    className="hidden h-auto w-[14px] shrink-0 text-border sm:block"
                    aria-hidden="true">
                    <path
                      d="M0 0 A7 7 0 0 0 14 0"
                      fill="var(--background)"
                      stroke="currentColor"
                      strokeWidth="1"
                    />
                    <line
                      x1="7"
                      y1="10"
                      x2="7"
                      y2="62"
                      stroke="currentColor"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <path
                      d="M0 72 A7 7 0 0 1 14 72"
                      fill="var(--background)"
                      stroke="currentColor"
                      strokeWidth="1"
                    />
                  </svg>

                  {/* Right Coupon Details & Actions */}
                  <div className="flex min-w-0 flex-1 flex-col gap-3 border-t border-dashed border-border/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:border-t-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans antialiased">
                        <span className="font-mono font-semibold text-[13px] text-foreground tracking-[0.06em]">
                          {item.code}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 font-medium text-[12px] leading-[1.35] tracking-[0.005em]",
                            item.active ? "text-foreground" : "text-muted-foreground"
                          )}>
                          <span
                            aria-hidden="true"
                            className={cn(
                              "size-1.5 shrink-0 rounded-full",
                              item.active ? "bg-foreground" : "bg-muted-foreground/45"
                            )}
                          />
                          {item.active ? t("coupon_status_active") : t("coupon_status_inactive")}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-sans text-[12px] text-muted-foreground leading-[1.38] tracking-[0.008em] tabular-nums antialiased">
                        <span className="tabular-nums">
                          {item.maxTotalUses != null
                            ? t("coupon_usage_limited", {
                                used: item.usedCount,
                                max: item.maxTotalUses,
                              })
                            : t("coupon_usage_unlimited", { used: item.usedCount })}
                        </span>
                        <span>
                          {item.allowRepeatPerCustomer ? t("coupon_repeat_allowed") : t("coupon_repeat_single")}
                        </span>
                        {item.expiresAt && (
                          <span className="tabular-nums">
                            {t("coupon_expires_at")}: {item.expiresAt}
                          </span>
                        )}
                      </div>
                    </div>

                    {canManageFinance && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="xs"
                          variant="ghost"
                          disabled={isMutating}
                          onClick={() => updateMut.mutate({ couponId: item.id, active: !item.active })}>
                          {item.active ? t("coupon_deactivate") : t("coupon_activate")}
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t("edit")}
                          onClick={() => openEdit(item)}>
                          <PencilIcon className="size-3.5" />
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          aria-label={t("delete")}
                          disabled={isMutating}
                          onClick={() => deleteMut.mutate({ couponId: item.id })}>
                          <Trash2Icon className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      <FluidSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        side="responsive"
        title={editing ? t("coupon_edit") : t("coupon_add")}
        description={t("coupon_form_desc")}
        closeLabel={t("close")}>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <div className="grid gap-1.5">
            <label className="font-medium text-foreground text-xs">{t("coupon_field_code")}</label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={32}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="YAZ20"
              className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm uppercase outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label className="font-medium text-foreground text-xs">{t("coupon_field_type")}</label>
              <FluidSegmentedControl
                size="sm"
                value={discountType}
                onChange={(v) => setDiscountType(v as "percent" | "amount")}
                options={[
                  { value: "percent", label: "% " + t("coupon_type_percent") },
                  { value: "amount", label: "₺ " + t("coupon_type_amount") },
                ]}
              />
            </div>

            <div className="grid gap-1.5">
              <label className="font-medium text-foreground text-xs">
                {discountType === "percent" ? t("coupon_field_value_pct") : t("coupon_field_value_tl")}
              </label>
              <input
                type="number"
                required
                min="1"
                max={discountType === "percent" ? "100" : undefined}
                step="any"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === "percent" ? "15" : "100"}
                className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label className="font-medium text-foreground text-xs">{t("coupon_field_max_uses")}</label>
              <input
                type="number"
                min="1"
                step="1"
                value={maxTotalUses}
                onChange={(e) => setMaxTotalUses(e.target.value)}
                placeholder={t("coupon_unlimited_placeholder")}
                className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="grid gap-1.5">
              <label className="font-medium text-foreground text-xs">{t("coupon_field_expires_at")}</label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="h-10 rounded-xl border border-border bg-background px-3 font-mono text-foreground text-sm outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/20 p-3">
            <input
              type="checkbox"
              checked={allowRepeatPerCustomer}
              onChange={(e) => setAllowRepeatPerCustomer(e.target.checked)}
              className="mt-0.5 size-4 rounded border-border accent-foreground"
            />
            <span className="grid gap-0.5">
              <span className="font-medium text-foreground text-xs">{t("coupon_field_allow_repeat")}</span>
              <span className="text-muted-foreground text-xs">{t("coupon_field_allow_repeat_desc")}</span>
            </span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={isMutating || !code.trim() || !discountValue}>
              {t("save")}
            </Button>
          </div>
        </form>
      </FluidSheet>
    </>
  );
}
