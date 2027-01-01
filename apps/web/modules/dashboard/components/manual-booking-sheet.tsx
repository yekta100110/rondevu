"use client";

import { Button } from "@coss/ui/components/button";
import { CheckIcon, SearchIcon, SparklesIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import {
  calculateLoyaltyDiscount,
  isEventTypeEligibleForLoyalty,
} from "@rondevu/features/dashboard-home/lib/customerCrmMath";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { trpc } from "@rondevu/trpc/react";
import { FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

interface ManualBookingSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDateKey: string;
  defaultStartTime?: string | null;
  defaultStaffUserId?: number | null;
  staffOptions?: Array<{ userId: number; name: string }>;
}

function defaultStartTimeHHMM(): string {
  const now = new Date();
  const minutes = now.getMinutes();
  const roundedMin = minutes < 30 ? 30 : 0;
  const hour = (now.getHours() + (minutes < 30 ? 0 : 1)) % 24;
  return `${String(hour).padStart(2, "0")}:${String(roundedMin).padStart(2, "0")}`;
}

export function ManualBookingSheet({
  open,
  onOpenChange,
  defaultDateKey,
  defaultStartTime,
  defaultStaffUserId,
  staffOptions,
}: ManualBookingSheetProps) {
  const { t } = useLocale();
  const utils = trpc.useUtils();

  const { data: options, isLoading } = trpc.viewer.dashboardHome.listManualBookingOptions.useQuery(
    undefined,
    { enabled: open, staleTime: 30_000 }
  );

  const [eventTypeId, setEventTypeId] = useState<number | null>(null);
  const [staffUserId, setStaffUserId] = useState<number | null>(defaultStaffUserId ?? null);
  const [dateKey, setDateKey] = useState(defaultDateKey);
  const [startTimeHHMM, setStartTimeHHMM] = useState(defaultStartTimeHHMM);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [note, setNote] = useState("");
  const [applyLoyaltyDiscount, setApplyLoyaltyDiscount] = useState(true);

  useEffect(() => {
    if (!open) return;
    setDateKey(defaultDateKey);
    setStartTimeHHMM(defaultStartTime || defaultStartTimeHHMM());
    if (defaultStaffUserId !== undefined && defaultStaffUserId !== null) {
      setStaffUserId(defaultStaffUserId);
    } else if (staffOptions && staffOptions.length > 0) {
      setStaffUserId((prev) =>
        prev && staffOptions.some((s) => s.userId === prev) ? prev : staffOptions[0].userId
      );
    } else {
      setStaffUserId(null);
    }
  }, [open, defaultDateKey, defaultStartTime, defaultStaffUserId, staffOptions]);

  useEffect(() => {
    if (options?.services.length && eventTypeId === null) {
      setEventTypeId(options.services[0].id);
    }
  }, [options?.services, eventTypeId]);

  const createMutation = trpc.viewer.dashboardHome.createManualBooking.useMutation({
    onSuccess: (res) => {
      triggerHaptic("success");
      showToast(
        res.appliedLoyalty
          ? t("dash_manual_booking_created_with_loyalty", {
              amount: formatLira(res.appliedLoyalty.discountAmount),
            })
          : t("dash_manual_booking_created"),
        "success"
      );
      setSelectedCustomerId(null);
      setCustomerSearch("");
      setCustomerName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setNote("");
      onOpenChange(false);
      void Promise.all([
        utils.viewer.dashboardHome.get.invalidate(),
        utils.viewer.dashboardHome.listCustomers.invalidate(),
        utils.viewer.voiceConfirmation.invalidate(),
      ]);
    },
    onError: (err) => {
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const matchingCustomers = useMemo(() => {
    const list = options?.customers ?? [];
    const q = customerSearch.trim().toLowerCase();
    if (!q) return list.slice(0, 6);
    const qDigits = q.replace(/\D/g, "");
    return list
      .filter((c) => {
        if (c.name.toLowerCase().includes(q)) return true;
        if (
          c.phone &&
          (c.phone.toLowerCase().includes(q) ||
            (qDigits.length >= 3 && c.phone.replace(/\D/g, "").includes(qDigits)))
        ) {
          return true;
        }
        if (c.email && !isSmsCalEmail(c.email) && c.email.toLowerCase().includes(q)) return true;
        return false;
      })
      .slice(0, 6);
  }, [options?.customers, customerSearch]);

  const selectedService = useMemo(
    () => (options?.services ?? []).find((s) => s.id === eventTypeId) ?? null,
    [options?.services, eventTypeId]
  );

  const selectedCustomer = useMemo(
    () => (options?.customers ?? []).find((c) => c.id === selectedCustomerId) ?? null,
    [options?.customers, selectedCustomerId]
  );

  const loyaltyPreview = useMemo(() => {
    if (!options?.loyaltySettings || !selectedService || !selectedCustomer?.isLoyaltyRewardReady) return null;
    if (!isEventTypeEligibleForLoyalty(selectedService.id, options.loyaltySettings)) return null;
    if (!selectedService.price || selectedService.price <= 0) return null;
    return calculateLoyaltyDiscount(selectedService.price, options.loyaltySettings);
  }, [options?.loyaltySettings, selectedService, selectedCustomer]);

  const canSubmit =
    Boolean(eventTypeId) &&
    Boolean(dateKey) &&
    Boolean(startTimeHHMM) &&
    customerName.trim().length > 0 &&
    (customerPhone.trim().length > 0 || customerEmail.trim().length > 0) &&
    !createMutation.isPending;

  return (
    <FluidSheet
      open={open}
      onOpenChange={onOpenChange}
      side="right"
      title={t("dash_manual_booking_title")}
      description={t("dash_manual_booking_desc")}
      closeLabel={t("close")}>
      {isLoading ? (
        <div className="grid gap-3 pt-2">
          <div className="h-10 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-10 animate-pulse rounded-xl bg-muted/50" />
          <div className="h-24 animate-pulse rounded-xl bg-muted/50" />
        </div>
      ) : (options?.services.length ?? 0) === 0 ? (
        <div className="grid gap-3 rounded-xl border border-border bg-muted/20 p-4 text-center">
          <p className="font-medium text-sm">{t("dash_manual_booking_no_services_title")}</p>
          <p className="type-caption text-muted-foreground">{t("dash_manual_booking_no_services_desc")}</p>
          <div className="flex justify-center">
            <Button size="sm" variant="outline" render={<Link href="/event-types" />}>
              {t("dash_edit_services")}
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="grid gap-4 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (!canSubmit || !eventTypeId) return;
            createMutation.mutate({
              eventTypeId,
              dateKey,
              startTimeHHMM,
              customerName: customerName.trim(),
              customerPhone: customerPhone.trim() || null,
              customerEmail: customerEmail.trim() || null,
              note: note.trim() || null,
              applyLoyaltyDiscount,
              ...(staffOptions && staffOptions.length > 0 && staffUserId ? { staffUserId } : {}),
            });
          }}>
          {/* 1. Service */}
          <div className="grid gap-1.5">
            <label htmlFor="manual-service" className="type-caption font-medium">
              {t("dash_manual_booking_service")}
            </label>
            <select
              id="manual-service"
              value={eventTypeId ?? ""}
              onChange={(e) => setEventTypeId(Number(e.target.value) || null)}
              className="h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
              {(options?.services ?? []).map((svc) => (
                <option key={svc.id} value={svc.id}>
                  {svc.title} ({svc.length} dk{svc.price !== null ? ` · ${formatLira(svc.price)}` : ""})
                </option>
              ))}
            </select>
          </div>

          {/* 1b. Staff Picker (team mode) */}
          {staffOptions && staffOptions.length > 0 && (
            <div className="grid gap-1.5">
              <label htmlFor="manual-staff" className="type-caption font-medium">
                {t("dash_manual_booking_staff")}
              </label>
              <select
                id="manual-staff"
                value={staffUserId ?? ""}
                onChange={(e) => setStaffUserId(Number(e.target.value) || null)}
                className="h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                {staffOptions.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 2. Date & Time */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="grid gap-1.5">
              <label htmlFor="manual-date" className="type-caption font-medium">
                {t("dash_manual_booking_date")}
              </label>
              <input
                id="manual-date"
                type="date"
                required
                value={dateKey}
                onChange={(e) => setDateKey(e.target.value)}
                className="tnum h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="manual-time" className="type-caption font-medium">
                {t("dash_manual_booking_time")}
              </label>
              <input
                id="manual-time"
                type="time"
                required
                value={startTimeHHMM}
                onChange={(e) => setStartTimeHHMM(e.target.value)}
                className="tnum h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          {/* 3. Quick Existing Customer Picker */}
          {(options?.customers.length ?? 0) > 0 && (
            <div className="grid gap-1.5">
              <label htmlFor="manual-customer-search" className="type-caption font-medium">
                {t("dash_manual_booking_existing_customer")}
              </label>
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  id="manual-customer-search"
                  type="search"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder={t("dash_manual_booking_customer_search_placeholder")}
                  className="h-8 w-full rounded-xl border border-border bg-background pr-3 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              {matchingCustomers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  {matchingCustomers.map((c) => {
                    const active = selectedCustomerId === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic("selection");
                          setSelectedCustomerId(c.id);
                          setCustomerName(c.name);
                          setCustomerPhone(c.phone ?? "");
                          setCustomerEmail(c.email && !isSmsCalEmail(c.email) ? c.email : "");
                        }}
                        className={cn(
                          "tactile inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                          active
                            ? "border-foreground bg-foreground text-background"
                            : "border-border bg-muted/30 text-foreground hover:bg-muted/60"
                        )}>
                        <span className="truncate font-medium">{c.name}</span>
                        {c.isLoyaltyRewardReady && (
                          <SparklesIcon className="size-3 shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. Customer Details */}
          <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/15 p-3">
            <div className="grid gap-1.5">
              <label htmlFor="manual-name" className="type-caption font-medium">
                {t("dash_manual_booking_customer_name")}
              </label>
              <input
                id="manual-name"
                type="text"
                required
                maxLength={120}
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setSelectedCustomerId(null);
                }}
                placeholder={t("dash_manual_booking_customer_name_placeholder")}
                className="h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="manual-phone" className="type-caption font-medium">
                {t("dash_manual_booking_customer_phone")}
              </label>
              <input
                id="manual-phone"
                type="tel"
                maxLength={40}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="05XX XXX XX XX"
                className="tnum h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="grid gap-1.5">
              <label htmlFor="manual-email" className="type-caption font-medium">
                {t("dash_manual_booking_customer_email")}
              </label>
              <input
                id="manual-email"
                type="email"
                maxLength={160}
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="ornek@alanadi.com"
                className="h-9 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          {/* 5. Loyalty Discount Preview */}
          {loyaltyPreview && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-foreground/25 bg-foreground/[0.04] p-3">
              <input
                type="checkbox"
                checked={applyLoyaltyDiscount}
                onChange={(e) => setApplyLoyaltyDiscount(e.target.checked)}
                className="mt-0.5 size-4 rounded border-border accent-foreground"
              />
              <div className="min-w-0 flex-1 text-xs">
                <p className="font-medium text-foreground">{loyaltyPreview.rewardTitle}</p>
                <p className="tnum mt-0.5 text-muted-foreground">
                  {formatLira(loyaltyPreview.originalAmount)} →{" "}
                  <span className="font-semibold text-foreground">
                    {formatLira(loyaltyPreview.netAmount)}
                  </span>{" "}
                  (-{formatLira(loyaltyPreview.discountAmount)})
                </p>
              </div>
            </label>
          )}

          {/* 6. Note */}
          <div className="grid gap-1.5">
            <label htmlFor="manual-note" className="type-caption font-medium">
              {t("dash_manual_booking_note")}
            </label>
            <textarea
              id="manual-note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("dash_manual_booking_note_placeholder")}
              className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
            <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              {t("cancel")}
            </Button>
            <Button type="submit" size="sm" disabled={!canSubmit}>
              {createMutation.isPending ? (
                t("saving")
              ) : (
                <>
                  <CheckIcon className="size-3.5" />
                  {t("dash_manual_booking_submit")}
                </>
              )}
            </Button>
          </div>
        </form>
      )}
    </FluidSheet>
  );
}
