"use client";

import { SearchIcon } from "@coss/ui/icons";
import dayjs from "@rondevu/dayjs";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { Alert } from "@rondevu/ui/components/alert";
import { Badge } from "@rondevu/ui/components/badge";
import { Button } from "@rondevu/ui/components/button";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { HorizontalTabs } from "@rondevu/ui/components/navigation";
import { showToast } from "@rondevu/ui/components/toast";
import { getCoreRowModel, getSortedRowModel, useReactTable } from "@tanstack/react-table";
import { AnimatePresence, m } from "framer-motion";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBookingFilters } from "~/bookings/hooks/useBookingFilters";
import { useBookingListColumns } from "~/bookings/hooks/useBookingListColumns";
import { useBookingListData } from "~/bookings/hooks/useBookingListData";
import { useBookingStatusTab } from "~/bookings/hooks/useBookingStatusTab";
import { useFacetedUniqueValues } from "~/bookings/hooks/useFacetedUniqueValues";
import { useListAutoSelector } from "~/bookings/hooks/useListAutoSelector";
import { DataTableFilters } from "~/data-table/components";
import { useDataTable } from "~/data-table/hooks/useDataTable";
import { useDisplayedFilterCount } from "~/data-table/hooks/useDisplayedFilterCount";
import {
  BookingDetailsSheetStoreProvider,
  useBookingDetailsSheetStore,
} from "../store/bookingDetailsSheetStore";
import type { BookingListingStatus, BookingsGetOutput, RowData } from "../types";
import { BookingDetailsSheet } from "./BookingDetailsSheet";
import { BookingList } from "./BookingList";
import { ViewToggleButton } from "./ViewToggleButton";

interface FilterButtonProps {
  table: ReturnType<typeof useReactTable<RowData>>;
  displayedFilterCount: number;
  setShowFilters: (value: boolean | ((prev: boolean) => boolean)) => void;
}

function FilterButton({ table, displayedFilterCount, setShowFilters }: FilterButtonProps) {
  const { t } = useLocale();

  if (displayedFilterCount === 0) {
    return <DataTableFilters.AddFilterButton table={table} />;
  }

  return (
    <Button
      color="secondary"
      StartIcon="list-filter"
      className="h-full"
      size="sm"
      onClick={() => setShowFilters((value) => !value)}>
      {t("filter")}
      <Badge variant="gray" className="ml-1">
        {displayedFilterCount}
      </Badge>
    </Button>
  );
}

interface BookingListContainerProps {
  status: BookingListingStatus;
  permissions: {
    canReadOthersBookings: boolean;
  };
  bookingsV3Enabled: boolean;
}

interface BookingListInnerProps extends BookingListContainerProps {
  data?: BookingsGetOutput;
  isPending: boolean;
  hasError: boolean;
  errorMessage?: string;
  totalRowCount?: number;
  bookings: BookingsGetOutput["bookings"];
}

