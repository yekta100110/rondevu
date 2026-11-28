"use client";

import type { Table as ReactTable } from "@tanstack/react-table";

import { DataTableWrapper } from "~/data-table/components";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { Icon } from "@rondevu/ui/components/icon";

import SkeletonLoader from "@components/booking/SkeletonLoader";

import type { RowData, BookingListingStatus } from "../types";

const descriptionByStatus: Record<BookingListingStatus, string> = {
  upcoming: "upcoming_bookings",
  recurring: "recurring_bookings",
  past: "past_bookings",
  cancelled: "cancelled_bookings",
  unconfirmed: "unconfirmed_bookings",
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
  const { t } = useLocale();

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
      separatorClassName="bg-muted/40 py-2.5 pl-4 font-mono text-[11px] text-muted-foreground leading-4"
      LoaderView={<SkeletonLoader />}
      EmptyView={
        <div className="flex flex-col items-center rounded-xl border border-subtle border-dashed px-6 py-14 text-center">
          <div className="mb-4 flex size-10 items-center justify-center rounded-md border border-subtle bg-default">
            <Icon name="calendar" className="size-5 text-muted-foreground" />
          </div>
          <p className="font-medium text-foreground text-sm">
            {t("no_status_bookings_yet", { status: t(status).toLowerCase() })}
          </p>
          <p className="mt-1 max-w-sm text-balance text-muted-foreground text-sm">
            {t("no_status_bookings_yet_description", {
              status: t(status).toLowerCase(),
              description: t(descriptionByStatus[status]),
            })}
          </p>
        </div>
      }
      ErrorView={ErrorView}
      hasError={hasError}
    />
  );
}
