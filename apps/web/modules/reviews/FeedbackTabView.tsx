"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { Button } from "@rondevu/ui/components/button";
import { FluidSegmentedControl, FluidSheet, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import {
  BellIcon,
  CheckCircle2Icon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  SettingsIcon,
  StarIcon,
  UserIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type RatingBucket = "all" | "high" | "mid" | "low";
type ReadStatus = "all" | "unread" | "read";

function formatWhatsappHref(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `90${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

export function FeedbackTabView({ onNavigateCustomer }: { onNavigateCustomer?: (query: string) => void }) {
  const { t, i18n } = useLocale();
  const utils = trpc.useUtils();
  const dateLocale = i18n.language === "en" ? "en-GB" : "tr-TR";

  const [ratingBucket, setRatingBucket] = useState<RatingBucket>("all");
  const [readStatus, setReadStatus] = useState<ReadStatus>("all");
  const [staffUserId, setStaffUserId] = useState<number | undefined>(undefined);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const query = trpc.viewer.dashboardHome.listReviews.useQuery({
    ratingBucket,
    readStatus,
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
          <div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <StarIcon
                  key={star}
                  className={`size-4 ${
                    star <= selected.rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground/30"
                  }`}
                />
              ))}
              <span className="ml-1.5 font-mono font-semibold text-sm tnum">{selected.rating}/5</span>
            </div>
            <h3 className="mt-2 font-semibold text-base text-foreground">{selected.customerName}</h3>
            <p className="text-muted-foreground text-xs">
              {new Date(selected.createdAt).toLocaleDateString(dateLocale, {
                day: "numeric",
                month: "long",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              selected.isPublic
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-border bg-muted/40 text-muted-foreground"
            }`}>
            {selected.isPublic ? t("review_mode_public") : t("review_mode_internal")}
          </span>
        </div>

        {selected.comment ? (
          <div className="rounded-xl border border-border bg-muted/30 p-3.5 text-foreground text-sm leading-relaxed">
            {selected.comment}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm italic">{t("feedback_no_comment")}</p>
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-border border-t pt-3 text-xs">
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
              <dd className="font-mono text-foreground tnum">{selected.customerPhone}</dd>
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

        <div className="flex flex-wrap gap-2 border-border border-t pt-3">
          {selected.customerPhone ? (
            <>
              <a
                href={formatWhatsappHref(selected.customerPhone)}
                target="_blank"
                rel="noreferrer"
                className="tactile inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 font-medium text-foreground text-xs hover:bg-muted/60">
                <MessageCircleIcon className="size-3.5" />
                {t("feedback_whatsapp_cta")}
              </a>
              <a
                href={`tel:${selected.customerPhone}`}
                className="tactile inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 font-medium text-foreground text-xs hover:bg-muted/60">
                <PhoneIcon className="size-3.5" />
                {t("feedback_call_cta")}
              </a>
            </>
          ) : null}
          {selected.customerEmail ? (
            <a
              href={`mailto:${selected.customerEmail}`}
              className="tactile inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 font-medium text-foreground text-xs hover:bg-muted/60">
              <MailIcon className="size-3.5" />
              {t("email")}
            </a>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-border border-t pt-3">
          <Button
            type="button"
            size="sm"
            color={selected.isRead ? "secondary" : "primary"}
            loading={markReadMutation.isPending}
            onClick={() => handleToggleRead(selected.id, !selected.isRead)}>
            <CheckCircle2Icon className="mr-1.5 size-3.5" />
            {selected.isRead ? t("feedback_mark_unread_btn") : t("feedback_mark_read_btn")}
          </Button>
          {onNavigateCustomer ? (
            <Button
              type="button"
              size="sm"
              color="minimal"
              onClick={() => onNavigateCustomer(selected.customerPhone || selected.customerName)}>
              <UserIcon className="mr-1.5 size-3.5" />
              {t("feedback_go_to_customer")}
            </Button>
          ) : null}
        </div>
      </div>
    );
  };

  if (!query.isLoading && (query.data?.totalCount ?? 0) === 0) {
    return (
      <PanelEmptyState
        variant="first-use"
        sketch="feedback"
        title={t("feedback_empty_title")}
        description={t("feedback_empty_desc")}
        primaryAction={
          <Button href="/settings/my-account/profile" size="sm">
            <SettingsIcon className="mr-1.5 size-4" />
            {t("feedback_open_settings")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
          <p className="text-muted-foreground text-xs">{t("feedback_kpi_average")}</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-semibold text-2xl text-foreground tnum">
              {(query.data?.averageRating ?? 0).toLocaleString(dateLocale, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1,
              })}
            </span>
            <span className="text-muted-foreground text-xs">/ 5</span>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-[inset_0_0.5px_0_oklch(1_0_0/9%)]">
          <p className="text-muted-foreground text-xs">{t("feedback_kpi_total")}</p>
          <p className="mt-1 font-semibold text-2xl text-foreground tnum">{query.data?.totalCount ?? 0}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            triggerHaptic("selection");
            setReadStatus(readStatus === "unread" ? "all" : "unread");
          }}
          className={`tactile rounded-xl border p-4 text-left transition-colors ${
            readStatus === "unread"
              ? "border-foreground/50 bg-accent"
              : "border-border bg-card hover:border-foreground/30"
          }`}>
          <p className="text-muted-foreground text-xs">{t("feedback_kpi_unread")}</p>
          <p className="mt-1 font-semibold text-2xl text-foreground tnum">{query.data?.unreadCount ?? 0}</p>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <FluidSegmentedControl<RatingBucket>
            size="sm"
            value={ratingBucket}
            onChange={setRatingBucket}
            ariaLabel={t("feedback_filter_rating")}
            options={[
              { value: "all", label: t("all") },
              { value: "high", label: "4–5 ★" },
              { value: "mid", label: "3 ★" },
              { value: "low", label: "1–2 ★" },
            ]}
          />
          <FluidSegmentedControl<ReadStatus>
            size="sm"
            value={readStatus}
            onChange={setReadStatus}
            ariaLabel={t("feedback_filter_status")}
            options={[
              { value: "all", label: t("all") },
              { value: "unread", label: t("feedback_status_unread") },
              { value: "read", label: t("feedback_status_read") },
            ]}
          />
        </div>

        <div className="flex items-center gap-2">
          {query.data?.staffOptions && query.data.staffOptions.length > 0 ? (
            <select
              value={staffUserId ?? ""}
              onChange={(e) => setStaffUserId(e.target.value ? Number(e.target.value) : undefined)}
              className="h-8 rounded-lg border border-border bg-background px-2.5 text-foreground text-xs outline-none">
              <option value="">{t("all_staff")}</option>
              {query.data.staffOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : null}
          <Link
            href="/settings/my-account/profile"
            className="tactile inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 font-medium text-muted-foreground text-xs hover:text-foreground">
            <SettingsIcon className="size-3.5" />
            {t("feedback_open_settings")}
          </Link>
        </div>
      </div>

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
              color="secondary"
              onClick={() => {
                setRatingBucket("all");
                setReadStatus("all");
                setStaffUserId(undefined);
              }}>
              {t("clear_filters")}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="grid content-start gap-2">
            {items.map((item) => {
              const active = item.id === selectedId;
              const badgeTone =
                item.rating <= 2
                  ? "bg-destructive/15 text-destructive"
                  : item.rating === 3
                    ? "bg-muted text-muted-foreground"
                    : "bg-foreground/10 text-foreground";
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
                  className={`tactile flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? "border-foreground/50 bg-accent"
                      : "border-border bg-card hover:border-foreground/25"
                  }`}>
                  <span
                    className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-mono font-semibold text-xs tnum ${badgeTone}`}>
                    ★ {item.rating}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-medium text-foreground text-sm">{item.customerName}</p>
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground text-xs tnum">
                        {!item.isRead ? <span className="size-1.5 rounded-full bg-foreground" /> : null}
                        {new Date(item.createdAt).toLocaleDateString(dateLocale, {
                          day: "numeric",
                          month: "short",
                        })}
                      </span>
                    </div>
                    {item.staffName || item.serviceTitle ? (
                      <p className="mt-0.5 truncate text-muted-foreground text-xs">
                        {[item.staffName, item.serviceTitle].filter(Boolean).join(" · ")}
                      </p>
                    ) : null}
                    {item.comment ? (
                      <p className="mt-1.5 line-clamp-2 text-muted-foreground text-xs leading-relaxed">
                        {item.comment}
                      </p>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          <aside className="hidden rounded-xl border border-border bg-card p-5 lg:block">
            {renderDetailContent()}
          </aside>
        </div>
      )}

      <FluidSheet
        open={mobileSheetOpen}
        onOpenChange={setMobileSheetOpen}
        side="bottom"
        title={selected?.customerName ?? t("feedback_tab_label")}
        closeLabel={t("close")}>
        {renderDetailContent()}
      </FluidSheet>
    </div>
  );
}
