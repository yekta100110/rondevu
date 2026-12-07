"use client";

import { AvailabilitySettings } from "@rondevu/atoms/availability/AvailabilitySettings";
import type { BulkUpdatParams } from "@rondevu/features/eventtypes/components/BulkEditDefaultForEventsModal";
import { withErrorFromUnknown } from "@rondevu/lib/getClientErrorFromUnknown";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { HttpError } from "@rondevu/lib/http-error";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { showToast } from "@rondevu/ui/components/toast";
import { revalidateAvailabilityList } from "app/(use-page-wrapper)/(main-nav)/availability/actions";
import { revalidateSchedulePage } from "app/(use-page-wrapper)/availability/[schedule]/actions";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { BookingLimitsCard } from "../components/BookingLimitsCard";
import { LunchBreakQuickCard } from "../components/LunchBreakQuickCard";

type PageProps = {
  scheduleData: RouterOutputs["viewer"]["availability"]["schedule"]["get"];
  travelSchedulesData: RouterOutputs["viewer"]["travelSchedules"]["get"];
};

// Card styling for the editor that lives in @rondevu/atoms; the atom only exposes class hooks.
const SCHEDULE_CLASS_NAMES = {
  scheduleClassNames: { scheduleContainer: "rounded-2xl border border-[var(--hairline)] bg-card" },
  dateOverrideClassNames: {
    container: "rounded-2xl border border-[var(--hairline)] bg-card px-4 py-5 sm:px-6",
    title: "type-title-3 text-foreground",
    description: "type-footnote text-muted-foreground",
  },
};

export const AvailabilitySettingsWebWrapper = ({
  scheduleData: schedule,
  travelSchedulesData: travelSchedules,
}: PageProps) => {
  const searchParams = useSearchParams();
  const { t } = useLocale();
  const router = useRouter();
  const utils = trpc.useUtils();
  const me = useMeQuery();
  const fromEventType = searchParams?.get("fromEventType");
  const scheduleId = schedule.id;
  const { timeFormat } = me.data || { timeFormat: null };
  const [isBulkUpdateModalOpen, setIsBulkUpdateModalOpen] = useState(false);
  const bulkUpdateDefaultAvailabilityMutation =
    trpc.viewer.availability.schedule.bulkUpdateToDefaultAvailability.useMutation();

  const { data: eventTypesQueryData, isFetching: isEventTypesFetching } =
    trpc.viewer.eventTypes.bulkEventFetch.useQuery();

  const bulkUpdateFunction = ({ eventTypeIds, callback }: BulkUpdatParams) => {
    bulkUpdateDefaultAvailabilityMutation.mutate(
      {
        eventTypeIds,
        selectedDefaultScheduleId: scheduleId,
      },
      {
        onSuccess: () => {
          utils.viewer.availability.list.invalidate();
          revalidateAvailabilityList();
          callback();
          showToast(t("success"), "success");
        },
        onError: (err) => {
          showToast(err.message || t("something_went_wrong"), "error");
        },
      }
    );
  };

  const handleBulkEditDialogToggle = () => {
    utils.viewer.apps.getUsersDefaultConferencingApp.invalidate();
  };

  const isDefaultSchedule = me.data?.defaultScheduleId === scheduleId;

  const updateMutation = trpc.viewer.availability.schedule.update.useMutation({
    onSuccess: async ({ prevDefaultId, currentDefaultId, ...data }) => {
      if (prevDefaultId && currentDefaultId) {
        // check weather the default schedule has been changed by comparing  previous default schedule id and current default schedule id.
        if (prevDefaultId !== currentDefaultId) {
          // if not equal, invalidate previous default schedule id and refetch previous default schedule id.
          utils.viewer.availability.schedule.get.invalidate({ scheduleId: prevDefaultId });
          utils.viewer.availability.schedule.get.refetch({ scheduleId: prevDefaultId });
        }
      }
      utils.viewer.availability.schedule.get.invalidate({ scheduleId: data.schedule.id });
      revalidateSchedulePage(scheduleId);
      utils.viewer.availability.list.invalidate();
      revalidateAvailabilityList();
      showToast(
        t("availability_updated_successfully", {
          scheduleName: data.schedule.name,
        }),
        "success"
      );
    },
    onError: (err) => {
      const message =
        err instanceof HttpError
          ? `${err.statusCode}: ${err.message}`
          : err.message || t("something_went_wrong");
      showToast(message, "error");
    },
  });

  const deleteMutation = trpc.viewer.availability.schedule.delete.useMutation({
    onError: withErrorFromUnknown((err) => {
      showToast(err.message, "error");
    }),
    onSettled: () => {
      utils.viewer.availability.list.invalidate();
    },
    onSuccess: () => {
      showToast(t("schedule_deleted_successfully"), "success");
      revalidateAvailabilityList();
      router.push("/availability");
    },
  });

  return (
    <div className="space-y-6">
      <AvailabilitySettings
        schedule={schedule}
        travelSchedules={isDefaultSchedule ? travelSchedules || [] : []}
        isDeleting={deleteMutation.isPending}
        isLoading={false}
        isSaving={updateMutation.isPending}
        enableOverrides={true}
        timeFormat={timeFormat}
        weekStart={me.data?.weekStart || "Sunday"}
        backPath={fromEventType ? true : "/availability"}
        customClassNames={SCHEDULE_CLASS_NAMES}
        handleDelete={() => {
          scheduleId && deleteMutation.mutate({ scheduleId });
        }}
        handleSubmit={async ({ dateOverrides, ...values }) => {
          if (!values.name.trim()) {
            showToast(t("schedule_name_cannot_be_empty"), "error");
            return;
          }
          scheduleId &&
            updateMutation.mutate({
              scheduleId,
              dateOverrides: dateOverrides.flatMap((override) => override.ranges),
              ...values,
            });
        }}
        bulkUpdateModalProps={{
          isOpen: isBulkUpdateModalOpen,
          setIsOpen: setIsBulkUpdateModalOpen,
          save: bulkUpdateFunction,
          isSaving: bulkUpdateDefaultAvailabilityMutation.isPending,
          eventTypes: eventTypesQueryData?.eventTypes,
          isEventTypesFetching,
          handleBulkEditDialogToggle: handleBulkEditDialogToggle,
        }}
      />
      <LunchBreakQuickCard
        availability={schedule.availability}
        isSaving={updateMutation.isPending}
        onApplyBreak={(nextAvailability) => {
          if (!scheduleId) return;
          updateMutation.mutate({
            scheduleId,
            name: schedule.name,
            timeZone: schedule.timeZone,
            isDefault: schedule.isDefault,
            schedule: nextAvailability,
            dateOverrides: schedule.dateOverrides.flatMap((o) => o.ranges),
          });
        }}
      />
      <BookingLimitsCard />
    </div>
  );
};
