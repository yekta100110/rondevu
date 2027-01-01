"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import { cn } from "@coss/ui/lib/utils";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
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
import { m } from "framer-motion";
import {
  BellIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  SettingsIcon,
  StarIcon,
  UserIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ReviewSettingsSection } from "./ReviewSettingsSection";

type RatingBucket = "all" | "high" | "mid" | "low";

function formatWhatsappHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `90${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

export function FeedbackTabView({ onNavigateCustomer }: { onNavigateCustomer?: (query: string) => void }) {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const utils = trpc.useUtils();
  const dateLocale = i18n.language === "en" ? "en-GB" : "tr-TR";

  const [ratingBucket, setRatingBucket] = useState<RatingBucket>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [staffUserId, setStaffUserId] = useState<number | undefined>(undefined);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [settingsSheetOpen, setSettingsSheetOpen] = useState(false);
  const [staffPopoverOpen, setStaffPopoverOpen] = useState(false);

  const query = trpc.viewer.dashboardHome.listReviews.useQuery({
    ratingBucket,
    readStatus: unreadOnly ? "unread" : "all",
    ...(staffUserId ? { staffUserId } : {}),
  });

  const markReadMutation = trpc.viewer.dashboardHome.markReviewRead.useMutation({
    onSuccess: async () => {
      await utils.viewer.dashboardHome.listReviews.invalidate();
    },
    onError: () => {
      showToast(t("something_went_wrong"), "error");
    },
  });

  const items = query.data?.items ?? [];

  const distribution = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const item of items) {
      if (item.rating >= 1 && item.rating <= 5) {
        counts[item.rating] = (counts[item.rating] ?? 0) + 1;
      }
    }
    return counts;
  }, [items]);

  useEffect(() => {
    if (items.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !items.some((i) => i.id === selectedId)) {
      setSelectedId(items[0].id);
    }
  }, [items, selectedId]);

  const selected = items.find((i) => i.id === selectedId) ?? null;

  const selectedStaffName = useMemo(() => {
    if (!staffUserId) return t("all_staff");
    return query.data?.staffOptions?.find((s) => s.id === staffUserId)?.name ?? t("all_staff");
  }, [staffUserId, query.data?.staffOptions, t]);

  const handleToggleRead = (reviewId: number, nextRead: boolean) => {
    triggerHaptic("selection");
    markReadMutation.mutate(
      { reviewId, isRead: nextRead },
      {
        onSuccess: () => {
          showToast(nextRead ? t("feedback_marked_read") : t("feedback_marked_unread"), "success");
        },
      }
    );
  };

  const renderDetailContent = () => {
    if (!selected) return null;
    return (
      <div className="grid gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="type-title-2 tnum text-foreground">{selected.rating} / 5</span>
              <div className="flex items-center gap-0.5" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((star) => (
                  <StarIcon
                    key={star}
                    className={cn(
                      "size-3.5",
                      star <= selected.rating ? "fill-foreground text-foreground" : "text-muted-foreground/25"
                    )}
                  />
                ))}
              </div>
            </div>
            <h3 className="type-title-3 mt-2 truncate text-foreground">{selected.customerName}</h3>
            <p className="type-caption tnum text-muted-foreground">
              {new Date(selected.createdAt).toLocaleDateString(dateLocale, {
                day: "numeric",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
          <span className="type-micro shrink-0 text-muted-foreground">
            {selected.isPublic ? t("review_mode_public") : t("review_mode_internal")}
          </span>
        </div>

        {selected.comment ? (
          <p className="type-body max-w-[52ch] leading-relaxed text-foreground">{selected.comment}</p>
        ) : (
          <p className="type-footnote text-muted-foreground">{t("feedback_no_comment")}</p>
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-border/60 pt-3.5 type-caption">
          {selected.staffName ? (
            <>
              <dt className="text-muted-foreground">{t("team_step_staff")}</dt>
              <dd className="font-medium text-foreground">{selected.staffName}</dd>
            </>
          ) : null}
          {selected.serviceTitle ? (
            <>
              <dt className="text-muted-foreground">{t("service")}</dt>
              <dd className="font-medium text-foreground">{selected.serviceTitle}</dd>
            </>
          ) : null}
          {selected.customerPhone ? (
            <>
              <dt className="text-muted-foreground">{t("phone")}</dt>
              <dd className="tnum font-mono text-foreground">{selected.customerPhone}</dd>
            </>
          ) : null}
          {selected.customerEmail ? (
            <>
              <dt className="text-muted-foreground">{t("email")}</dt>
              <dd className="truncate text-foreground">{selected.customerEmail}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">{t("feedback_notification_status")}</dt>
          <dd className="inline-flex items-center gap-1 text-foreground">
            <BellIcon className="size-3 text-muted-foreground" />
            {selected.notifiedAt ? t("feedback_notified") : t("feedback_not_notified")}
          </dd>
        </dl>

        {(selected.customerPhone || selected.customerEmail) && (
          <div className="flex flex-wrap gap-2 border-t border-border/60 pt-3.5">
            {selected.customerPhone ? (
              <>
                <Button
                  size="xs"
                  variant="outline"
                  render={
                    <a
                      href={formatWhatsappHref(selected.customerPhone)}
                      target="_blank"
                      rel="noreferrer noopener"
                    />
                  }>
                  <MessageCircleIcon className="size-3.5" />
                  {t("feedback_whatsapp_cta")}
                </Button>
                <Button size="xs" variant="outline" render={<a href={`tel:${selected.customerPhone}`} />}>
                  <PhoneIcon className="size-3.5" />
                  {t("feedback_call_cta")}
                </Button>
              </>
            ) : null}
            {selected.customerEmail ? (
              <Button size="xs" variant="outline" render={<a href={`mailto:${selected.customerEmail}`} />}>
                <MailIcon className="size-3.5" />
                {t("email")}
              </Button>
            ) : null}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3.5">
          <Button
            type="button"
            size="sm"
            variant={selected.isRead ? "outline" : "default"}
            disabled={markReadMutation.isPending}
            onClick={() => handleToggleRead(selected.id, !selected.isRead)}>
            <CheckCircle2Icon className="size-3.5" />
            {selected.isRead ? t("feedback_mark_unread_btn") : t("feedback_mark_read_btn")}
          </Button>
          {onNavigateCustomer ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onNavigateCustomer(selected.customerPhone || selected.customerName)}>
              <UserIcon className="size-3.5" />
              {t("feedback_go_to_customer")}
            </Button>
          ) : null}
        </div>
      </div>
    );
  };

  if (query.isLoading) {
    return (
      <div className="grid gap-4">
        <div className="h-24 animate-pulse rounded-xl border border-border bg-card" />
        <div className="grid gap-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-20 animate-pulse rounded-xl border border-border bg-card" />
          ))}
        </div>
      </div>
    );
  }

  if (query.isError) {
    return (
      <PanelEmptyState
        title={t("feedback_load_error_title")}
        description={t("feedback_load_error_desc")}
        primaryAction={
          <Button size="sm" variant="outline" onClick={() => void query.refetch()}>
            {t("try_again")}
          </Button>
        }
      />
    );
  }

  if ((query.data?.totalCount ?? 0) === 0) {
    return (
      <>
        <PanelEmptyState
          variant="first-use"
          sketch="feedback"
          title={t("feedback_empty_title")}
          description={t("feedback_empty_desc")}
          primaryAction={
            <Button
              size="sm"
              onClick={() => {
                triggerHaptic("light");
                setSettingsSheetOpen(true);
              }}>
              <SettingsIcon className="size-4" />
              {t("feedback_open_settings")}
            </Button>
          }
        />
        <FluidSheet
          open={settingsSheetOpen}
          onOpenChange={setSettingsSheetOpen}
          side="responsive"
          title={t("review_settings_title")}
          description={t("review_settings_description")}
          closeLabel={t("close")}>
          <ReviewSettingsSection embedded onSaved={() => setSettingsSheetOpen(false)} />
        </FluidSheet>
      </>
    );
  }

  const totalItemsInView = Math.max(1, items.length);

  return (
    <div className="grid gap-4">
      {/* Unified Summary Strip */}
      <div className="grid grid-cols-1 divide-y divide-border/60 rounded-xl border border-border bg-card sm:grid-cols-[1.2fr_0.9fr_0.9fr] sm:divide-x sm:divide-y-0">
        {/* Cell 1: Average & Distribution */}
        <div className="flex items-center justify-between gap-4 p-4">
          <div>
            <p className="type-caption text-muted-foreground">{t("feedback_kpi_average")}</p>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="type-title-2 tnum text-foreground">
                {(query.data?.averageRating ?? 0).toLocaleString(dateLocale, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}
              </span>
              <span className="type-caption text-muted-foreground">/ 5</span>
            </div>
          </div>
          <div className="grid min-w-[132px] gap-1" aria-label="Yıldız dağılımı">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = distribution[star] ?? 0;
              const pct = Math.round((count / totalItemsInView) * 100);
              return (
                <div key={star} className="flex items-center gap-1.5">
                  <span className="tnum inline-flex w-5 items-center justify-end gap-0.5 font-mono text-[10px] text-muted-foreground">
                    {star}
                    <StarIcon className="size-2.5 fill-current" aria-hidden="true" />
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <m.div
                      initial={reducedMotion ? false : { width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                      className="h-full rounded-full bg-foreground"
                    />
                  </div>
                  <span className="tnum w-5 text-right font-mono text-[10px] text-muted-foreground">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cell 2: Total */}
        <div className="p-4">
          <p className="type-caption text-muted-foreground">{t("feedback_kpi_total")}</p>
          <p className="type-title-2 tnum mt-1 text-foreground">{query.data?.totalCount ?? 0}</p>
        </div>

        {/* Cell 3: Unread (Interactive Toggle) */}
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setUnreadOnly((v) => !v);
          }}
          className={cn(
            "tactile p-4 text-left transition-colors",
            unreadOnly ? "bg-accent/70" : "hover:bg-accent/40"
          )}>
          <p className="type-caption text-muted-foreground">{t("feedback_kpi_unread")}</p>
          <p className="type-title-2 tnum mt-1 text-foreground">{query.data?.unreadCount ?? 0}</p>
        </button>
      </div>

      {/* Unboxed Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <FluidSegmentedControl<RatingBucket>
            size="sm"
            value={ratingBucket}
            onChange={setRatingBucket}
            ariaLabel={t("feedback_filter_rating")}
            options={[
              { value: "all", label: t("all") },
              { value: "high", label: "4–5" },
              { value: "mid", label: "3" },
              { value: "low", label: "1–2" },
            ]}
          />
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setUnreadOnly((v) => !v);
            }}
            className={cn(
              "tactile inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 type-caption font-medium transition-colors",
              unreadOnly
                ? "border-foreground bg-foreground text-background"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}>
            {t("feedback_status_unread")}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {query.data?.staffOptions && query.data.staffOptions.length > 0 ? (
            <OriginPopover
              open={staffPopoverOpen}
              onOpenChange={setStaffPopoverOpen}
              align="end"
              trigger={
                <Button size="sm" variant="outline" className="gap-1.5">
                  <span className="max-w-[140px] truncate">{selectedStaffName}</span>
                  <ChevronDownIcon className="size-3.5 text-muted-foreground" />
                </Button>
              }>
              <div className="w-48 p-1">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setStaffUserId(undefined);
                    setStaffPopoverOpen(false);
                  }}
                  className={cn(
                    "tactile flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left type-caption transition-colors",
                    !staffUserId
                      ? "bg-accent font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                  )}>
                  {t("all_staff")}
                </button>
                {query.data.staffOptions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setStaffUserId(s.id);
                      setStaffPopoverOpen(false);
                    }}
                    className={cn(
                      "tactile flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left type-caption transition-colors",
                      staffUserId === s.id
                        ? "bg-accent font-medium text-foreground"
                        : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                    )}>
                    <span className="truncate">{s.name}</span>
                  </button>
                ))}
              </div>
            </OriginPopover>
          ) : null}

          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              triggerHaptic("light");
              setSettingsSheetOpen(true);
            }}>
            <SettingsIcon className="size-3.5" />
            {t("feedback_open_settings")}
          </Button>
        </div>
      </div>

      {/* List + Sticky Detail */}
      {items.length === 0 ? (
        <PanelEmptyState
          variant="no-results"
          sketch="search"
          compact
          title={t("feedback_no_results_title")}
          description={t("feedback_no_results_desc")}
          primaryAction={
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setRatingBucket("all");
                setUnreadOnly(false);
                setStaffUserId(undefined);
              }}>
              {t("clear_filters")}
            </Button>
          }
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border bg-card">
            {items.map((item) => {
              const active = item.id === selectedId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic("selection");
                    setSelectedId(item.id);
                    if (typeof window !== "undefined" && window.innerWidth < 1024) {
                      setMobileSheetOpen(true);
                    }
                  }}
                  className={cn(
                    "tactile relative flex w-full flex-col px-4 py-3.5 text-left transition-colors",
                    active ? "bg-accent/70" : "hover:bg-accent/35"
                  )}>
                  {active && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-foreground"
                    />
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="type-callout truncate font-medium text-foreground">
                        {item.customerName}
                      </span>
                      {!item.isRead && (
                        <span className="size-1.5 shrink-0 rounded-full bg-foreground" aria-hidden="true" />
                      )}
                    </span>
                    <span className="type-caption tnum inline-flex shrink-0 items-center gap-1.5 text-muted-foreground">
                      <span
                        className={cn(
                          "font-medium",
                          item.rating <= 2 ? "text-destructive" : "text-foreground"
                        )}>
                        ★ {item.rating}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {new Date(item.createdAt).toLocaleDateString(dateLocale, {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </span>
                  </div>
                  {item.staffName || item.serviceTitle ? (
                    <p className="type-caption mt-0.5 truncate text-muted-foreground">
                      {[item.staffName, item.serviceTitle].filter(Boolean).join(" · ")}
                    </p>
                  ) : null}
                  {item.comment ? (
                    <p className="type-footnote mt-1 line-clamp-2 text-muted-foreground">{item.comment}</p>
                  ) : null}
                </button>
              );
            })}
          </div>

          <aside className="hidden rounded-xl border border-border bg-card p-5 lg:sticky lg:top-20 lg:block">
            {renderDetailContent()}
          </aside>
        </div>
      )}

      {/* Mobile Detail Sheet */}
      <FluidSheet
        open={mobileSheetOpen}
        onOpenChange={setMobileSheetOpen}
        side="bottom"
        title={selected?.customerName ?? t("feedback_tab_label")}
        closeLabel={t("close")}>
        {renderDetailContent()}
      </FluidSheet>

      {/* Review Settings Sheet */}
      <FluidSheet
        open={settingsSheetOpen}
        onOpenChange={setSettingsSheetOpen}
        side="responsive"
        title={t("review_settings_title")}
        description={t("review_settings_description")}
        closeLabel={t("close")}>
        <ReviewSettingsSection embedded onSaved={() => setSettingsSheetOpen(false)} />
      </FluidSheet>
    </div>
  );
}
