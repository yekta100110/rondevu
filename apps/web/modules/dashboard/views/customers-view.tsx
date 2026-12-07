"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import {
  ArrowUpRightIcon,
  CheckIcon,
  CopyIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  SearchIcon,
  SettingsIcon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type { CustomerCrmDto, CustomerLoyaltySettingsDto } from "@rondevu/features/dashboard-home/types";
import { formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  FluidSheet,
  OriginPopover,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { FeedbackTabView } from "@rondevu/web/modules/reviews/FeedbackTabView";
import { motion } from "framer-motion";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SectionCard, Segmented, StatusBadge } from "../components/primitives";
import { TodaySkeleton } from "../components/skeletons";

type CustomerFilter = "all" | "regular" | "credit" | "no_show" | "loyalty";
type CustomerSort = "recent" | "spend" | "visits" | "credit";
type RecencyFilter = "all" | "30d" | "90d" | "inactive_90d";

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

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

function formatShortDate(iso: string | null, language: string): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat(language, {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function MergedContactsBadge({
  customer,
  onCopy,
}: {
  customer: CustomerCrmDto;
  onCopy: (val: string) => void;
}) {
  const { t } = useLocale();
  if (!customer.hasMergedIdentities || customer.extraContactsCount <= 0) return null;

  return (
    <OriginPopover
      align="start"
      trigger={
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          className="tactile type-micro tnum inline-flex shrink-0 items-center rounded-full border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground">
          {t("dash_crm_extra_contacts", { count: customer.extraContactsCount })}
        </button>
      }>
      <div className="w-72 p-3" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
        <p className="type-caption mb-2 font-medium text-foreground">{t("dash_crm_merged_contacts_title")}</p>
        <div className="grid gap-2">
          {customer.phones.map((p) => (
            <div key={p.normalizedKey} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-1.5">
                <PhoneIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="tnum truncate font-mono">{p.value}</span>
                {p.isPrimary && (
                  <span className="type-micro shrink-0 rounded-full border border-border px-1.5 py-0.5 text-muted-foreground">
                    {t("dash_crm_primary_badge")}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <a
                  href={buildWhatsAppHref(p.value)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WhatsApp"
                  className="tactile rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <MessageCircleIcon className="size-3.5" />
                </a>
                <a
                  href={`tel:${p.value}`}
                  aria-label={t("dash_crm_call")}
                  className="tactile rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <PhoneIcon className="size-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => onCopy(p.value)}
                  aria-label={t("copy")}
                  className="tactile rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <CopyIcon className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
          {customer.emails
            .filter((em) => !isSmsCalEmail(em.value))
            .map((em) => (
              <div key={em.normalizedKey} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-1.5">
                  <MailIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate font-mono">{em.value}</span>
                  {em.isPrimary && (
                    <span className="type-micro shrink-0 rounded-full border border-border px-1.5 py-0.5 text-muted-foreground">
                      {t("dash_crm_primary_badge")}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onCopy(em.value)}
                  aria-label={t("copy")}
                  className="tactile shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <CopyIcon className="size-3.5" />
                </button>
              </div>
            ))}
        </div>
      </div>
    </OriginPopover>
  );
}

function CustomerDetailBody({
  customer,
  canViewFinance,
  onSaveNote,
  isSavingNote,
  onCopy,
}: {
  customer: CustomerCrmDto;
  canViewFinance: boolean;
  onSaveNote: (note: string) => void;
  isSavingNote: boolean;
  onCopy: (val: string) => void;
}) {
  const { t, i18n } = useLocale();
  const [noteDraft, setNoteDraft] = useState(customer.note);
  const [showAllBookings, setShowAllBookings] = useState(false);

  useEffect(() => {
    setNoteDraft(customer.note);
    setShowAllBookings(false);
  }, [customer.id, customer.note]);

  const noteDirty = noteDraft.trim() !== customer.note.trim();
  const visibleBookings = showAllBookings ? customer.recentBookings : customer.recentBookings.slice(0, 5);

  const loyaltyTierLabel = customer.loyalty.isRewardReady
    ? t("dash_crm_loyalty_reward_ready")
    : customer.loyalty.tier === "loyal"
      ? t("dash_crm_loyalty_tier_loyal")
      : customer.loyalty.tier === "regular"
        ? t("dash_crm_loyalty_tier_regular")
        : t("dash_crm_loyalty_tier_new");

  const stampCount = Math.min(customer.loyalty.targetVisits, 12);
  const filledStamps =
    customer.loyalty.targetVisits <= 12
      ? customer.loyalty.cycleProgress
      : Math.round((customer.loyalty.cycleProgress / customer.loyalty.targetVisits) * 12);

  return (
    <div className="flex h-full flex-col gap-4">
      {/* 1. Identity & All Merged Contacts */}
      <div className="grid gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted font-medium text-foreground text-sm">
              {getInitials(customer.name)}
            </div>
            <div className="min-w-0">
              <h3 className="truncate font-semibold text-base tracking-[-0.015em]">{customer.name}</h3>
              <p className="type-micro text-muted-foreground">
                {t("dash_crm_first_visit")}: {formatShortDate(customer.firstBookingAt, i18n.language)}
              </p>
            </div>
          </div>
          {customer.hasMergedIdentities && (
            <span className="type-micro shrink-0 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground">
              {t("dash_crm_unified_record")}
            </span>
          )}
        </div>

        <div className="grid gap-1.5 rounded-xl border border-border/70 bg-muted/20 p-2.5">
          {customer.phones.map((phone) => (
            <div key={phone.normalizedKey} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <PhoneIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="tnum truncate font-mono">{phone.value}</span>
                {phone.isPrimary && (
                  <span className="type-micro shrink-0 rounded-full border border-border/80 px-1.5 py-0.5 text-muted-foreground">
                    {t("dash_crm_primary_badge")}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <a
                  href={buildWhatsAppHref(phone.value)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="WhatsApp"
                  className="tactile inline-flex size-7 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <MessageCircleIcon className="size-3.5" />
                </a>
                <a
                  href={`tel:${phone.value}`}
                  aria-label={t("dash_crm_call")}
                  className="tactile inline-flex size-7 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <PhoneIcon className="size-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => onCopy(phone.value)}
                  aria-label={t("copy")}
                  className="tactile inline-flex size-7 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <CopyIcon className="size-3.5" />
                </button>
              </div>
            </div>
          ))}

          {customer.emails
            .filter((email) => !isSmsCalEmail(email.value))
            .map((email) => (
              <div key={email.normalizedKey} className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <MailIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate font-mono">{email.value}</span>
                  {email.isPrimary && (
                    <span className="type-micro shrink-0 rounded-full border border-border/80 px-1.5 py-0.5 text-muted-foreground">
                      {t("dash_crm_primary_badge")}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onCopy(email.value)}
                  aria-label={t("copy")}
                  className="tactile inline-flex size-7 shrink-0 items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-muted hover:text-foreground">
                  <CopyIcon className="size-3.5" />
                </button>
              </div>
            ))}

          {customer.phones.length === 0 &&
            customer.emails.filter((email) => !isSmsCalEmail(email.value)).length === 0 && (
              <p className="type-micro text-muted-foreground">{t("dash_crm_no_contact_info")}</p>
            )}
        </div>
      </div>

      {/* 2. Basic Loyalty Card (Monochrome Craft Surface) */}
      <div className="rounded-xl border border-border bg-muted/30 p-3.5 shadow-[inset_0_1px_0_var(--glass-specular)]">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="type-caption font-medium text-muted-foreground">
            {t("dash_crm_loyalty_title")}
          </span>
          <span className="type-micro inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-2 py-0.5 font-medium text-foreground">
            {customer.loyalty.isRewardReady && (
              <span className="size-1.5 rounded-full bg-foreground" aria-hidden="true" />
            )}
            {loyaltyTierLabel}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-border/60 bg-card/70 px-2.5 py-2">
            <p className="type-micro truncate text-muted-foreground">{t("dash_crm_total_visits")}</p>
            <p className="tnum mt-0.5 font-semibold text-base">{customer.completedBookings}</p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/70 px-2.5 py-2">
            <p className="type-micro truncate text-muted-foreground">{t("dash_crm_total_spend")}</p>
            <p className="tnum mt-0.5 truncate font-semibold text-base">
              {canViewFinance && customer.totalSpend !== null ? formatLira(customer.totalSpend) : "—"}
            </p>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/70 px-2.5 py-2">
            <p className="type-micro truncate text-muted-foreground">{t("dash_crm_last_visit")}</p>
            <p className="tnum mt-0.5 truncate font-medium text-xs leading-6">
              {formatShortDate(customer.lastBookingAt, i18n.language)}
            </p>
          </div>
        </div>

        {customer.loyalty.enabled && (
          <div className="mt-3 grid gap-1.5 border-t border-border/60 pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="type-micro truncate text-foreground">
                {customer.loyalty.rewardTitle}
                {customer.loyalty.rewardsEarned > 0
                  ? ` · ${t("dash_crm_loyalty_earned_count", { count: customer.loyalty.rewardsEarned })}`
                  : ""}
              </span>
              <span className="type-micro tnum shrink-0 text-muted-foreground">
                {customer.loyalty.isRewardReady
                  ? t("dash_crm_loyalty_reward_ready")
                  : t("dash_crm_loyalty_remaining", { count: customer.loyalty.remainingVisits })}
              </span>
            </div>
            <div className="flex items-center gap-1" aria-label={t("dash_crm_loyalty_title")}>
              {Array.from({ length: stampCount }).map((_, idx) => (
                <span
                  key={idx}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors",
                    idx < filledStamps ? "bg-foreground/85" : "bg-border/70"
                  )}
                />
              ))}
            </div>
            <p className="type-micro tnum text-muted-foreground">
              {t("dash_crm_loyalty_progress_ratio", {
                current: customer.loyalty.cycleProgress,
                target: customer.loyalty.targetVisits,
              })}
              {customer.loyalty.discountValue
                ? ` · ${
                    customer.loyalty.discountType === "amount"
                      ? formatLira(customer.loyalty.discountValue)
                      : `%${customer.loyalty.discountValue}`
                  }`
                : ""}
              {customer.loyalty.eventTypeIds.length > 0
                ? ` · ${t("dash_crm_loyalty_selected_services_count", {
                    count: customer.loyalty.eventTypeIds.length,
                  })}`
                : ""}
            </p>
          </div>
        )}
      </div>

      {/* 3. Credit / Alacak Summary */}
      {canViewFinance && ((customer.openCreditTotal ?? 0) > 0 || (customer.settledCreditTotal ?? 0) > 0) && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3 py-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {(customer.openCreditTotal ?? 0) > 0 && (
                <span className="size-1.5 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
              )}
              <span className="type-caption font-medium">{t("dash_crm_credit_balance")}</span>
            </div>
            <p className="type-micro tnum mt-0.5 text-muted-foreground">
              {t("dash_crm_open_credit_summary", {
                amount: formatLira(customer.openCreditTotal ?? 0),
                count: customer.openCreditCount,
              })}
            </p>
          </div>
          <Button size="xs" variant="outline" render={<Link href="/kasa?kind=credit&status=open" />}>
            {t("dash_nav_cash")}
            <ArrowUpRightIcon className="size-3.5" />
          </Button>
        </div>
      )}

      {/* 4. Recent Bookings */}
      <div className="grid gap-2">
        <div className="flex items-center justify-between">
          <span className="type-caption font-medium text-muted-foreground">
            {t("dash_crm_recent_bookings")} ({customer.recentBookings.length})
          </span>
          {customer.noShowCount > 0 && (
            <span className="type-micro tnum inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="size-1.5 rounded-full bg-[var(--signal-warn)]" aria-hidden="true" />
              {t("dash_crm_no_show_count", { count: customer.noShowCount })}
            </span>
          )}
        </div>
        {visibleBookings.length === 0 ? (
          <p className="type-micro text-muted-foreground">{t("dash_crm_no_bookings")}</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
            {visibleBookings.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <Link
                    href={`/booking/${b.uid}`}
                    className="block truncate font-medium text-xs hover:underline">
                    {b.service}
                  </Link>
                  <p className="type-micro tnum text-muted-foreground">
                    {formatShortDate(b.start, i18n.language)}
                    {canViewFinance && b.price !== null ? ` · ${formatLira(b.price)}` : ""}
                  </p>
                </div>
                <StatusBadge status={b.displayStatus} className="shrink-0" />
              </li>
            ))}
          </ul>
        )}
        {customer.recentBookings.length > 5 && (
          <Button
            size="xs"
            variant="ghost"
            className="justify-self-start"
            onClick={() => setShowAllBookings((prev) => !prev)}>
            {showAllBookings
              ? t("show_less")
              : t("dash_crm_show_all_bookings", { count: customer.recentBookings.length })}
          </Button>
        )}
      </div>

      {/* 5. Internal Customer Note */}
      <div className="mt-auto grid gap-2 border-t border-border/60 pt-3">
        <label htmlFor={`crm-note-${customer.id}`} className="type-caption font-medium text-muted-foreground">
          {t("dash_crm_internal_note")}
        </label>
        <textarea
          id={`crm-note-${customer.id}`}
          rows={3}
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder={t("dash_crm_note_placeholder")}
          className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <div className="flex items-center justify-between gap-2">
          <span className="type-micro text-muted-foreground">
            {customer.noteUpdatedAt
              ? `${t("dash_crm_note_saved")}: ${formatShortDate(customer.noteUpdatedAt, i18n.language)}`
              : t("dash_crm_note_hint")}
          </span>
          <Button size="xs" disabled={!noteDirty || isSavingNote} onClick={() => onSaveNote(noteDraft)}>
            <CheckIcon className="size-3.5" />
            {isSavingNote ? t("saving") : t("save")}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function CustomersView({
  initialTab = "customers",
}: {
  initialTab?: "customers" | "feedback";
} = {}) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const utils = trpc.useUtils();
  const [activeTab, setActiveTab] = useState<"customers" | "feedback">(initialTab);
  const { data: me } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 60_000 });
  const reviewsBadgeQuery = trpc.viewer.dashboardHome.listReviews.useQuery(undefined, {
    staleTime: 60_000,
  });

  const { data, isLoading, isError, refetch } = trpc.viewer.dashboardHome.listCustomers.useQuery(undefined, {
    staleTime: 30_000,
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<CustomerFilter>("all");
  const [sortBy, setSortBy] = useState<CustomerSort>("recent");
  const [recency, setRecency] = useState<RecencyFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [loyaltySheetOpen, setLoyaltySheetOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const sync = () => {
      setIsMobileViewport(mq.matches);
      if (!mq.matches) {
        setMobileDetailOpen(false);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const [loyaltyDraft, setLoyaltyDraft] = useState<CustomerLoyaltySettingsDto>({
    enabled: false,
    targetVisits: 5,
    rewardTitle: "5. randevuda %20 indirim",
    discountType: "percent",
    discountValue: 20,
    discountPercent: 20,
    eventTypeIds: [],
  });

  useEffect(() => {
    if (data?.loyaltySettings) {
      setLoyaltyDraft(data.loyaltySettings);
    }
  }, [data?.loyaltySettings]);

  const updateLoyaltyMutation = trpc.viewer.dashboardHome.updateLoyaltySettings.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      showToast(t("dash_crm_loyalty_saved"), "success");
      setLoyaltySheetOpen(false);
      void utils.viewer.dashboardHome.listCustomers.invalidate();
    },
    onError: (err) => {
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const saveNoteMutation = trpc.viewer.dashboardHome.saveCustomerNote.useMutation({
    onSuccess: () => {
      triggerHaptic("success");
      showToast(t("dash_crm_note_saved_toast"), "success");
      void utils.viewer.dashboardHome.listCustomers.invalidate();
    },
    onError: (err) => {
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const filteredCustomers = useMemo(() => {
    const list = data?.customers ?? [];
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;

    const matched = list.filter((c) => {
      if (filter === "regular" && c.completedBookings < 2) return false;
      if (filter === "credit" && (c.openCreditTotal ?? 0) <= 0) return false;
      if (filter === "no_show" && c.noShowCount <= 0) return false;
      if (filter === "loyalty" && !c.loyalty.isRewardReady && c.loyalty.tier !== "loyal") return false;

      if (recency !== "all") {
        const lastMs = c.lastBookingAt ? new Date(c.lastBookingAt).getTime() : 0;
        const ageDays = lastMs > 0 ? (nowMs - lastMs) / dayMs : Number.POSITIVE_INFINITY;
        if (recency === "30d" && ageDays > 30) return false;
        if (recency === "90d" && ageDays > 90) return false;
        if (recency === "inactive_90d" && ageDays <= 90) return false;
      }

      if (!q) return true;
      if (c.name.toLowerCase().includes(q)) return true;
      if (c.emails.some((e) => e.value.toLowerCase().includes(q))) return true;
      if (
        qDigits.length >= 3 &&
        c.phones.some(
          (p) => p.normalizedKey.includes(qDigits) || p.value.replace(/\D/g, "").includes(qDigits)
        )
      ) {
        return true;
      }
      if (c.phones.some((p) => p.value.toLowerCase().includes(q))) return true;
      if (c.note && c.note.toLowerCase().includes(q)) return true;
      return false;
    });

    const sorted = [...matched];
    sorted.sort((a, b) => {
      if (sortBy === "spend") return (b.totalSpend ?? 0) - (a.totalSpend ?? 0);
      if (sortBy === "visits")
        return b.completedBookings - a.completedBookings || b.totalBookings - a.totalBookings;
      if (sortBy === "credit") return (b.openCreditTotal ?? 0) - (a.openCreditTotal ?? 0);
      const aMs = a.lastBookingAt ? new Date(a.lastBookingAt).getTime() : 0;
      const bMs = b.lastBookingAt ? new Date(b.lastBookingAt).getTime() : 0;
      return bMs - aMs;
    });

    return sorted;
  }, [data?.customers, filter, recency, search, sortBy]);

  const selectedCustomer = useMemo(() => {
    if (filteredCustomers.length === 0) return null;
    if (selectedId) {
      const found = filteredCustomers.find((c) => c.id === selectedId);
      if (found) return found;
    }
    return filteredCustomers[0];
  }, [filteredCustomers, selectedId]);

  const handleCopy = (val: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(val);
    }
    triggerHaptic("success");
    showToast(t("copied_to_clipboard"), "success");
  };

  if (isLoading) return <TodaySkeleton />;

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-6xl py-6">
        <PanelEmptyState
          title={t("something_went_wrong")}
          description={t("dash_crm_load_error")}
          primaryAction={
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {t("try_again")}
            </Button>
          }
        />
      </div>
    );
  }

  const canViewFinance = data.permissions.canViewFinance;
  const canManageLoyalty = data.workspaceMode === "personal" || data.permissions.canManageFinance;

  const filterOptions: { value: CustomerFilter; label: string }[] = [
    { value: "all", label: `${t("all")} (${data.summary.totalCustomers})` },
    { value: "regular", label: `${t("dash_crm_filter_regular")} (${data.summary.regularCount})` },
    ...(canViewFinance
      ? [
          {
            value: "credit" as const,
            label: `${t("dash_crm_filter_credit")} (${data.summary.openCreditCustomerCount})`,
          },
        ]
      : []),
    { value: "no_show", label: `${t("dash_status_no_show")} (${data.summary.noShowCustomerCount})` },
    ...(data.loyaltySettings.enabled
      ? [
          {
            value: "loyalty" as const,
            label: `${t("dash_crm_loyalty_title")} (${data.summary.rewardReadyCount})`,
          },
        ]
      : []),
  ];

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
      className="mx-auto flex w-full max-w-7xl flex-col gap-4 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-semibold text-xl tracking-[-0.02em]">{t("dash_customers_page_title")}</h1>
            <span className="tnum rounded-full border border-border bg-muted/40 px-2 py-0.5 font-mono text-muted-foreground text-xs">
              {data.summary.totalCustomers}
            </span>
          </div>
          <p className="type-caption mt-0.5 text-muted-foreground">
            {data.summary.mergedCustomerCount > 0
              ? t("dash_crm_subtitle_with_merged", { count: data.summary.mergedCustomerCount })
              : t("dash_customers_page_desc")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FluidSegmentedControl<"customers" | "feedback">
            size="sm"
            value={activeTab}
            onChange={setActiveTab}
            ariaLabel={t("dash_customers_page_title")}
            options={[
              { value: "customers", label: t("dash_customers_page_title") },
              {
                value: "feedback",
                label: t("feedback_tab_label"),
                badge:
                  (reviewsBadgeQuery.data?.unreadCount ?? 0) > 0
                    ? reviewsBadgeQuery.data?.unreadCount
                    : undefined,
              },
            ]}
          />
          {activeTab === "customers" && canManageLoyalty && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                triggerHaptic("light");
                setLoyaltySheetOpen(true);
              }}>
              <SettingsIcon className="size-3.5" />
              {t("dash_crm_loyalty_settings")}
              <span
                className={cn(
                  "ml-1 size-1.5 rounded-full",
                  data.loyaltySettings.enabled ? "bg-foreground" : "bg-muted-foreground/40"
                )}
                aria-hidden="true"
              />
            </Button>
          )}
        </div>
      </div>

      {activeTab === "feedback" ? (
        <FeedbackTabView
          onNavigateCustomer={(q) => {
            setSearch(q);
            setActiveTab("customers");
          }}
        />
      ) : (
        <>
          {/* Filter & Search Bar */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t("dash_crm_search_placeholder")}
                className="h-9 w-full rounded-xl border border-border bg-card pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="overflow-x-auto">
                <Segmented
                  value={filter}
                  options={filterOptions}
                  onChange={(v) => setFilter(v)}
                  label={t("dash_customers_page_title")}
                  layoutId="customers-filter"
                />
              </div>

              <select
                aria-label={t("dash_crm_recency_filter")}
                value={recency}
                onChange={(e) => setRecency(e.target.value as RecencyFilter)}
                className="h-8 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="all">{t("dash_crm_recency_all")}</option>
                <option value="30d">{t("dash_crm_recency_30d")}</option>
                <option value="90d">{t("dash_crm_recency_90d")}</option>
                <option value="inactive_90d">{t("dash_crm_recency_inactive_90d")}</option>
              </select>

              <select
                aria-label={t("dash_crm_sort_label")}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as CustomerSort)}
                className="h-8 rounded-xl border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring">
                <option value="recent">{t("dash_crm_sort_recent")}</option>
                <option value="visits">{t("dash_crm_sort_visits")}</option>
                {canViewFinance && <option value="spend">{t("dash_crm_sort_spend")}</option>}
                {canViewFinance && <option value="credit">{t("dash_crm_sort_credit")}</option>}
              </select>
            </div>
          </div>

          {/* Main 12-Col Symmetric Split */}
          {data.customers.length === 0 ? (
            <PanelEmptyState
              variant="first-use"
              sketch="customers"
              title={t("dash_crm_empty_title")}
              description={t("dash_crm_empty_desc")}
              primaryAction={
                <Button
                  size="sm"
                  onClick={() => {
                    const slug =
                      me?.accountMode === "team" && me?.teamSummary?.slug
                        ? me.teamSummary.slug
                        : me?.username;
                    const url = slug ? `${window.location.origin}/${slug}` : window.location.origin;
                    handleCopy(url);
                  }}>
                  <CopyIcon className="size-3.5" />
                  {t("copy_booking_link")}
                </Button>
              }
              secondaryAction={
                <Button size="sm" variant="outline" render={<Link href="/bugun?manual=1" />}>
                  {t("dash_manual_booking_btn")}
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
              {/* Left: Customer List (7 cols) */}
              <SectionCard
                title={t("dash_crm_list_title")}
                description={t("dash_crm_list_count", { count: filteredCustomers.length })}
                className="flex h-full flex-col lg:col-span-7"
                bodyClassName="flex-1 p-0">
                {filteredCustomers.length === 0 ? (
                  <div className="p-8 text-center">
                    <p className="font-medium text-sm">{t("dash_crm_no_match_title")}</p>
                    <p className="type-caption mt-1 text-muted-foreground">{t("dash_crm_no_match_desc")}</p>
                    <Button
                      size="xs"
                      variant="outline"
                      className="mt-3"
                      onClick={() => {
                        setSearch("");
                        setFilter("all");
                        setRecency("all");
                      }}>
                      {t("dash_crm_clear_filters")}
                    </Button>
                  </div>
                ) : (
                  <ul className="max-h-[680px] divide-y divide-border/60 overflow-y-auto">
                    {filteredCustomers.map((customer) => {
                      const isSelected = selectedCustomer?.id === customer.id;
                      return (
                        <li key={customer.id}>
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => {
                              triggerHaptic("selection");
                              setSelectedId(customer.id);
                              if (isMobileViewport) {
                                setMobileDetailOpen(true);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSelectedId(customer.id);
                                if (isMobileViewport) {
                                  setMobileDetailOpen(true);
                                }
                              }
                            }}
                            className={cn(
                              "flex min-h-[64px] cursor-pointer items-center justify-between gap-3 px-4 py-2.5 transition-colors",
                              isSelected ? "bg-muted/60" : "hover:bg-muted/30"
                            )}>
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted font-medium text-foreground text-xs">
                                {getInitials(customer.name)}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-medium text-sm">{customer.name}</span>
                                  {customer.loyalty.isRewardReady && (
                                    <span className="type-micro shrink-0 rounded-full border border-border bg-card px-1.5 py-0.5 text-foreground">
                                      {t("dash_crm_loyalty_reward_badge")}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                  <span className="tnum truncate font-mono text-muted-foreground text-xs">
                                    {customer.primaryPhone ??
                                      (customer.primaryEmail && !isSmsCalEmail(customer.primaryEmail)
                                        ? customer.primaryEmail
                                        : null) ??
                                      "—"}
                                  </span>
                                  <MergedContactsBadge customer={customer} onCopy={handleCopy} />
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-col items-end gap-0.5 text-right">
                              <span className="tnum font-medium text-xs">
                                {t("dash_crm_visits_short", { count: customer.completedBookings })}
                                {canViewFinance && (customer.totalSpend ?? 0) > 0
                                  ? ` · ${formatLira(customer.totalSpend ?? 0)}`
                                  : ""}
                              </span>
                              <div className="flex items-center gap-2">
                                {canViewFinance && (customer.openCreditTotal ?? 0) > 0 && (
                                  <span className="type-micro tnum inline-flex items-center gap-1 text-foreground">
                                    <span
                                      className="size-1.5 rounded-full bg-[var(--signal-warn)]"
                                      aria-hidden="true"
                                    />
                                    {t("dash_cash_kind_credit")}: {formatLira(customer.openCreditTotal ?? 0)}
                                  </span>
                                )}
                                {customer.noShowCount > 0 && (
                                  <span className="type-micro tnum inline-flex items-center gap-1 text-muted-foreground">
                                    <span
                                      className="size-1.5 rounded-full bg-[var(--signal-warn)]"
                                      aria-hidden="true"
                                    />
                                    {customer.noShowCount} {t("dash_status_no_show")}
                                  </span>
                                )}
                                {!((customer.openCreditTotal ?? 0) > 0) && customer.noShowCount === 0 && (
                                  <span className="type-micro tnum text-muted-foreground">
                                    {formatShortDate(customer.lastBookingAt, i18n.language)}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </SectionCard>

              {/* Right: Selected Customer Detail (5 cols, desktop) */}
              <SectionCard
                title={t("dash_crm_detail_title")}
                className="hidden h-full flex-col lg:col-span-5 lg:flex"
                bodyClassName="flex-1">
                {selectedCustomer ? (
                  <CustomerDetailBody
                    customer={selectedCustomer}
                    canViewFinance={canViewFinance}
                    isSavingNote={saveNoteMutation.isPending}
                    onCopy={handleCopy}
                    onSaveNote={(note) => {
                      saveNoteMutation.mutate({
                        customerKey: selectedCustomer.id,
                        contactKeys: selectedCustomer.contactKeys,
                        note,
                      });
                    }}
                  />
                ) : (
                  <div className="flex h-full min-h-[260px] items-center justify-center text-center text-muted-foreground text-sm">
                    {t("dash_crm_select_customer")}
                  </div>
                )}
              </SectionCard>
            </div>
          )}

          {/* Mobile Detail Sheet (strictly mobile/tablet < 1024px) */}
          <FluidSheet
            open={isMobileViewport && mobileDetailOpen && selectedCustomer !== null}
            onOpenChange={setMobileDetailOpen}
            side="bottom"
            title={selectedCustomer?.name ?? t("dash_crm_detail_title")}
            closeLabel={t("close")}>
            {selectedCustomer && (
              <div className="pb-4">
                <CustomerDetailBody
                  customer={selectedCustomer}
                  canViewFinance={canViewFinance}
                  isSavingNote={saveNoteMutation.isPending}
                  onCopy={handleCopy}
                  onSaveNote={(note) => {
                    saveNoteMutation.mutate({
                      customerKey: selectedCustomer.id,
                      contactKeys: selectedCustomer.contactKeys,
                      note,
                    });
                  }}
                />
              </div>
            )}
          </FluidSheet>

          {/* Loyalty Settings Sheet */}
          <FluidSheet
            open={loyaltySheetOpen}
            onOpenChange={setLoyaltySheetOpen}
            side="right"
            title={t("dash_crm_loyalty_settings")}
            closeLabel={t("close")}>
            <form
              className="grid gap-4 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                updateLoyaltyMutation.mutate({
                  enabled: loyaltyDraft.enabled,
                  targetVisits: loyaltyDraft.targetVisits,
                  rewardTitle: loyaltyDraft.rewardTitle,
                  discountType: loyaltyDraft.discountType,
                  discountValue: loyaltyDraft.discountValue,
                  discountPercent:
                    loyaltyDraft.discountType === "percent" ? loyaltyDraft.discountValue : null,
                  eventTypeIds: loyaltyDraft.eventTypeIds,
                });
              }}>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 p-3.5">
                <div className="min-w-0">
                  <p className="font-medium text-sm">{t("dash_crm_loyalty_enable_label")}</p>
                  <p className="type-micro mt-0.5 text-muted-foreground">
                    {t("dash_crm_loyalty_enable_desc")}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={loyaltyDraft.enabled}
                  onClick={() => setLoyaltyDraft((d) => ({ ...d, enabled: !d.enabled }))}
                  className={cn(
                    "relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors",
                    loyaltyDraft.enabled ? "bg-foreground" : "bg-muted-foreground/30"
                  )}>
                  <span
                    className={cn(
                      "pointer-events-none block size-4 rounded-full bg-background shadow-xs transition-transform",
                      loyaltyDraft.enabled ? "translate-x-5" : "translate-x-1"
                    )}
                  />
                </button>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="loyalty-target" className="type-caption font-medium">
                  {t("dash_crm_loyalty_target_label")}
                </label>
                <input
                  id="loyalty-target"
                  type="number"
                  min={2}
                  max={50}
                  value={loyaltyDraft.targetVisits}
                  onChange={(e) =>
                    setLoyaltyDraft((d) => ({
                      ...d,
                      targetVisits: Math.max(2, Math.min(50, Number(e.target.value) || 2)),
                    }))
                  }
                  className="tnum h-9 rounded-xl border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <p className="type-micro text-muted-foreground">{t("dash_crm_loyalty_target_hint")}</p>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="loyalty-reward" className="type-caption font-medium">
                  {t("dash_crm_loyalty_reward_label")}
                </label>
                <input
                  id="loyalty-reward"
                  type="text"
                  maxLength={120}
                  required
                  value={loyaltyDraft.rewardTitle}
                  onChange={(e) => setLoyaltyDraft((d) => ({ ...d, rewardTitle: e.target.value }))}
                  placeholder={t("dash_crm_loyalty_reward_placeholder")}
                  className="h-9 rounded-xl border border-border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>

              <div className="grid gap-1.5">
                <span className="type-caption font-medium">{t("dash_crm_loyalty_discount_type_label")}</span>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="radiogroup"
                  aria-label={t("dash_crm_loyalty_discount_type_label")}>
                  {(["percent", "amount"] as const).map((dtype) => {
                    const active = loyaltyDraft.discountType === dtype;
                    return (
                      <button
                        key={dtype}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() =>
                          setLoyaltyDraft((d) => ({
                            ...d,
                            discountType: dtype,
                            discountValue:
                              dtype === "percent"
                                ? Math.min(100, Math.max(1, d.discountValue ?? 20))
                                : Math.max(1, d.discountValue ?? 100),
                          }))
                        }
                        className={cn(
                          "tactile rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors",
                          active
                            ? "border-foreground bg-foreground/[0.06] text-foreground"
                            : "border-border bg-background text-muted-foreground hover:text-foreground"
                        )}>
                        {dtype === "percent"
                          ? t("dash_crm_loyalty_discount_type_percent")
                          : t("dash_crm_loyalty_discount_type_amount")}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-1.5">
                <label htmlFor="loyalty-discount" className="type-caption font-medium">
                  {loyaltyDraft.discountType === "amount"
                    ? t("dash_crm_loyalty_discount_amount_label")
                    : t("dash_crm_loyalty_discount_label")}
                </label>
                <div className="relative">
                  <input
                    id="loyalty-discount"
                    type="number"
                    min={1}
                    max={loyaltyDraft.discountType === "percent" ? 100 : 100000}
                    step={loyaltyDraft.discountType === "percent" ? 1 : 5}
                    value={loyaltyDraft.discountValue ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      const parsed = raw ? Number(raw) : null;
                      setLoyaltyDraft((d) => ({
                        ...d,
                        discountValue:
                          parsed !== null && Number.isFinite(parsed)
                            ? d.discountType === "percent"
                              ? Math.max(1, Math.min(100, Math.round(parsed)))
                              : Math.max(1, parsed)
                            : null,
                      }));
                    }}
                    placeholder={loyaltyDraft.discountType === "amount" ? "150" : "20"}
                    className="tnum h-9 w-full rounded-xl border border-border bg-background pr-10 pl-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-mono text-xs text-muted-foreground">
                    {loyaltyDraft.discountType === "amount" ? "₺" : "%"}
                  </span>
                </div>
              </div>

              {/* Service scope selector */}
              <div className="grid gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="type-caption font-medium">{t("dash_crm_loyalty_services_label")}</span>
                  {loyaltyDraft.eventTypeIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setLoyaltyDraft((d) => ({ ...d, eventTypeIds: [] }))}
                      className="type-micro text-muted-foreground underline hover:text-foreground">
                      {t("dash_crm_loyalty_services_all")}
                    </button>
                  )}
                </div>
                <p className="type-micro text-muted-foreground">
                  {loyaltyDraft.eventTypeIds.length === 0
                    ? t("dash_crm_loyalty_services_all_hint")
                    : t("dash_crm_loyalty_services_selected_hint", {
                        count: loyaltyDraft.eventTypeIds.length,
                      })}
                </p>
                {(data?.availableServices ?? []).length > 0 && (
                  <div className="grid max-h-44 gap-1.5 overflow-y-auto rounded-xl border border-border/70 bg-muted/15 p-2">
                    {(data?.availableServices ?? []).map((svc) => {
                      const checked = loyaltyDraft.eventTypeIds.includes(svc.id);
                      return (
                        <label
                          key={svc.id}
                          className={cn(
                            "flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors",
                            checked ? "bg-foreground/[0.07] text-foreground" : "hover:bg-muted/40"
                          )}>
                          <span className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setLoyaltyDraft((d) => ({
                                  ...d,
                                  eventTypeIds: checked
                                    ? d.eventTypeIds.filter((id) => id !== svc.id)
                                    : [...d.eventTypeIds, svc.id],
                                }))
                              }
                              className="size-3.5 rounded border-border accent-foreground"
                            />
                            <span className="truncate font-medium">{svc.title}</span>
                          </span>
                          {svc.price !== null && (
                            <span className="tnum shrink-0 font-mono text-[11px] text-muted-foreground">
                              {formatLira(svc.price)}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 border-t border-border/60 pt-3">
                <Button type="button" variant="outline" size="sm" onClick={() => setLoyaltySheetOpen(false)}>
                  {t("cancel")}
                </Button>
                <Button type="submit" size="sm" disabled={updateLoyaltyMutation.isPending}>
                  {updateLoyaltyMutation.isPending ? t("saving") : t("save")}
                </Button>
              </div>
            </form>
          </FluidSheet>
        </>
      )}
    </motion.div>
  );
}
