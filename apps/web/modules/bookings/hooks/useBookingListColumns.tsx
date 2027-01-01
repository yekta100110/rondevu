import { ColumnFilterType } from "@rondevu/features/data-table";
import { isSeparatorRow } from "@rondevu/features/data-table/lib/separator";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import BookingListItem from "@rondevu/web/components/booking/BookingListItem";
import { createColumnHelper } from "@tanstack/react-table";
import { useMemo } from "react";
import type { BookingListingStatus, RowData } from "../types";

export function useBookingListColumns({
  user,
  status,
  canReadOthersBookings,
  bookingsV3Enabled,
  handleBookingClick,
  onQuickConfirm,
  onQuickCancel,
}: {
  user: ReturnType<typeof useMeQuery>["data"];
  status: BookingListingStatus;
  canReadOthersBookings: boolean;
  bookingsV3Enabled: boolean;
  handleBookingClick: (bookingUid: string) => void;
  onQuickConfirm?: (booking: { id: number; uid: string; recurringEventId: string | null }) => void;
  onQuickCancel?: (booking: { id: number; uid: string }) => void;
}) {
  const { t } = useLocale();

  return useMemo(() => {
    const columnHelper = createColumnHelper<RowData>();

    return [
      columnHelper.accessor((row) => !isSeparatorRow(row) && row.booking.eventType.id, {
        id: "eventTypeId",
        header: t("event_type"),
        enableColumnFilter: true,
        enableSorting: false,
        cell: () => null,
        meta: {
          filter: {
            type: ColumnFilterType.MULTI_SELECT,
          },
        },
      }),
      columnHelper.accessor((row) => !isSeparatorRow(row) && row.booking.eventType.team?.id, {
        id: "teamId",
        header: t("team"),
        enableColumnFilter: true,
        enableSorting: false,
        cell: () => null,
        meta: {
          filter: {
            type: ColumnFilterType.MULTI_SELECT,
          },
        },
      }),
      columnHelper.accessor((row) => !isSeparatorRow(row) && row.booking.user?.id, {
        id: "userId",
        header: t("member"),
        enableColumnFilter: true,
        enableSorting: false,
        cell: () => null,
        meta: {
          filter: {
            type: ColumnFilterType.MULTI_SELECT,
          },
        },
      }),
      columnHelper.accessor((row) => row, {
        id: "attendeeName",
        header: t("attendee_name"),
        enableColumnFilter: true,
        enableSorting: false,
        cell: () => null,
        meta: {
          filter: {
            type: ColumnFilterType.TEXT,
          },
        },
      }),
      columnHelper.accessor((row) => row, {
        id: "dateRange",
        header: t("date_range"),
        enableColumnFilter: true,
        enableSorting: false,
        cell: () => null,
        meta: {
          filter: {
            type: ColumnFilterType.DATE_RANGE,
            dateRangeOptions: {
              range: status === "past" ? "past" : status === "cancelled" ? "any" : "future",
            },
          },
        },
      }),
      columnHelper.display({
        id: "customView",
        cell: (props) => {
          const row = props.row.original;

          // Separator rows are handled automatically by DataTable
          if (isSeparatorRow(row)) {
            return null;
          }

          const { booking, recurringInfo, isToday } = row;
          return (
            <BookingListItem
              key={booking.id}
              isToday={isToday}
              loggedInUser={{
                userId: user?.id,
                userTimeZone: user?.timeZone,
                userTimeFormat: user?.timeFormat,
                userEmail: user?.email,
              }}
              listingStatus={status}
              recurringInfo={recurringInfo}
              onClick={() => handleBookingClick(booking.uid)}
              onQuickConfirm={
                onQuickConfirm
                  ? () =>
                      onQuickConfirm({
                        id: booking.id,
                        uid: booking.uid,
                        recurringEventId: booking.recurringEventId,
                      })
                  : undefined
              }
              onQuickCancel={
                onQuickCancel
                  ? () =>
                      onQuickCancel({
                        id: booking.id,
                        uid: booking.uid,
                      })
                  : undefined
              }
              {...booking}
            />
          );
        },
      }),
    ];
  }, [user, status, t, bookingsV3Enabled, handleBookingClick, onQuickConfirm, onQuickCancel]);
}
