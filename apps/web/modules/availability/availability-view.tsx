"use client";

import { PanelEmptyState } from "@components/ui/PanelEmptyState";
import { GlobeIcon } from "@coss/ui/icons";
import { useAutoAnimate } from "@formkit/auto-animate/react";
import type { BulkUpdatParams } from "@rondevu/features/eventtypes/components/BulkEditDefaultForEventsModal";
import { BulkEditDefaultForEventsModal } from "@rondevu/features/eventtypes/components/BulkEditDefaultForEventsModal";
import { ScheduleListItem } from "@rondevu/features/schedules/components/ScheduleListItem";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { HttpError } from "@rondevu/lib/http-error";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { FluidSegmentedControl } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { NewScheduleButton } from "@rondevu/web/modules/schedules/components/NewScheduleButton";
import { revalidateAvailabilityList } from "app/(use-page-wrapper)/(main-nav)/availability/actions";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookingLimitsCard } from "./components/BookingLimitsCard";

type ScheduleItem = RouterOutputs["viewer"]["availability"]["list"]["schedules"][number];

function MiniWeekStrip({ schedule, isTr }: { schedule: ScheduleItem; isTr: boolean }) {
  const { t } = useLocale();
  const weekDays = isTr
    ? [
        { day: 1, label: "Pzt" },
        { day: 2, label: "Sal" },
        { day: 3, label: "Çar" },
        { day: 4, label: "Per" },
        { day: 5, label: "Cum" },
        { day: 6, label: "Cmt" },
        { day: 0, label: "Paz" },
      ]
    : [
        { day: 1, label: "Mon" },
        { day: 2, label: "Tue" },
        { day: 3, label: "Wed" },
        { day: 4, label: "Thu" },
        { day: 5, label: "Fri" },
        { day: 6, label: "Sat" },
        { day: 0, label: "Sun" },
      ];

  const activeDays = new Set<number>();
  let overrideCount = 0;
  for (const item of schedule.availability) {
    if (item.date) {
      overrideCount += 1;
    } else {
      for (const d of item.days) activeDays.add(d);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 bg-muted/20 px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {weekDays.map((wd) => {
          const isOpen = activeDays.has(wd.day);
          return (
            <span
              key={wd.day}
              className={
                isOpen
                  ? "type-micro rounded-md border border-border bg-muted px-2 py-0.5 font-medium text-foreground"
                  : "type-micro rounded-md border border-border/40 bg-transparent px-2 py-0.5 text-muted-foreground/45"
              }>
              {wd.label}
            </span>
          );
        })}
      </div>
      {overrideCount > 0 && (
        <span className="type-micro tnum inline-flex items-center gap-1 text-muted-foreground">
          <GlobeIcon className="size-3" aria-hidden="true" />
          {t("panel_date_overrides_count", { count: overrideCount })}
        </span>
      )}
    </div>
  );
}

type AvailabilityListProps = {
  availabilities: RouterOutputs["viewer"]["availability"]["list"];
};
export function AvailabilityList({ availabilities }: AvailabilityListProps) {
  const { t, i18n } = useLocale();
  const isTr = i18n.language.startsWith("tr");
  const [bulkUpdateModal, setBulkUpdateModal] = useState(false);
  const utils = trpc.useUtils();
  const router = useRouter();
  const { data: user } = useMeQuery();

  const deleteMutation = trpc.viewer.availability.schedule.delete.useMutation({
    onMutate: async ({ scheduleId }) => {
      await utils.viewer.availability.list.cancel();
      const previousValue = utils.viewer.availability.list.getData();
      if (previousValue) {
        const filteredValue = previousValue.schedules.filter(({ id }) => id !== scheduleId);
        utils.viewer.availability.list.setData(undefined, { ...previousValue, schedules: filteredValue });
      }

      return { previousValue };
    },

    onError: (err, variables, context) => {
      if (context?.previousValue) {
        utils.viewer.availability.list.setData(undefined, context.previousValue);
      }
      const message =
        err instanceof HttpError
          ? `${err.statusCode}: ${err.message}`
          : err.message || t("something_went_wrong");
      showToast(message, "error");
    },
    onSettled: () => {
      utils.viewer.availability.list.invalidate();
    },
    onSuccess: () => {
      revalidateAvailabilityList();
      showToast(t("schedule_deleted_successfully"), "success");
    },
  });

  const updateMutation = trpc.viewer.availability.schedule.update.useMutation({
    onSuccess: async ({ schedule }) => {
      await utils.viewer.availability.list.invalidate();
      revalidateAvailabilityList();
      showToast(
        t("availability_updated_successfully", {
          scheduleName: schedule.name,
        }),
        "success"
      );
      setBulkUpdateModal(true);
    },
    onError: (err) => {
      const message =
        err instanceof HttpError
          ? `${err.statusCode}: ${err.message}`
          : err.message || t("something_went_wrong");
      showToast(message, "error");
    },
  });

  const bulkUpdateDefaultAvailabilityMutation =
    trpc.viewer.availability.schedule.bulkUpdateToDefaultAvailability.useMutation();

  const { data: eventTypesQueryData, isFetching: isEventTypesFetching } =
    trpc.viewer.eventTypes.bulkEventFetch.useQuery();

  const bulkUpdateFunction = ({ eventTypeIds, callback }: BulkUpdatParams) => {
    bulkUpdateDefaultAvailabilityMutation.mutate(
      {
        eventTypeIds,
      },
      {
        onSuccess: () => {
          utils.viewer.availability.list.invalidate();
          revalidateAvailabilityList();
          showToast(t("bulk_updated_schedule_successfully"), "success");
          callback();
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

  const duplicateMutation = trpc.viewer.availability.schedule.duplicate.useMutation({
    onSuccess: async ({ schedule }) => {
      await router.push(`/availability/${schedule.id}`);
      showToast(t("schedule_created_successfully", { scheduleName: schedule.name }), "success");
    },
    onError: (err) => {
      const message =
        err instanceof HttpError
          ? `${err.statusCode}: ${err.message}`
          : err.message || t("something_went_wrong");
      showToast(message, "error");
    },
  });

  // Adds smooth delete button - item fades and old item slides into place

  const [animationParentRef] = useAutoAnimate<HTMLDivElement>();

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <FluidSegmentedControl
          id="availability-context-tabs"
          value="schedules"
          onChange={(next) => {
            if (next === "services") {
              router.push("/event-types");
            } else if (next === "ooo") {
              router.push("/settings/my-account/out-of-office");
            }
          }}
          options={[
            { value: "services", label: t("event_types_page_title") },
            { value: "schedules", label: t("availability") },
            { value: "ooo", label: t("out_of_office") },
          ]}
        />
      </div>

      {availabilities.schedules.length === 0 ? (
        <PanelEmptyState
          variant="first-use"
          sketch="availability"
          title={t("panel_empty_availability_title")}
          description={t("panel_empty_availability_desc")}
          primaryAction={<NewScheduleButton />}
        />
      ) : (
        <>
          <div className="space-y-3" data-testid="schedules" ref={animationParentRef}>
            {availabilities.schedules.map((schedule) => (
              <div
                key={schedule.id}
                className="overflow-hidden rounded-xl border border-border bg-card shadow-[inset_0_1px_0_var(--glass-specular)] transition-colors hover:border-foreground/25">
                <ul className="list-none">
                  <ScheduleListItem
                    redirectUrl={`/availability/${schedule.id}`}
                    displayOptions={{
                      hour12: user?.timeFormat ? user.timeFormat === 12 : undefined,
                      timeZone: user?.timeZone,
                      weekStart: user?.weekStart || "Sunday",
                    }}
                    schedule={schedule}
                    isDeletable={availabilities.schedules.length !== 1}
                    updateDefault={updateMutation.mutate}
                    deleteFunction={deleteMutation.mutate}
                    duplicateFunction={duplicateMutation.mutate}
                  />
                </ul>
                <MiniWeekStrip schedule={schedule} isTr={isTr} />
              </div>
            ))}
          </div>
          {bulkUpdateModal && (
            <BulkEditDefaultForEventsModal
              isPending={bulkUpdateDefaultAvailabilityMutation.isPending}
              open={bulkUpdateModal}
              setOpen={setBulkUpdateModal}
              bulkUpdateFunction={bulkUpdateFunction}
              description={t("default_schedules_bulk_description")}
              eventTypes={eventTypesQueryData?.eventTypes}
              isEventTypesFetching={isEventTypesFetching}
              handleBulkEditDialogToggle={handleBulkEditDialogToggle}
            />
          )}
        </>
      )}

      <BookingLimitsCard className="mt-6" />
    </div>
  );
}

export const AvailabilityCTA = () => {
  return (
    <div className="flex items-center gap-2">
      <NewScheduleButton />
    </div>
  );
};
