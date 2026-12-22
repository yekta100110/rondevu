"use client";

import { Button } from "@coss/ui/components/button";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { NoShowDiscountType } from "@rondevu/prisma/enums";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";

interface LoyaltyRestrictionDraft {
  loyaltyEnabled: boolean;
  loyaltyRequiredStreak: number;
  loyaltyDiscountType: NoShowDiscountType;
  loyaltyDiscountValue: number;
  restrictionEnabled: boolean;
  restrictionNoShowThreshold: number;
  restrictionDurationDays: number;
}

const DEFAULT_DRAFT: LoyaltyRestrictionDraft = {
  loyaltyEnabled: false,
  loyaltyRequiredStreak: 5,
  loyaltyDiscountType: NoShowDiscountType.PERCENT,
  loyaltyDiscountValue: 15,
  restrictionEnabled: false,
  restrictionNoShowThreshold: 2,
  restrictionDurationDays: 14,
};

const DURATION_PRESETS = [7, 14, 30] as const;

function formatShortDate(iso: string | null, language: string): string {
  if (!iso) return "";
  try {
    return new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "short",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function getDaysRemaining(iso: string | null): number {
  if (!iso) return 0;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000)));
}

export function LoyaltyRestrictionTab({ canManage }: { canManage: boolean }) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const utils = trpc.useUtils();

  const settingsQuery = trpc.viewer.noShowPolicy.getSettings.useQuery(undefined, {
    staleTime: 30_000,
  });
  const restrictedQuery = trpc.viewer.noShowPolicy.listRestrictedCustomers.useQuery(
    { includeLiftedOrExpired: false },
    { staleTime: 30_000 }
  );

  const [draft, setDraft] = useState<LoyaltyRestrictionDraft>(DEFAULT_DRAFT);
  const [savedSnapshot, setSavedSnapshot] = useState<LoyaltyRestrictionDraft>(DEFAULT_DRAFT);
  const [pendingLiftIds, setPendingLiftIds] = useState<number[]>([]);
  const [undoBanner, setUndoBanner] = useState<{ standingId: number; name: string } | null>(null);
  const liftTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());

  useEffect(() => {
    if (!settingsQuery.data) return;
    const next: LoyaltyRestrictionDraft = {
      loyaltyEnabled: settingsQuery.data.loyaltyEnabled,
      loyaltyRequiredStreak: settingsQuery.data.loyaltyRequiredStreak,
      loyaltyDiscountType: settingsQuery.data.loyaltyDiscountType,
      loyaltyDiscountValue: settingsQuery.data.loyaltyDiscountValue,
      restrictionEnabled: settingsQuery.data.restrictionEnabled,
      restrictionNoShowThreshold: settingsQuery.data.restrictionNoShowThreshold,
      restrictionDurationDays: settingsQuery.data.restrictionDurationDays,
    };
    setDraft(next);
    setSavedSnapshot(next);
  }, [settingsQuery.data]);

  const updateMutation = trpc.viewer.noShowPolicy.updateSettings.useMutation({
    onSuccess: (updated) => {
      const next: LoyaltyRestrictionDraft = {
        loyaltyEnabled: updated.loyaltyEnabled,
        loyaltyRequiredStreak: updated.loyaltyRequiredStreak,
        loyaltyDiscountType: updated.loyaltyDiscountType,
        loyaltyDiscountValue: updated.loyaltyDiscountValue,
        restrictionEnabled: updated.restrictionEnabled,
        restrictionNoShowThreshold: updated.restrictionNoShowThreshold,
        restrictionDurationDays: updated.restrictionDurationDays,
      };
      setDraft(next);
      setSavedSnapshot(next);
      triggerHaptic("success");
      showToast(t("loyalty_policy_saved"), "success");
      void utils.viewer.noShowPolicy.getSettings.invalidate();
      void utils.viewer.dashboardHome.listCustomers.invalidate();
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const liftMutation = trpc.viewer.noShowPolicy.liftRestriction.useMutation({
    onSuccess: () => {
      void utils.viewer.noShowPolicy.listRestrictedCustomers.invalidate();
    },
    onError: (err, vars) => {
      setPendingLiftIds((prev) => prev.filter((id) => id !== vars.standingId));
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  useEffect(() => {
    const timers = liftTimersRef.current;
    return () => {
      timers.forEach((timer, standingId) => {
        clearTimeout(timer);
        liftMutation.mutate({ standingId });
      });
      timers.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isDirty = useMemo(() => {
    return (
      draft.loyaltyEnabled !== savedSnapshot.loyaltyEnabled ||
      draft.loyaltyRequiredStreak !== savedSnapshot.loyaltyRequiredStreak ||
      draft.loyaltyDiscountType !== savedSnapshot.loyaltyDiscountType ||
      draft.loyaltyDiscountValue !== savedSnapshot.loyaltyDiscountValue ||
      draft.restrictionEnabled !== savedSnapshot.restrictionEnabled ||
      draft.restrictionNoShowThreshold !== savedSnapshot.restrictionNoShowThreshold ||
      draft.restrictionDurationDays !== savedSnapshot.restrictionDurationDays
    );
  }, [draft, savedSnapshot]);

  const discountError = useMemo(() => {
    if (!draft.loyaltyEnabled) return null;
    if (draft.loyaltyDiscountType === NoShowDiscountType.PERCENT) {
      if (draft.loyaltyDiscountValue < 1 || draft.loyaltyDiscountValue > 100) {
        return t("loyalty_discount_percent_error");
      }
    } else if (draft.loyaltyDiscountValue < 1) {
      return t("loyalty_discount_amount_error");
    }
    return null;
  }, [draft.loyaltyEnabled, draft.loyaltyDiscountType, draft.loyaltyDiscountValue, t]);

  const visibleRestricted = useMemo(() => {
    const items = restrictedQuery.data ?? [];
    return items.filter((item) => !pendingLiftIds.includes(item.id));
  }, [restrictedQuery.data, pendingLiftIds]);

  const handleScheduleLift = (standingId: number, displayName: string) => {
    triggerHaptic("light");
    setPendingLiftIds((prev) => (prev.includes(standingId) ? prev : [...prev, standingId]));
    setUndoBanner({ standingId, name: displayName });

    const existing = liftTimersRef.current.get(standingId);
    if (existing) clearTimeout(existing);

    const timer = setTimeout(() => {
      liftTimersRef.current.delete(standingId);
      setUndoBanner((curr) => (curr?.standingId === standingId ? null : curr));
      liftMutation.mutate({ standingId });
    }, 6000);
    liftTimersRef.current.set(standingId, timer);
  };

  const handleUndoLift = (standingId: number) => {
    const timer = liftTimersRef.current.get(standingId);
    if (timer) {
      clearTimeout(timer);
      liftTimersRef.current.delete(standingId);
    }
    triggerHaptic("selection");
    setPendingLiftIds((prev) => prev.filter((id) => id !== standingId));
    setUndoBanner((curr) => (curr?.standingId === standingId ? null : curr));
  };

  const handleSave = () => {
    if (!canManage || discountError) return;
    updateMutation.mutate({
      loyaltyEnabled: draft.loyaltyEnabled,
      loyaltyRequiredStreak: Math.max(2, Math.min(20, draft.loyaltyRequiredStreak)),
      loyaltyDiscountType: draft.loyaltyDiscountType,
      loyaltyDiscountValue: draft.loyaltyDiscountValue,
      restrictionEnabled: draft.restrictionEnabled,
      restrictionNoShowThreshold: Math.max(1, Math.min(10, draft.restrictionNoShowThreshold)),
      restrictionDurationDays: Math.max(1, Math.min(365, draft.restrictionDurationDays)),
    });
  };

  if (settingsQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <div className="grid gap-5">
          <div className="h-44 animate-pulse rounded-xl border border-border bg-card" />
          <div className="h-44 animate-pulse rounded-xl border border-border bg-card" />
        </div>
        <div className="h-56 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    );
  }

  const isCustomDuration = !DURATION_PRESETS.includes(
    draft.restrictionDurationDays as (typeof DURATION_PRESETS)[number]
  );

  return (
    <div className="relative pb-20">
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        {/* Left Column — Rule Cards */}
        <div className="grid gap-5">
          {/* Card 1: Loyalty Discount */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="type-title-3 text-foreground">{t("loyalty_policy_card_title")}</h2>
                <p className="type-footnote mt-1 text-muted-foreground">{t("loyalty_policy_card_desc")}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.loyaltyEnabled}
                aria-label={t("loyalty_policy_card_title")}
                disabled={!canManage}
                onClick={() => {
                  triggerHaptic("light");
                  setDraft((d) => ({ ...d, loyaltyEnabled: !d.loyaltyEnabled }));
                }}
                className={cn(
                  "tactile relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  draft.loyaltyEnabled ? "bg-foreground" : "bg-muted-foreground/30"
                )}>
                <span
                  className={cn(
                    "pointer-events-none block size-4 rounded-full bg-background shadow-xs transition-transform",
                    draft.loyaltyEnabled ? "translate-x-5" : "translate-x-1"
                  )}
                />
              </button>
            </div>

            <AnimatePresence initial={false}>
              {draft.loyaltyEnabled && (
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  className="overflow-hidden">
                  <div className="mt-5 grid gap-4 border-t border-border/60 pt-5">
                    <div className="grid gap-1.5">
                      <label htmlFor="loyalty-streak" className="type-caption font-medium text-foreground">
                        {t("loyalty_streak_label")}
                      </label>
                      <input
                        id="loyalty-streak"
                        type="number"
                        min={2}
                        max={20}
                        disabled={!canManage}
                        value={draft.loyaltyRequiredStreak}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setDraft((d) => ({
                            ...d,
                            loyaltyRequiredStreak: Number.isFinite(val)
                              ? Math.max(2, Math.min(20, Math.round(val)))
                              : 5,
                          }));
                        }}
                        className="tnum h-10 w-full max-w-[160px] rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                      />
                      <p className="type-caption text-muted-foreground">
                        {t("loyalty_streak_hint", { count: draft.loyaltyRequiredStreak })}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="grid gap-1.5">
                        <span className="type-caption font-medium text-foreground">
                          {t("loyalty_discount_type_label")}
                        </span>
                        <FluidSegmentedControl<"percent" | "amount">
                          size="sm"
                          ariaLabel={t("loyalty_discount_type_label")}
                          value={
                            draft.loyaltyDiscountType === NoShowDiscountType.FIXED ? "amount" : "percent"
                          }
                          onChange={(val) => {
                            if (!canManage) return;
                            setDraft((d) => ({
                              ...d,
                              loyaltyDiscountType:
                                val === "amount" ? NoShowDiscountType.FIXED : NoShowDiscountType.PERCENT,
                              loyaltyDiscountValue:
                                val === "percent"
                                  ? Math.min(100, Math.max(1, d.loyaltyDiscountValue))
                                  : Math.max(1, d.loyaltyDiscountValue),
                            }));
                          }}
                          options={[
                            { value: "percent", label: t("loyalty_discount_type_percent_short") },
                            { value: "amount", label: t("loyalty_discount_type_amount_short") },
                          ]}
                        />
                      </div>

                      <div className="grid gap-1.5">
                        <label
                          htmlFor="loyalty-discount-val"
                          className="type-caption font-medium text-foreground">
                          {t("loyalty_discount_value_label")}
                        </label>
                        <div className="relative">
                          <input
                            id="loyalty-discount-val"
                            type="number"
                            min={1}
                            max={draft.loyaltyDiscountType === NoShowDiscountType.PERCENT ? 100 : 100000}
                            disabled={!canManage}
                            value={draft.loyaltyDiscountValue}
                            onChange={(e) => {
                              const parsed = Number(e.target.value);
                              setDraft((d) => ({
                                ...d,
                                loyaltyDiscountValue: Number.isFinite(parsed) ? parsed : 0,
                              }));
                            }}
                            className="tnum h-10 w-full rounded-xl border border-border bg-background pr-10 pl-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                          />
                          <span className="tnum pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-muted-foreground">
                            {draft.loyaltyDiscountType === NoShowDiscountType.FIXED ? "₺" : "%"}
                          </span>
                        </div>
                        {discountError && <p className="type-micro text-destructive">{discountError}</p>}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          {/* Card 2: No-Show Restriction Rules */}
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="type-title-3 text-foreground">{t("noshow_restriction_card_title")}</h2>
                <p className="type-footnote mt-1 text-muted-foreground">
                  {t("noshow_restriction_card_desc")}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.restrictionEnabled}
                aria-label={t("noshow_restriction_card_title")}
                disabled={!canManage}
                onClick={() => {
                  triggerHaptic("light");
                  setDraft((d) => ({ ...d, restrictionEnabled: !d.restrictionEnabled }));
                }}
                className={cn(
                  "tactile relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  draft.restrictionEnabled ? "bg-foreground" : "bg-muted-foreground/30"
                )}>
                <span
                  className={cn(
                    "pointer-events-none block size-4 rounded-full bg-background shadow-xs transition-transform",
                    draft.restrictionEnabled ? "translate-x-5" : "translate-x-1"
                  )}
                />
              </button>
            </div>

            <AnimatePresence initial={false}>
              {draft.restrictionEnabled && (
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                  className="overflow-hidden">
                  <div className="mt-5 grid gap-4 border-t border-border/60 pt-5">
                    <div className="grid gap-1.5">
                      <label
                        htmlFor="restriction-threshold"
                        className="type-caption font-medium text-foreground">
                        {t("noshow_threshold_label")}
                      </label>
                      <input
                        id="restriction-threshold"
                        type="number"
                        min={1}
                        max={10}
                        disabled={!canManage}
                        value={draft.restrictionNoShowThreshold}
                        onChange={(e) => {
                          const val = Number(e.target.value);
                          setDraft((d) => ({
                            ...d,
                            restrictionNoShowThreshold: Number.isFinite(val)
                              ? Math.max(1, Math.min(10, Math.round(val)))
                              : 2,
                          }));
                        }}
                        className="tnum h-10 w-full max-w-[160px] rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
                      />
                      <p className="type-caption text-muted-foreground">
                        {t("noshow_threshold_hint", { count: draft.restrictionNoShowThreshold })}
                      </p>
                    </div>

                    <div className="grid gap-2">
                      <label htmlFor="restriction-days" className="type-caption font-medium text-foreground">
                        {t("noshow_duration_label")}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        {DURATION_PRESETS.map((days) => {
                          const active = draft.restrictionDurationDays === days;
                          return (
                            <button
                              key={days}
                              type="button"
                              disabled={!canManage}
                              onClick={() => {
                                triggerHaptic("selection");
                                setDraft((d) => ({ ...d, restrictionDurationDays: days }));
                              }}
                              className={cn(
                                "tactile tnum h-9 rounded-lg border px-3 type-caption font-medium transition-colors",
                                active
                                  ? "border-foreground bg-foreground text-background"
                                  : "border-border bg-background text-muted-foreground hover:text-foreground"
                              )}>
                              {t("noshow_duration_days_preset", { count: days })}
                            </button>
                          );
                        })}
                        <div className="relative flex items-center">
                          <input
                            id="restriction-days"
                            type="number"
                            min={1}
                            max={365}
                            disabled={!canManage}
                            value={draft.restrictionDurationDays}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setDraft((d) => ({
                                ...d,
                                restrictionDurationDays: Number.isFinite(val)
                                  ? Math.max(1, Math.min(365, Math.round(val)))
                                  : 14,
                              }));
                            }}
                            aria-label={t("noshow_duration_custom")}
                            className={cn(
                              "tnum h-9 w-24 rounded-lg border bg-background pr-9 pl-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring",
                              isCustomDuration ? "border-foreground" : "border-border"
                            )}
                          />
                          <span className="pointer-events-none absolute right-2.5 type-micro text-muted-foreground">
                            {t("days_short")}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="type-caption text-muted-foreground">{t("noshow_restriction_scope_note")}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </div>

        {/* Right Column — Restricted Customers List */}
        <aside className="rounded-xl border border-border bg-card lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2 border-b border-border/60 px-5 py-4">
            <h2 className="type-title-3 text-foreground">{t("noshow_restricted_list_title")}</h2>
            <span className="type-caption tnum text-muted-foreground">{visibleRestricted.length}</span>
          </div>

          {restrictedQuery.isLoading ? (
            <div className="grid gap-3 p-5">
              <div className="h-12 animate-pulse rounded-lg bg-muted/50" />
              <div className="h-12 animate-pulse rounded-lg bg-muted/50" />
            </div>
          ) : visibleRestricted.length === 0 ? (
            <div className="px-5 py-8 text-center">
              <p className="type-footnote text-muted-foreground">{t("noshow_restricted_empty")}</p>
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              <AnimatePresence initial={false}>
                {visibleRestricted.map((customer) => {
                  const displayName =
                    customer.customerName || customer.customerPhone || customer.customerEmail || "—";
                  const daysLeft = getDaysRemaining(customer.restrictedUntil);
                  const untilLabel = formatShortDate(customer.restrictedUntil, i18n.language);
                  return (
                    <motion.li
                      key={customer.id}
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                      className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="type-callout truncate font-medium text-foreground">{displayName}</p>
                        <p className="type-caption tnum mt-0.5 truncate text-muted-foreground">
                          {[
                            customer.customerPhone,
                            t("noshow_restricted_meta", {
                              count: customer.noShowCount,
                              days: daysLeft,
                              date: untilLabel,
                            }),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                      {canManage && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => handleScheduleLift(customer.id, displayName)}>
                          {t("noshow_lift_restriction_btn")}
                        </Button>
                      )}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </aside>
      </div>

      {/* Undo Lift Banner (6s Agency pattern) */}
      <AnimatePresence>
        {undoBanner && (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
            className="material-regular fixed right-4 bottom-20 left-4 z-40 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-border/80 px-4 py-2.5 shadow-lg md:bottom-6">
            <span className="type-caption truncate text-foreground">
              {t("noshow_lift_undo_message", { name: undoBanner.name })}
            </span>
            <Button size="xs" variant="outline" onClick={() => handleUndoLift(undoBanner.standingId)}>
              {t("undo")}
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating SaveBar when dirty */}
      <AnimatePresence>
        {isDirty && canManage && (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
            className="material-regular fixed right-4 bottom-20 left-4 z-40 mx-auto flex max-w-lg items-center justify-between gap-3 rounded-2xl border border-border/80 px-4 py-3 shadow-xl md:bottom-6">
            <span className="type-caption font-medium text-foreground">{t("unsaved_changes")}</span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={updateMutation.isPending}
                onClick={() => {
                  triggerHaptic("light");
                  setDraft(savedSnapshot);
                }}>
                {t("undo")}
              </Button>
              <Button
                size="sm"
                disabled={updateMutation.isPending || Boolean(discountError)}
                onClick={handleSave}>
                {updateMutation.isPending ? t("saving") : t("save")}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