function BookingListInner({
  status,
  permissions,
  bookings,
  bookingsV3Enabled,
  data,
  isPending,
  hasError,
  errorMessage,
  totalRowCount,
}: BookingListInnerProps) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const { reducedMotion } = useAccessibilityPrefs();
  const utils = trpc.useUtils();
  const user = useMeQuery().data;
  const setSelectedBookingUid = useBookingDetailsSheetStore((state) => state.setSelectedBookingUid);
  const [showFilters, setShowFilters] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [hiddenBookingIds, setHiddenBookingIds] = useState<Set<number>>(() => new Set());
  const [undoToast, setUndoToast] = useState<{
    id: number;
    bookingId: number;
    message: string;
    onUndo: () => void;
  } | null>(null);
  const pendingCommitRef = useRef<{
    timer: ReturnType<typeof setTimeout>;
    commit: () => void;
  } | null>(null);

  const confirmMutation = trpc.viewer.bookings.confirm.useMutation({
    onSuccess: () => {
      void utils.viewer.bookings.invalidate();
      void utils.viewer.dashboardHome.invalidate();
    },
    onError: (err) => {
      triggerHaptic("error");
      showToast(err.message || t("something_went_wrong"), "error");
    },
  });

  const cancelBookingRequest = useCallback(
    async (bookingUid: string) => {
      try {
        const csrfRes = await fetch("/api/csrf?sameSite=none", { cache: "no-store" });
        const { csrfToken } = (await csrfRes.json()) as { csrfToken?: string };
        const res = await fetch("/api/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            uid: bookingUid,
            cancelledBy: user?.email,
            csrfToken,
          }),
        });
        if (!res.ok) {
          throw new Error(t("something_went_wrong"));
        }
        void utils.viewer.bookings.invalidate();
        void utils.viewer.dashboardHome.invalidate();
      } catch (err) {
        triggerHaptic("error");
        showToast(err instanceof Error ? err.message : t("something_went_wrong"), "error");
      }
    },
    [t, user?.email, utils.viewer.bookings, utils.viewer.dashboardHome]
  );

  const scheduleUndoableAction = useCallback(
    (bookingId: number, message: string, commit: () => void) => {
      if (pendingCommitRef.current) {
        clearTimeout(pendingCommitRef.current.timer);
        pendingCommitRef.current.commit();
        pendingCommitRef.current = null;
      }

      setHiddenBookingIds((prev) => {
        const next = new Set(prev);
        next.add(bookingId);
        return next;
      });

      const runCommit = () => {
        pendingCommitRef.current = null;
        setUndoToast(null);
        commit();
        setHiddenBookingIds((prev) => {
          const next = new Set(prev);
          next.delete(bookingId);
          return next;
        });
      };

      const timer = setTimeout(runCommit, 5000);
      pendingCommitRef.current = { timer, commit: runCommit };

      setUndoToast({
        id: Date.now(),
        bookingId,
        message,
        onUndo: () => {
          if (pendingCommitRef.current) {
            clearTimeout(pendingCommitRef.current.timer);
            pendingCommitRef.current = null;
          }
          triggerHaptic("selection");
          setHiddenBookingIds((prev) => {
            const next = new Set(prev);
            next.delete(bookingId);
            return next;
          });
          setUndoToast(null);
        },
      });
    },
    []
  );

  useEffect(() => {
    return () => {
      if (pendingCommitRef.current) {
        clearTimeout(pendingCommitRef.current.timer);
        pendingCommitRef.current.commit();
        pendingCommitRef.current = null;
      }
    };
  }, []);

  const handleQuickConfirm = useCallback(
    (booking: { id: number; uid: string; recurringEventId: string | null }) => {
      scheduleUndoableAction(
        booking.id,
        isTr ? "Randevu onaylandı" : t("booking_confirmation_success"),
        () => {
          confirmMutation.mutate({
            bookingId: booking.id,
            confirmed: true,
            recurringEventId: booking.recurringEventId ?? undefined,
          });
        }
      );
    },
    [confirmMutation, isTr, scheduleUndoableAction, t]
  );

  const handleQuickCancel = useCallback(
    (booking: { id: number; uid: string }) => {
      scheduleUndoableAction(
        booking.id,
        isTr ? "Randevu iptal edildi" : t("booking_cancelled"),
        () => {
          void cancelBookingRequest(booking.uid);
        }
      );
    },
    [cancelBookingRequest, isTr, scheduleUndoableAction, t]
  );

  const upcomingCountQuery = trpc.viewer.bookings.get.useQuery(
    { limit: 1, offset: 0, filters: { statuses: ["upcoming"] } },
    { staleTime: 60_000, enabled: status !== "upcoming" }
  );
  const unconfirmedCountQuery = trpc.viewer.bookings.get.useQuery(
    { limit: 1, offset: 0, filters: { statuses: ["unconfirmed"] } },
    { staleTime: 60_000, enabled: status !== "unconfirmed" }
  );
  const pastCountQuery = trpc.viewer.bookings.get.useQuery(
    { limit: 1, offset: 0, filters: { statuses: ["past"] } },
    { staleTime: 60_000, enabled: status !== "past" }
  );
  const cancelledCountQuery = trpc.viewer.bookings.get.useQuery(
    { limit: 1, offset: 0, filters: { statuses: ["cancelled"] } },
    { staleTime: 60_000, enabled: status !== "cancelled" }
  );

  const statusCounts: Record<string, number | undefined> = {
    upcoming: status === "upcoming" ? totalRowCount : upcomingCountQuery.data?.totalCount,
    unconfirmed: status === "unconfirmed" ? totalRowCount : unconfirmedCountQuery.data?.totalCount,
    past: status === "past" ? totalRowCount : pastCountQuery.data?.totalCount,
    cancelled: status === "cancelled" ? totalRowCount : cancelledCountQuery.data?.totalCount,
  };

  // Handle auto-selection for list view
  useListAutoSelector(bookings);

  const ErrorView = errorMessage ? (
    <Alert severity="error" title={t("something_went_wrong")} message={errorMessage} />
  ) : undefined;

  const handleBookingClick = useCallback(
    (bookingUid: string) => {
      setSelectedBookingUid(bookingUid);
    },
    [setSelectedBookingUid]
  );

  const columns = useBookingListColumns({
    user,
    status,
    canReadOthersBookings: permissions.canReadOthersBookings,
    bookingsV3Enabled,
    handleBookingClick,
    onQuickConfirm: handleQuickConfirm,
    onQuickCancel: handleQuickCancel,
  });

  const finalData = useBookingListData({
    data,
    status,
    userTimeZone: user?.timeZone,
  });

  const filteredData = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    return finalData.filter((row) => {
      if (row.type === "separator") return true;
      if (hiddenBookingIds.has(row.booking.id)) return false;
      if (!q) return true;
      const b = row.booking;
      const titleMatch = b.title?.toLowerCase().includes(q);
      const attendeeMatch = b.attendees?.some((a) => {
        if (a.name?.toLowerCase().includes(q)) return true;
        if (a.phoneNumber && qDigits.length >= 3 && a.phoneNumber.replace(/\D/g, "").includes(qDigits)) {
          return true;
        }
        return false;
      });
      const hostMatch = b.user?.name?.toLowerCase().includes(q);
      return Boolean(titleMatch || attendeeMatch || hostMatch);
    });
  }, [finalData, hiddenBookingIds, quickSearch]);

  const getFacetedUniqueValues = useFacetedUniqueValues({
    canReadOthersBookings: permissions.canReadOthersBookings,
  });

  const displayedFilterCount = useDisplayedFilterCount();
  const { currentTab, tabOptions } = useBookingStatusTab();

  useEffect(() => {
    if (displayedFilterCount === 0) {
      // reset to true, so it shows filters as soon as any filter is applied
      setShowFilters(true);
    }
  }, [displayedFilterCount]);

  const table = useReactTable<RowData>({
    data: filteredData,
    columns,
    initialState: {
      columnVisibility: {
        eventTypeId: false,
        teamId: false,
        userId: false,
        attendeeName: false,
        attendeeEmail: false,
        dateRange: false,
        bookingUid: false,
      },
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedUniqueValues,
  });

  const isEmpty = !data?.bookings || data.bookings.length === 0;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-full md:w-auto [&>div]:mb-0 lg:[&>div]:mb-0">
          <HorizontalTabs
            scrollActiveTabIntoView
            tabs={tabOptions.map((tab) => {
              const tabCount = statusCounts[tab.value];
              return {
                name: tab.value,
                href: tab.href,
                isActive: tab.value === currentTab,
                "data-testid": tab.dataTestId,
                count: tabCount,
                signalDot:
                  tab.value === "unconfirmed" && typeof tabCount === "number" && tabCount > 0
                    ? ("amber" as const)
                    : undefined,
              };
            })}
          />
        </div>

        <div className="relative min-w-[200px] flex-1 sm:max-w-[260px]">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={quickSearch}
            onChange={(e) => setQuickSearch(e.target.value)}
            placeholder={t("bookings_quick_search_placeholder")}
            aria-label={t("search")}
            className="h-9 w-full rounded-xl border border-[var(--hairline)] bg-card pr-3 pl-8 text-xs text-foreground placeholder:text-muted-foreground focus:border-foreground/30 focus:outline-none"
          />
        </div>

        {/* Desktop: second item on first row, Mobile: first item on second row */}
        <FilterButton
          table={table}
          displayedFilterCount={displayedFilterCount}
          setShowFilters={setShowFilters}
        />

        {/* Desktop: auto-pushed to right via flex-grow spacer, Mobile: continue on second row */}
        <div className="hidden grow md:block" />

        {bookingsV3Enabled && <ViewToggleButton bookingsV3Enabled={bookingsV3Enabled} />}
      </div>
      {displayedFilterCount > 0 && showFilters && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <DataTableFilters.ActiveFilters table={table} />
          <DataTableFilters.AddFilterButton table={table} variant="minimal" />

          {/* Desktop: auto-pushed to right via flex-grow spacer */}
          <div className="hidden flex-grow md:block" />

          <DataTableFilters.ClearFiltersButton />
        </div>
      )}
      <div className="mt-4">
        <BookingList
          status={status}
          table={table}
          isPending={isPending}
          totalRowCount={totalRowCount}
          ErrorView={ErrorView}
          hasError={hasError}
        />
      </div>

      <BookingDetailsSheet
        userTimeZone={user?.timeZone}
        userTimeFormat={user?.timeFormat === null ? undefined : user?.timeFormat}
        userId={user?.id}
        userEmail={user?.email}
      />

      <AnimatePresence>
        {undoToast && (
          <m.div
            key={undoToast.id}
            data-testid="bookings-undo-toast"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
            className="material-regular fixed right-4 bottom-5 left-4 z-50 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-border/80 px-4 py-2.5 text-xs text-foreground shadow-lg sm:left-auto">
            <span className="font-medium">{undoToast.message}</span>
            <Button
              size="sm"
              color="secondary"
              data-testid="bookings-undo-button"
              onClick={undoToast.onUndo}>
              {t("dash_action_undo")}
            </Button>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function BookingListContainer(props: BookingListContainerProps) {
  const { limit, offset, setPageIndex, isValidatorPending } = useDataTable();
  const { eventTypeIds, teamIds, userIds, dateRange, attendeeName, attendeeEmail, bookingUid } =
    useBookingFilters();

  // Build query input once - shared between query and prefetching
  const queryInput = useMemo(
    () => ({
      limit,
      offset,
      filters: {
        statuses: [props.status],
        eventTypeIds,
        teamIds,
        userIds,
        attendeeName,
        attendeeEmail,
        bookingUid,
        afterStartDate: dateRange?.startDate
          ? dayjs(dateRange?.startDate).startOf("day").toISOString()
          : undefined,
        beforeEndDate: dateRange?.endDate ? dayjs(dateRange?.endDate).endOf("day").toISOString() : undefined,
      },
    }),
    [
      limit,
      offset,
      props.status,
      eventTypeIds,
      teamIds,
      userIds,
      attendeeName,
      attendeeEmail,
      bookingUid,
      dateRange,
    ]
  );

  const query = trpc.viewer.bookings.get.useQuery(queryInput, {
    staleTime: 5 * 60 * 1000, // 5 minutes - data is considered fresh
    gcTime: 30 * 60 * 1000, // 30 minutes - cache retention time
    enabled: !isValidatorPending, // Wait for validator to be ready before fetching
  });

  const bookings = useMemo(() => query.data?.bookings ?? [], [query.data?.bookings]);

  // Always call the hook and provide navigation capabilities
  // The BookingDetailsSheet is only rendered when bookingsV3Enabled is true (see line 212)
  // const capabilities = useListNavigationCapabilities({
  //   limit,
  //   offset,
  //   totalCount: query.data?.totalCount,
  //   setPageIndex,
  //   queryInput,
  // });

  return (
    <BookingDetailsSheetStoreProvider bookings={bookings}>
      <BookingListInner
        {...props}
        data={query.data}
        isPending={query.isPending}
        hasError={!!query.error}
        errorMessage={query.error?.message}
        totalRowCount={query.data?.totalCount}
        bookings={bookings}
      />
    </BookingDetailsSheetStoreProvider>
  );
}
