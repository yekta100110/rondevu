"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import { Input } from "@coss/ui/components/input";
import { Spinner } from "@coss/ui/components/spinner";
import { Switch } from "@coss/ui/components/switch";
import {
  CopyIcon,
  EllipsisIcon,
  MessageCircleIcon,
  PhoneIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
} from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import type {
  WaitlistEntryDto,
  WaitlistOfferDto,
  WaitlistSettingsDto,
  WaitlistSlotDto,
} from "@rondevu/features/waitlist/types";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import {
  WaitlistChannel,
  WaitlistEntryStatus,
  WaitlistOfferStatus,
  WaitlistRankingStrategy,
  WaitlistSlotSource,
  WaitlistSlotStatus,
} from "@rondevu/prisma/enums";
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
import { AnimatePresence, m } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { ManualAnnounceSlotSheet } from "../components/ManualAnnounceSlotSheet";
import {
  buildPublicAnnouncementWhatsAppText,
  channelDisplayLabel,
  formatCountdownMmSs,
  formatDisplayPhone,
  formatSlotDateRangeLabel,
  formatTimeRangesSummary,
  formatWeekdaysSummary,
  toWhatsAppDigits,
} from "../lib/waitlistFormatters";

type PanelTab = "live" | "requests" | "policy";
type EntryStatusFilter = "ACTIVE" | "OFFERED" | "CONFIRMED" | "ALL";

function WaitlistFlowDiagram({
  enabled,
  autoCascadeOnCancel,
  timeoutMinutes,
  maxAttempts,
}: {
  enabled: boolean;
  autoCascadeOnCancel: boolean;
  timeoutMinutes: number;
  maxAttempts: number;
}) {
  const active = enabled && autoCascadeOnCancel;
  return (
    <section className="surface-card rounded-2xl p-4 sm:p-5" aria-label="Sıra akış şeması">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="type-caption font-medium text-foreground">Canlı akış şeması</span>
        <span className="type-micro tnum inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-muted-foreground">
          <span
            aria-hidden="true"
            className={cn(
              "size-1.5 rounded-full",
              active ? "bg-foreground" : "border border-muted-foreground bg-transparent"
            )}
          />
          {active ? "Otomatik aktif" : enabled ? "Manuel akış" : "Kapalı"}
        </span>
      </div>

      <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <div
          className={cn(
            "rounded-xl border px-3 py-2.5 transition-colors",
            active ? "border-foreground/30 bg-muted/35" : "border-border/70 bg-muted/15 opacity-75"
          )}>
          <div className="flex items-center gap-2">
            <span className="type-micro tnum grid size-5 shrink-0 place-items-center rounded-full bg-foreground text-background font-medium">
              1
            </span>
            <span className="type-caption font-medium text-foreground">İptal</span>
          </div>
          <p className="type-micro mt-1 text-muted-foreground">Boşalan randevu saati</p>
        </div>

        <svg
          viewBox="0 0 24 12"
          className="mx-auto hidden h-3 w-6 shrink-0 text-muted-foreground sm:block"
          aria-hidden="true">
          <path
            d="M2 6 H20 M16 2 L20 6 L16 10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div
          className={cn(
            "rounded-xl border px-3 py-2.5 transition-colors",
            active ? "border-foreground/40 bg-muted/45" : "border-border/70 bg-muted/15 opacity-75"
          )}>
          <div className="flex items-center gap-2">
            <span className="type-micro tnum grid size-5 shrink-0 place-items-center rounded-full bg-foreground text-background font-medium">
              2
            </span>
            <span className="type-caption tnum font-medium text-foreground">
              1. Sıradakine {timeoutMinutes} dk teklif
            </span>
          </div>
          <p className="type-micro mt-1 text-muted-foreground">Onay beklenir</p>
        </div>

        <svg
          viewBox="0 0 24 12"
          className="mx-auto hidden h-3 w-6 shrink-0 text-muted-foreground sm:block"
          aria-hidden="true">
          <path
            d="M2 6 H20 M16 2 L20 6 L16 10"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        <div
          className={cn(
            "rounded-xl border px-3 py-2.5 transition-colors",
            active ? "border-foreground/30 bg-muted/35" : "border-border/70 bg-muted/15 opacity-75"
          )}>
          <div className="flex items-center gap-2">
            <span className="type-micro tnum grid size-5 shrink-0 place-items-center rounded-full border border-foreground/50 text-foreground font-medium">
              3
            </span>
            <span className="type-caption font-medium text-foreground">2. Sıraya geçer</span>
          </div>
          <p className="type-micro tnum mt-1 text-muted-foreground">En fazla {maxAttempts} deneme</p>
        </div>
      </div>
    </section>
  );
}

function OfferCountdownRing({ progressPct }: { progressPct: number }) {
  const radius = 7;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - Math.max(0, Math.min(100, progressPct)) / 100);
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 18 18"
      className="size-[18px] shrink-0 -rotate-90 text-foreground"
      aria-hidden="true">
      <circle
        cx="9"
        cy="9"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="2"
      />
      <circle
        cx="9"
        cy="9"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
        className="transition-[stroke-dashoffset] duration-500"
      />
    </svg>
  );
}

