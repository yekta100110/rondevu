"use client";

import { Badge } from "@coss/ui/components/badge";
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
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/70 px-4 py-8 text-center">
            <TagsIcon className="mb-2 size-6 text-muted-foreground/70" />
            <p className="font-medium text-foreground text-sm">{t("coupon_empty_title")}</p>
            <p className="mt-1 max-w-md text-muted-foreground text-xs">{t("coupon_empty_desc")}</p>
            {canManageFinance && (
              <Button size="sm" variant="outline" className="mt-4" onClick={openCreate}>
                <PlusIcon className="mr-1.5 size-3.5" />
                {t("coupon_add")}
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {coupons.map((item) => {
              const valueLabel =
                item.discountType === "percent" ? `%${item.discountValue}` : formatLira(item.discountValue);
              return (
                <div
                  key={item.id}
                  className={cn(
                    "flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between",
                    !item.active && "opacity-60"
                  )}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 font-mono font-semibold text-foreground text-xs tracking-wide">
                        {item.code}
                      </span>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        -{valueLabel}
                      </Badge>
                      <Badge variant={item.active ? "success" : "secondary"} className="text-[11px]">
                        {item.active ? t("coupon_status_active") : t("coupon_status_inactive")}
                      </Badge>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-muted-foreground text-xs">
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
