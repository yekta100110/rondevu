"use client";

import SkeletonLoader from "@components/booking/SkeletonLoader";
import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { Button } from "@coss/ui/components/button";
import { CopyIcon } from "@coss/ui/icons";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import type { Table as ReactTable } from "@tanstack/react-table";
import Link from "next/link";
import { DataTableWrapper } from "~/data-table/components";
import { useDataTable } from "~/data-table/hooks/useDataTable";
import { useDisplayedFilterCount } from "~/data-table/hooks/useDisplayedFilterCount";
import type { BookingListingStatus, RowData } from "../types";

const EMPTY_KEYS: Record<BookingListingStatus, { title: string; desc: string }> = {
  upcoming: { title: "panel_empty_bookings_upcoming_title", desc: "panel_empty_bookings_upcoming_desc" },
  unconfirmed: {
    title: "panel_empty_bookings_unconfirmed_title",
    desc: "panel_empty_bookings_unconfirmed_desc",
  },
  past: { title: "panel_empty_bookings_past_title", desc: "panel_empty_bookings_past_desc" },
  cancelled: { title: "panel_empty_bookings_cancelled_title", desc: "panel_empty_bookings_cancelled_desc" },
  recurring: { title: "panel_empty_bookings_recurring_title", desc: "panel_empty_bookings_recurring_desc" },
};

type BookingListViewProps = {
  status: BookingListingStatus;
  table: ReactTable<RowData>;
  isPending: boolean;
  totalRowCount?: number;
  ErrorView?: React.ReactNode;
  hasError?: boolean;
};

export function BookingList({
  status,
  table,
  isPending,
  totalRowCount,
  ErrorView,
  hasError,
}: BookingListViewProps) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const { data: me } = useMeQuery();
  const displayedFilterCount = useDisplayedFilterCount();
  const { clearAll } = useDataTable();

  const isTeamMode = me?.accountMode === "team" && Boolean(me?.teamSummary?.slug);
  const publicUrl = isTeamMode
    ? `${WEBAPP_URL}/${me?.teamSummary?.slug}`
    : me?.username
      ? `${WEBAPP_URL}/${me.username}`
      : "";

  const handleCopyLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      triggerHaptic("success");
      showToast(t("link_copied"), "success");
    } catch {
      showToast(t("something_went_wrong"), "error");
    }
  };

  const emptyConfig = EMPTY_KEYS[status];

  const emptyView =
    displayedFilterCount > 0 ? (
      <PanelEmptyState
        variant="no-results"
        sketch="search"
        title={t("panel_empty_bookings_filtered_title")}
        description={t("panel_empty_bookings_filtered_desc")}
        primaryAction={
          <Button size="sm" variant="outline" onClick={() => clearAll()}>
            {t("panel_clear_filters")}
          </Button>
        }
      />
    ) : status === "upcoming" ? (
      <PanelEmptyState
        variant="clear"
        sketch="bookings"
        title={t(emptyConfig.title)}
        description={t(emptyConfig.desc)}
        primaryAction={
          <Button size="sm" render={<Link href="/bugun?manual=1" />}>
            {t("dash_manual_booking_btn")}
          </Button>
        }
        secondaryAction={
          publicUrl ? (
            <Button size="sm" variant="outline" onClick={() => void handleCopyLink()}>
              <CopyIcon className="size-3.5" />
              {t("dash_copy_link")}
            </Button>
          ) : undefined
        }
      />
    ) : status === "unconfirmed" ? (
      <PanelEmptyState
        variant="clear"
        sketch="bookings"
        title={t(emptyConfig.title)}
        description={t(emptyConfig.desc)}
        secondaryAction={
          <Button size="sm" variant="outline" render={<Link href="/bookings/upcoming" />}>
            {isTr ? "Yaklaşanlara dön" : "Back to upcoming"}
          </Button>
        }
      />
    ) : status === "cancelled" ? (
      <PanelEmptyState
        variant="clear"
        sketch="bookings"
        title={t(emptyConfig.title)}
        description={t(emptyConfig.desc)}
      />
    ) : status === "past" ? (
      <PanelEmptyState
        variant="clear"
        sketch="bookings"
        title={t(emptyConfig.title)}
        description={t(emptyConfig.desc)}
        secondaryAction={
          <Button size="sm" variant="outline" render={<Link href="/bookings/upcoming" />}>
            {isTr ? "Yaklaşanlara dön" : "Back to upcoming"}
          </Button>
        }
      />
    ) : (
      <PanelEmptyState
        variant="clear"
        sketch="bookings"
        title={t(emptyConfig.title)}
        description={t(emptyConfig.desc)}
        primaryAction={
          <Button size="sm" render={<Link href="/bugun?manual=1" />}>
            {t("dash_manual_booking_btn")}
          </Button>
        }
        secondaryAction={
          publicUrl ? (
            <Button size="sm" variant="outline" onClick={() => void handleCopyLink()}>
              <CopyIcon className="size-3.5" />
              {t("dash_copy_link")}
            </Button>
          ) : undefined
        }
      />
    );

  return (
    <DataTableWrapper
      className="mb-6"
      table={table}
      testId={`${status}-bookings`}
      bodyTestId="bookings"
      headerClassName="hidden"
      isPending={isPending}
      totalRowCount={totalRowCount}
      variant="compact"
      paginationMode="standard"
      separatorClassName="bg-muted/35 py-2 pl-4 type-caption font-medium text-muted-foreground"
      LoaderView={<SkeletonLoader />}
      EmptyView={emptyView}
      ErrorView={ErrorView}
      hasError={hasError}
    />
  );
}