function OfferTimelineRow({
  offer,
  nowMs,
  locale,
  t,
}: {
  offer: WaitlistOfferDto;
  nowMs: number;
  locale: string;
  t: (k: string, vars?: Record<string, unknown>) => string;
}) {
  const isPending = offer.status === WaitlistOfferStatus.PENDING;
  const remainingMs = Math.max(0, new Date(offer.expiresAt).getTime() - nowMs);
  const totalMs = Math.max(60_000, new Date(offer.expiresAt).getTime() - new Date(offer.sentAt).getTime());
  const progressPct = Math.max(0, Math.min(100, Math.round((remainingMs / totalMs) * 100)));

  const dotClass =
    offer.status === WaitlistOfferStatus.CONFIRMED
      ? "bg-emerald-500"
      : isPending
        ? "bg-amber-500"
        : offer.status === WaitlistOfferStatus.FAILED
          ? "bg-destructive"
          : "bg-muted-foreground/45";

  const statusText =
    offer.status === WaitlistOfferStatus.CONFIRMED
      ? t("panel_waitlist_step_confirmed")
      : offer.status === WaitlistOfferStatus.DECLINED
        ? t("panel_waitlist_step_declined")
        : offer.status === WaitlistOfferStatus.EXPIRED
          ? t("panel_waitlist_step_expired")
          : offer.status === WaitlistOfferStatus.CANCELLED
            ? t("panel_waitlist_step_cancelled")
            : t("offer_time_remaining", { time: formatCountdownMmSs(remainingMs) });

  const sentTimeLabel = new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(offer.sentAt));

  return (
    <div className="relative flex items-start gap-3 py-2.5 pl-1">
      <div className="relative z-10 mt-1.5 flex flex-col items-center">
        <span className={cn("size-2 rounded-full", dotClass)} />
      </div>
      <div className="min-w-0 flex-1 grid gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-2">
            <span
              className={cn(
                "truncate text-sm",
                isPending ? "font-semibold text-foreground" : "font-medium text-muted-foreground"
              )}>
              {offer.customerName || "—"}
            </span>
            {offer.customerPhone && (
              <span className="type-caption tnum text-muted-foreground">
                {formatDisplayPhone(offer.customerPhone)}
              </span>
            )}
          </div>
          <span
            className={cn(
              "type-caption tnum inline-flex shrink-0 items-center gap-1.5 font-medium",
              isPending ? "text-foreground" : "text-muted-foreground"
            )}>
            {isPending && <OfferCountdownRing progressPct={progressPct} />}
            {statusText}
          </span>
        </div>
        <div className="type-caption tnum text-muted-foreground">
          {sentTimeLabel} · {channelDisplayLabel(offer.channel, locale)}
        </div>
        {isPending && (
          <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-border">
            <div
              className="h-full rounded-full bg-foreground/80 transition-[width] duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function WaitlistPanelView() {
  const { t, i18n } = useLocale();
  const locale = i18n.language || "tr";
  const { reducedMotion } = useAccessibilityPrefs();
  const utils = trpc.useUtils();

  const [activeTab, setActiveTab] = useState<PanelTab>("live");
  const [announceOpen, setAnnounceOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Requests tab filters
  const [searchQuery, setSearchQuery] = useState("");
  const [channelFilter, setChannelFilter] = useState<WaitlistChannel | "ALL">("ALL");
  const [statusFilter, setStatusFilter] = useState<EntryStatusFilter>("ACTIVE");
  const [selectedEntryId, setSelectedEntryId] = useState<number | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Queries
  const statsQuery = trpc.viewer.waitlist.getStats.useQuery(undefined, { refetchInterval: 20_000 });
  const slotsQuery = trpc.viewer.waitlist.listSlots.useQuery(undefined, { refetchInterval: 15_000 });
  const entriesQuery = trpc.viewer.waitlist.listEntries.useQuery(
    {
      status: statusFilter === "ALL" ? undefined : (statusFilter as WaitlistEntryStatus),
      limit: 150,
    },
    { refetchInterval: 20_000 }
  );
  const settingsQuery = trpc.viewer.waitlist.getSettings.useQuery();
  const eventTypesQuery = trpc.viewer.eventTypes.getByViewer.useQuery(undefined, { staleTime: 60_000 });

  // Mutations
  const triggerCascadeMutation = trpc.viewer.waitlist.triggerCascade.useMutation();
  const publishAnnouncementMutation = trpc.viewer.waitlist.publishAnnouncement.useMutation();
  const cancelSlotMutation = trpc.viewer.waitlist.cancelSlot.useMutation();
  const cancelEntryMutation = trpc.viewer.waitlist.cancelEntry.useMutation();
  const updateSettingsMutation = trpc.viewer.waitlist.updateSettings.useMutation();

  // Policy draft state
  const [policyDraft, setPolicyDraft] = useState<WaitlistSettingsDto | null>(null);
  useEffect(() => {
    if (settingsQuery.data) {
      setPolicyDraft(settingsQuery.data);
    }
  }, [settingsQuery.data]);

  const policyDirty = useMemo(() => {
    if (!policyDraft || !settingsQuery.data) return false;
    return JSON.stringify(policyDraft) !== JSON.stringify(settingsQuery.data);
  }, [policyDraft, settingsQuery.data]);

  // 1s ticker when any active offer is pending
  const hasPendingOffers = useMemo(
    () =>
      (slotsQuery.data ?? []).some((slot) =>
        slot.offers.some((o) => o.status === WaitlistOfferStatus.PENDING)
      ),
    [slotsQuery.data]
  );

  useEffect(() => {
    if (!hasPendingOffers) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasPendingOffers]);

  const invalidateAll = async () => {
    await Promise.all([
      utils.viewer.waitlist.getStats.invalidate(),
      utils.viewer.waitlist.listSlots.invalidate(),
      utils.viewer.waitlist.listEntries.invalidate(),
    ]);
  };

  const services = useMemo(() => {
    const groups = eventTypesQuery.data?.eventTypeGroups ?? [];
    const items: Array<{ id: number; title: string; length: number }> = [];
    for (const group of groups) {
      for (const et of group.eventTypes) {
        items.push({ id: et.id, title: et.title, length: et.length });
      }
    }
    return items;
  }, [eventTypesQuery.data]);

  const activeCascadeSlots = useMemo<WaitlistSlotDto[]>(
    () =>
      (slotsQuery.data ?? []).filter(
        (slot) => slot.status === WaitlistSlotStatus.OFFERING || slot.status === WaitlistSlotStatus.OPEN
      ),
    [slotsQuery.data]
  );

  const liveAnnouncements = useMemo<WaitlistSlotDto[]>(
    () => (slotsQuery.data ?? []).filter((slot) => slot.status === WaitlistSlotStatus.ANNOUNCED),
    [slotsQuery.data]
  );

  const filteredEntries = useMemo<WaitlistEntryDto[]>(() => {
    const raw = entriesQuery.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    return raw.filter((entry) => {
      if (channelFilter !== "ALL" && entry.preferredChannel !== channelFilter) return false;
      if (!q) return true;
      return (
        entry.customerName.toLowerCase().includes(q) ||
        entry.customerPhone.toLowerCase().includes(q) ||
        (entry.eventTypeTitle ?? "").toLowerCase().includes(q)
      );
    });
  }, [entriesQuery.data, searchQuery, channelFilter]);

  const selectedEntry = useMemo(
    () => filteredEntries.find((e) => e.id === selectedEntryId) ?? filteredEntries[0] ?? null,
    [filteredEntries, selectedEntryId]
  );

  const handlePassNext = async (slotId: number) => {
    try {
      await triggerCascadeMutation.mutateAsync({ slotId });
      triggerHaptic("selection");
      await invalidateAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    }
  };

  const handleBroadcastNow = async (slotId: number) => {
    try {
      await publishAnnouncementMutation.mutateAsync({ slotId });
      triggerHaptic("success");
      await invalidateAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    }
  };

  const handleCancelSlot = async (slotId: number) => {
    try {
      await cancelSlotMutation.mutateAsync({ slotId });
      triggerHaptic("warning");
      await invalidateAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    }
  };

  const handleRemoveEntry = async (entryId: number) => {
    try {
      await cancelEntryMutation.mutateAsync({ entryId });
      triggerHaptic("warning");
      showToast(t("panel_waitlist_remove_undo"), "success");
      setMobileInspectorOpen(false);
      await invalidateAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    }
  };

  const handleSavePolicy = async () => {
    if (!policyDraft) return;
    try {
      await updateSettingsMutation.mutateAsync({
        enabled: policyDraft.enabled,
        autoCascadeOnCancel: policyDraft.autoCascadeOnCancel,
        autoCascadeOnReschedule: policyDraft.autoCascadeOnReschedule,
        allowPublicAnnouncement: policyDraft.allowPublicAnnouncement,
        autoAnnounceWhenQueueEmpty: policyDraft.autoAnnounceWhenQueueEmpty,
        defaultChannel: policyDraft.defaultChannel,
        offerTimeoutMinutes: policyDraft.offerTimeoutMinutes,
        maxCascadeAttempts: policyDraft.maxCascadeAttempts,
        maxActiveEntriesPerCustomer: policyDraft.maxActiveEntriesPerCustomer,
        requirePhoneOtp: policyDraft.requirePhoneOtp,
        rankingStrategy: policyDraft.rankingStrategy,
      });
      triggerHaptic("success");
      showToast(t("panel_waitlist_policy_saved"), "success");
      await utils.viewer.waitlist.getSettings.invalidate();
    } catch (err) {
      showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
    }
  };

  const copyToClipboard = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text);
      triggerHaptic("success");
      showToast(msg, "success");
    } catch {
      showToast(t("something_went_wrong"), "error");
    }
  };

  const stats = statsQuery.data;
  const activeCount = stats?.activeEntries ?? 0;
  const pendingCount = stats?.offeredEntries ?? 0;
  const recoveredCount = stats?.filledSlots ?? 0;
  const conversionLabel =
    stats?.conversionRate !== null && stats?.conversionRate !== undefined
      ? `%${Math.round(stats.conversionRate * 100)}`
      : "—";

  const sourceLabel = (source: WaitlistSlotSource) => {
    if (source === WaitlistSlotSource.CANCELLATION) return t("panel_waitlist_source_cancel");
    if (source === WaitlistSlotSource.RESCHEDULE) return t("panel_waitlist_source_reschedule");
    return t("panel_waitlist_source_manual");
  };

  const renderInspectorContent = (entry: WaitlistEntryDto) => (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <p className="type-title-3 font-semibold text-foreground">{entry.customerName}</p>
        <p className="type-callout tnum text-muted-foreground">{formatDisplayPhone(entry.customerPhone)}</p>
      </div>

      <div className="grid divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <span className="type-caption text-muted-foreground">{t("waitlist_service_label")}</span>
          <span className="type-callout text-right font-medium text-foreground">
            {entry.eventTypeTitle || "—"}
          </span>
        </div>
        {entry.preferredStaffName && (
          <div className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="type-caption text-muted-foreground">{t("waitlist_staff_label")}</span>
            <span className="type-callout text-right font-medium text-foreground">
              {entry.preferredStaffName}
            </span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <span className="type-caption text-muted-foreground">{t("waitlist_summary_date_time")}</span>
          <span className="type-callout tnum text-right font-medium text-foreground">
            {formatWeekdaysSummary(entry.daysOfWeek, locale)} ·{" "}
            {formatTimeRangesSummary(entry.timeRanges, t("waitlist_time_all_day"))}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-3 py-2.5">
          <span className="type-caption text-muted-foreground">{t("panel_waitlist_col_channel")}</span>
          <span className="type-callout text-right font-medium text-foreground">
            {channelDisplayLabel(entry.preferredChannel, locale)}
          </span>
        </div>
        {entry.notes && (
          <div className="grid gap-1 py-2.5">
            <span className="type-caption text-muted-foreground">{t("panel_waitlist_inspector_notes")}</span>
            <p className="type-footnote text-foreground">{entry.notes}</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <a
          href={`https://wa.me/${toWhatsAppDigits(entry.customerPhone)}`}
          target="_blank"
          rel="noreferrer"
          className="tactile inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-accent/50">
          <MessageCircleIcon className="size-4" />
          WhatsApp
        </a>
        <a
          href={`tel:${entry.customerPhone}`}
          className="tactile inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-accent/50">
          <PhoneIcon className="size-4" />
          {t("waitlist_channel_call")}
        </a>
      </div>

      {(entry.status === WaitlistEntryStatus.ACTIVE || entry.status === WaitlistEntryStatus.OFFERED) && (
        <Button
          type="button"
          variant="outline"
          onClick={() => void handleRemoveEntry(entry.id)}
          disabled={cancelEntryMutation.isPending}
          className="w-full text-destructive hover:text-destructive">
          <Trash2Icon className="size-4" />
          {t("panel_waitlist_remove_entry")}
        </Button>
      )}
    </div>
  );

  return (
    <div className="mx-auto grid w-full max-w-[1280px] gap-5 pb-20">
      {/* A. Unified 52px Page Header */}
      <header className="flex min-h-[52px] flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="type-title-2 font-semibold text-foreground">{t("nav_waitlist")}</h1>
          <p className="type-caption tnum text-muted-foreground">
            {t("panel_waitlist_subtitle", { active: activeCount, pending: pendingCount })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              triggerHaptic("selection");
              setActiveTab("policy");
            }}>
            <SettingsIcon className="size-3.5" />
            {t("panel_waitlist_policy_cta")}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              triggerHaptic("selection");
              setAnnounceOpen(true);
            }}>
            <PlusIcon className="size-3.5" />
            {t("panel_waitlist_announce_cta")}
          </Button>
        </div>
      </header>

      {/* B. 44px Hairline Telemetry Strip (Zero Card Wall) */}
      <section className="grid grid-cols-2 divide-y divide-[var(--hairline)] border-y border-[var(--hairline)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="flex items-center justify-between px-3 py-2.5 sm:px-4">
          <span className="type-caption text-muted-foreground">{t("panel_waitlist_kpi_active")}</span>
          <span className="tnum text-sm font-semibold text-foreground">{activeCount}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setActiveTab("live");
          }}
          className="flex items-center justify-between px-3 py-2.5 text-left transition-colors hover:bg-foreground/[0.03] sm:px-4">
          <span className="inline-flex items-center gap-1.5 type-caption text-muted-foreground">
            <span className="size-2 rounded-full bg-amber-500" aria-hidden="true" />
            {t("panel_waitlist_kpi_pending")}
          </span>
          <span className="tnum text-sm font-semibold text-foreground">{pendingCount}</span>
        </button>
        <div className="flex items-center justify-between px-3 py-2.5 sm:px-4">
          <span className="inline-flex items-center gap-1.5 type-caption text-muted-foreground">
            <span className="size-2 rounded-full bg-emerald-500" aria-hidden="true" />
            {t("panel_waitlist_kpi_recovered")}
          </span>
          <span className="tnum text-sm font-semibold text-foreground">{recoveredCount}</span>
        </div>
        <div className="flex items-center justify-between px-3 py-2.5 sm:px-4">
          <span className="type-caption text-muted-foreground">{t("panel_waitlist_kpi_conversion")}</span>
          <span className="tnum text-sm font-semibold text-foreground">{conversionLabel}</span>
        </div>
      </section>

      {/* C. 3-Tab Segmented Workspace */}
      <div>
        <FluidSegmentedControl<PanelTab>
          value={activeTab}
          onChange={setActiveTab}
          ariaLabel={t("nav_waitlist")}
          options={[
            { value: "live", label: t("panel_waitlist_tab_live") },
            { value: "requests", label: t("panel_waitlist_tab_requests") },
            { value: "policy", label: t("panel_waitlist_tab_policy") },
          ]}
        />
      </div>

      {/* Tab 1: Live Activity */}
      {activeTab === "live" && (
        <div className="grid gap-6">
          {slotsQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Spinner className="size-5" />
            </div>
          ) : activeCascadeSlots.length === 0 && liveAnnouncements.length === 0 ? (
            <PanelEmptyState
              variant="first-use"
              sketch="timeline"
              title={t("panel_waitlist_live_empty_title")}
              description={t("panel_waitlist_live_empty_desc")}
              primaryAction={
                <Button size="sm" onClick={() => setAnnounceOpen(true)}>
                  <PlusIcon className="size-3.5" />
                  {t("panel_waitlist_announce_cta")}
                </Button>
              }
            />
          ) : (
            <>
              {activeCascadeSlots.length > 0 && (
                <section className="grid gap-3">
                  <h2 className="type-caption font-medium text-muted-foreground">
                    {t("panel_waitlist_active_section_title")}
                  </h2>
                  <div className="grid gap-3">
                    {activeCascadeSlots.map((slot) => {
                      const slotLabel = formatSlotDateRangeLabel(
                        slot.startTime,
                        slot.endTime,
                        slot.timeZone,
                        locale
                      );
                      return (
                        <article key={slot.id} className="surface-card grid gap-4 rounded-2xl p-4 sm:p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0 grid gap-1">
                              <div className="flex items-center gap-2">
                                <span
                                  className="size-2 shrink-0 rounded-full bg-amber-500"
                                  aria-hidden="true"
                                />
                                <h3 className="type-title-3 tnum font-semibold text-foreground">
                                  {slotLabel.fullLabel}
                                </h3>
                              </div>
                              <p className="type-footnote text-muted-foreground">
                                {[slot.eventTypeTitle, slot.staffName, sourceLabel(slot.source)]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>

                            <OriginPopover
                              align="end"
                              trigger={
                                <Button type="button" variant="ghost" size="icon" aria-label="İşlemler">
                                  <EllipsisIcon className="size-4" />
                                </Button>
                              }>
                              {(close) => (
                                <div className="grid min-w-[190px] gap-0.5 p-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      void handlePassNext(slot.id);
                                    }}
                                    className="rounded-lg px-2.5 py-2 text-left text-sm text-foreground hover:bg-accent">
                                    {t("panel_waitlist_pass_next")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      void handleBroadcastNow(slot.id);
                                    }}
                                    className="rounded-lg px-2.5 py-2 text-left text-sm text-foreground hover:bg-accent">
                                    {t("panel_waitlist_broadcast_now")}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      void handleCancelSlot(slot.id);
                                    }}
                                    className="rounded-lg px-2.5 py-2 text-left text-sm text-destructive hover:bg-destructive/10">
                                    {t("panel_waitlist_stop_offer")}
                                  </button>
                                </div>
                              )}
                            </OriginPopover>
                          </div>

                          {/* Cascade Timeline Stepper */}
                          {slot.offers.length > 0 && (
                            <div className="relative grid border-t border-[var(--hairline)] pt-2">
                              <div
                                aria-hidden="true"
                                className="absolute top-6 bottom-5 left-[7px] w-px bg-[var(--hairline)]"
                              />
                              {slot.offers.map((offer) => (
                                <OfferTimelineRow
                                  key={offer.id}
                                  offer={offer}
                                  nowMs={nowMs}
                                  locale={locale}
                                  t={t}
                                />
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--hairline)] pt-3">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={triggerCascadeMutation.isPending}
                              onClick={() => void handlePassNext(slot.id)}>
                              {t("panel_waitlist_pass_next")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={publishAnnouncementMutation.isPending}
                              onClick={() => void handleBroadcastNow(slot.id)}>
                              {t("panel_waitlist_broadcast_now")}
                            </Button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}

              {liveAnnouncements.length > 0 && (
                <section className="grid gap-3">
                  <h2 className="type-caption font-medium text-muted-foreground">
                    {t("panel_waitlist_public_section_title")}
                  </h2>
                  <div className="surface-card divide-y divide-[var(--hairline)] rounded-2xl">
                    {liveAnnouncements.map((slot) => {
                      const slotLabel = formatSlotDateRangeLabel(
                        slot.startTime,
                        slot.endTime,
                        slot.timeZone,
                        locale
                      );
                      const shareUrl = `${WEBAPP_URL}/bos-randevu/${slot.publicToken}`;
                      const waText = buildPublicAnnouncementWhatsAppText({
                        startTime: slot.startTime,
                        endTime: slot.endTime,
                        timeZone: slot.timeZone,
                        serviceTitle: slot.eventTypeTitle,
                        staffName: slot.staffName,
                        shareUrl,
                        note: slot.announcementNote,
                        locale,
                      });
                      return (
                        <div
                          key={slot.id}
                          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span
                              className="mt-1.5 size-2 shrink-0 rounded-full bg-emerald-500"
                              aria-hidden="true"
                            />
                            <div className="min-w-0">
                              <p className="type-callout tnum font-semibold text-foreground">
                                {slotLabel.fullLabel}
                              </p>
                              <p className="type-caption text-muted-foreground">
                                {[slot.eventTypeTitle, slot.staffName, slot.announcementNote]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void copyToClipboard(shareUrl, t("link_copied"))}>
                              <CopyIcon className="size-3.5" />
                              {t("panel_waitlist_copy_link")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void copyToClipboard(waText, t("panel_waitlist_wa_copied"))}>
                              <MessageCircleIcon className="size-3.5" />
                              {t("panel_waitlist_copy_wa_text")}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={cancelSlotMutation.isPending}
                              onClick={() => void handleCancelSlot(slot.id)}
                              className="text-muted-foreground hover:text-destructive">
                              {t("panel_waitlist_unpublish")}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* Tab 2: Waitlist Requests (8+4 Desktop / Single Column Mobile) */}
      {activeTab === "requests" && (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("panel_waitlist_search_placeholder")}
              className="w-full sm:max-w-[260px]"
            />
            <select
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as WaitlistChannel | "ALL")}
              className="h-9 rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              <option value="ALL">{t("panel_waitlist_all_channels")}</option>
              <option value={WaitlistChannel.WHATSAPP}>{t("waitlist_channel_whatsapp")}</option>
              <option value={WaitlistChannel.VOICE}>{t("waitlist_channel_call")}</option>
              <option value={WaitlistChannel.BOTH}>{t("waitlist_channel_both")}</option>
            </select>
            <FluidSegmentedControl<EntryStatusFilter>
              size="sm"
              value={statusFilter}
              onChange={setStatusFilter}
              ariaLabel={t("panel_waitlist_col_status")}
              options={[
                { value: "ACTIVE", label: t("panel_waitlist_status_active") },
                { value: "OFFERED", label: t("panel_waitlist_status_offered") },
                { value: "CONFIRMED", label: t("panel_waitlist_status_confirmed") },
                { value: "ALL", label: t("panel_waitlist_status_all") },
              ]}
            />
          </div>

          {entriesQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Spinner className="size-5" />
            </div>
          ) : filteredEntries.length === 0 ? (
            <PanelEmptyState
              variant="first-use"
              sketch="timeline"
              title={t("panel_waitlist_requests_empty_title")}
              description={t("panel_waitlist_requests_empty_desc")}
            />
          ) : (
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="surface-card divide-y divide-[var(--hairline)] overflow-hidden rounded-2xl lg:col-span-8">
                {filteredEntries.map((entry) => {
                  const isSelected = selectedEntry?.id === entry.id;
                  const statusDot =
                    entry.status === WaitlistEntryStatus.CONFIRMED
                      ? "bg-emerald-500"
                      : entry.status === WaitlistEntryStatus.OFFERED
                        ? "bg-amber-500"
                        : "bg-muted-foreground/50";
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic("selection");
                        setSelectedEntryId(entry.id);
                        setMobileInspectorOpen(true);
                      }}
                      className={cn(
                        "grid w-full grid-cols-1 gap-1.5 px-4 py-3.5 text-left transition-colors sm:grid-cols-12 sm:items-center sm:gap-3",
                        isSelected ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.03]"
                      )}>
                      <div className="min-w-0 sm:col-span-4">
                        <p className="truncate text-sm font-medium text-foreground">{entry.customerName}</p>
                        <p className="type-caption tnum text-muted-foreground">
                          {formatDisplayPhone(entry.customerPhone)}
                        </p>
                      </div>
                      <div className="min-w-0 sm:col-span-3">
                        <p className="truncate text-sm text-foreground">{entry.eventTypeTitle || "—"}</p>
                        {entry.preferredStaffName && (
                          <p className="type-caption truncate text-muted-foreground">
                            {entry.preferredStaffName}
                          </p>
                        )}
                      </div>
                      <div className="min-w-0 sm:col-span-3">
                        <p className="type-caption tnum truncate text-foreground">
                          {formatWeekdaysSummary(entry.daysOfWeek, locale)}
                        </p>
                        <p className="type-caption tnum truncate text-muted-foreground">
                          {formatTimeRangesSummary(entry.timeRanges, t("waitlist_time_all_day"))}
                        </p>
                      </div>
                      <div className="flex items-center justify-between gap-2 sm:col-span-2 sm:justify-end">
                        <span className="inline-flex items-center gap-1.5 type-caption text-muted-foreground">
                          <span className={cn("size-2 rounded-full", statusDot)} aria-hidden="true" />
                          {channelDisplayLabel(entry.preferredChannel, locale)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Desktop Parallel Scrim-less Inspector (4/12) */}
              <aside className="hidden lg:col-span-4 lg:block">
                {selectedEntry && (
                  <div className="surface-card sticky top-6 rounded-2xl p-5">
                    {renderInspectorContent(selectedEntry)}
                  </div>
                )}
              </aside>
            </div>
          )}

          {/* Mobile Inspector Sheet */}
          <div className="lg:hidden">
            <FluidSheet
              open={mobileInspectorOpen && Boolean(selectedEntry)}
              onOpenChange={setMobileInspectorOpen}
              side="bottom"
              modal
              title={t("panel_waitlist_inspector_title")}>
              {selectedEntry && renderInspectorContent(selectedEntry)}
            </FluidSheet>
          </div>
        </div>
      )}

      {/* Tab 3: Policy Settings */}
      {activeTab === "policy" && policyDraft && (
        <div className="grid max-w-[760px] gap-6">
          <WaitlistFlowDiagram
            enabled={policyDraft.enabled}
            autoCascadeOnCancel={policyDraft.autoCascadeOnCancel}
            timeoutMinutes={policyDraft.offerTimeoutMinutes}
            maxAttempts={policyDraft.maxCascadeAttempts}
          />
          <section className="surface-card grid divide-y divide-[var(--hairline)] rounded-2xl px-5">
            <div className="flex items-center justify-between gap-4 py-4">
              <div className="grid gap-0.5">
                <p className="text-sm font-medium text-foreground">{t("panel_waitlist_policy_enable")}</p>
                <p className="type-caption text-muted-foreground">{t("panel_waitlist_policy_enable_desc")}</p>
              </div>
              <Switch
                checked={policyDraft.enabled}
                onCheckedChange={(checked) => setPolicyDraft({ ...policyDraft, enabled: checked })}
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-4">
              <div className="grid gap-0.5">
                <p className="text-sm font-medium text-foreground">
                  {t("panel_waitlist_policy_auto_cancel")}
                </p>
                <p className="type-caption text-muted-foreground">
                  {t("panel_waitlist_policy_auto_cancel_desc")}
                </p>
              </div>
              <Switch
                checked={policyDraft.autoCascadeOnCancel}
                onCheckedChange={(checked) =>
                  setPolicyDraft({ ...policyDraft, autoCascadeOnCancel: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-4">
              <div className="grid gap-0.5">
                <p className="text-sm font-medium text-foreground">
                  {t("panel_waitlist_policy_auto_reschedule")}
                </p>
                <p className="type-caption text-muted-foreground">
                  {t("panel_waitlist_policy_auto_reschedule_desc")}
                </p>
              </div>
              <Switch
                checked={policyDraft.autoCascadeOnReschedule}
                onCheckedChange={(checked) =>
                  setPolicyDraft({ ...policyDraft, autoCascadeOnReschedule: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-4">
              <div className="grid gap-0.5">
                <p className="text-sm font-medium text-foreground">
                  {t("panel_waitlist_policy_require_otp")}
                </p>
                <p className="type-caption text-muted-foreground">
                  {t("panel_waitlist_policy_require_otp_desc")}
                </p>
              </div>
              <Switch
                checked={policyDraft.requirePhoneOtp}
                onCheckedChange={(checked) => setPolicyDraft({ ...policyDraft, requirePhoneOtp: checked })}
              />
            </div>
          </section>

          <section className="surface-card grid gap-4 rounded-2xl p-5">
            <div className="grid gap-1">
              <p className="text-sm font-medium text-foreground">{t("panel_waitlist_policy_timeout")}</p>
              <p className="type-caption text-muted-foreground">{t("panel_waitlist_policy_timeout_desc")}</p>
            </div>
            <FluidSegmentedControl<string>
              value={String(policyDraft.offerTimeoutMinutes)}
              onChange={(val) => setPolicyDraft({ ...policyDraft, offerTimeoutMinutes: Number(val) })}
              options={[
                { value: "5", label: "5 dk" },
                { value: "10", label: "10 dk" },
                { value: "15", label: "15 dk" },
                { value: "30", label: "30 dk" },
              ]}
            />

            <div className="grid gap-4 border-t border-[var(--hairline)] pt-4 sm:grid-cols-2">
              <label className="grid gap-1.5">
                <span className="type-caption text-muted-foreground">
                  {t("panel_waitlist_policy_max_attempts")}
                </span>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={policyDraft.maxCascadeAttempts}
                  onChange={(e) =>
                    setPolicyDraft({
                      ...policyDraft,
                      maxCascadeAttempts: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                    })
                  }
                  className="tnum"
                />
              </label>
              <label className="grid gap-1.5">
                <span className="type-caption text-muted-foreground">
                  {t("panel_waitlist_policy_max_entries")}
                </span>
                <Input
                  type="number"
                  min={1}
                  max={10}
                  value={policyDraft.maxActiveEntriesPerCustomer}
                  onChange={(e) =>
                    setPolicyDraft({
                      ...policyDraft,
                      maxActiveEntriesPerCustomer: Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                    })
                  }
                  className="tnum"
                />
              </label>
            </div>
          </section>

          <section className="surface-card grid gap-4 rounded-2xl p-5">
            <p className="text-sm font-medium text-foreground">{t("panel_waitlist_policy_channel")}</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {(
                [
                  { value: WaitlistChannel.WHATSAPP, label: t("waitlist_channel_whatsapp") },
                  { value: WaitlistChannel.VOICE, label: t("waitlist_channel_call") },
                  { value: WaitlistChannel.BOTH, label: t("waitlist_channel_both") },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setPolicyDraft({ ...policyDraft, defaultChannel: opt.value });
                  }}
                  className={cn(
                    "tactile flex h-11 items-center justify-center rounded-xl border text-sm font-medium transition-colors",
                    policyDraft.defaultChannel === opt.value
                      ? "border-foreground bg-foreground text-background"
                      : "border-border text-foreground hover:bg-accent/50"
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid gap-2 border-t border-[var(--hairline)] pt-4">
              <p className="text-sm font-medium text-foreground">{t("panel_waitlist_policy_ranking")}</p>
              {(
                [
                  {
                    value: WaitlistRankingStrategy.FIFO,
                    title: t("panel_waitlist_policy_fifo"),
                    desc: t("panel_waitlist_policy_fifo_desc"),
                  },
                  {
                    value: WaitlistRankingStrategy.SPECIFICITY_FIRST,
                    title: t("panel_waitlist_policy_exact_fit"),
                    desc: t("panel_waitlist_policy_exact_fit_desc"),
                  },
                  {
                    value: WaitlistRankingStrategy.LOYALTY_FIRST,
                    title: t("panel_waitlist_policy_loyal"),
                    desc: t("panel_waitlist_policy_loyal_desc"),
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setPolicyDraft({ ...policyDraft, rankingStrategy: opt.value });
                  }}
                  className={cn(
                    "tactile grid gap-0.5 rounded-xl border px-3.5 py-3 text-left transition-colors",
                    policyDraft.rankingStrategy === opt.value
                      ? "border-foreground bg-foreground/[0.06]"
                      : "border-border hover:bg-accent/40"
                  )}>
                  <span className="text-sm font-medium text-foreground">{opt.title}</span>
                  <span className="type-caption text-muted-foreground">{opt.desc}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="surface-card grid divide-y divide-[var(--hairline)] rounded-2xl px-5">
            <div className="flex items-center justify-between gap-4 py-4">
              <div className="grid gap-0.5">
                <p className="text-sm font-medium text-foreground">
                  {t("panel_waitlist_policy_public_allow")}
                </p>
                <p className="type-caption text-muted-foreground">
                  {t("panel_waitlist_policy_public_allow_desc")}
                </p>
              </div>
              <Switch
                checked={policyDraft.allowPublicAnnouncement}
                onCheckedChange={(checked) =>
                  setPolicyDraft({ ...policyDraft, allowPublicAnnouncement: checked })
                }
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-4">
              <div className="grid gap-0.5">
                <p className="text-sm font-medium text-foreground">
                  {t("panel_waitlist_policy_auto_announce")}
                </p>
                <p className="type-caption text-muted-foreground">
                  {t("panel_waitlist_policy_auto_announce_desc")}
                </p>
              </div>
              <Switch
                checked={policyDraft.autoAnnounceWhenQueueEmpty}
                onCheckedChange={(checked) =>
                  setPolicyDraft({ ...policyDraft, autoAnnounceWhenQueueEmpty: checked })
                }
              />
            </div>
          </section>

          {/* Sticky Floating SaveBar */}
          <AnimatePresence>
            {policyDirty && (
              <m.div
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                className="material-regular sticky bottom-4 z-20 flex items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] px-4 py-3 shadow-lg">
                <span className="type-caption text-muted-foreground">{t("unsaved_changes")}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => settingsQuery.data && setPolicyDraft(settingsQuery.data)}>
                    {t("undo")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={updateSettingsMutation.isPending}
                    onClick={() => void handleSavePolicy()}>
                    {updateSettingsMutation.isPending ? <Spinner className="size-3.5" /> : t("save")}
                  </Button>
                </div>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <ManualAnnounceSlotSheet
        open={announceOpen}
        onOpenChange={setAnnounceOpen}
        services={services}
        onPublished={() => void invalidateAll()}
      />
    </div>
  );
}

export default WaitlistPanelView;
