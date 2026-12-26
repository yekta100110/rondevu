import { Button } from "@coss/ui/components/button";
import dayjs from "@rondevu/dayjs";
import { useBookerStoreContext } from "@rondevu/features/bookings/Booker/BookerStoreProvider";
import { getQueryParam } from "@rondevu/features/bookings/Booker/utils/query-param";
import { BRAND_BUTTON_CLASS } from "@rondevu/features/bookings/components/brandScope";
import type { BookerEvent } from "@rondevu/features/bookings/types";
import { PUBLIC_INVALIDATE_AVAILABLE_SLOTS_ON_BOOKING_FORM } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { localStorage } from "@rondevu/lib/webstorage";
import { BookerLayouts } from "@rondevu/prisma/zod-utils";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import {
  AvailableTimes,
  AvailableTimesSkeleton,
} from "@rondevu/web/modules/bookings/components/AvailableTimes";
import { AvailableTimesHeader } from "@rondevu/web/modules/bookings/components/AvailableTimesHeader";
import type { useScheduleForEventReturnType } from "@rondevu/web/modules/schedules/hooks/useEvent";
import { useNonEmptyScheduleDays } from "@rondevu/web/modules/schedules/hooks/useNonEmptyScheduleDays";
import { useSlotsForAvailableDates } from "@rondevu/web/modules/schedules/hooks/useSlotsForDate";
import { WaitlistJoinSheet } from "@rondevu/web/modules/waitlist/components/WaitlistJoinSheet";
import { useCallback, useMemo, useRef, useState } from "react";
import type { Slot } from "~/schedules/lib/types";
import type { IUseBookingLoadingStates } from "../hooks/useBookings";

type AvailableTimeSlotsProps = {
  extraDays?: number;
  limitHeight?: boolean;
  schedule?: useScheduleForEventReturnType;
  isLoading: boolean;
  seatsPerTimeSlot?: number | null;
  showAvailableSeatsCount?: boolean | null;
  event: {
    data?:
      | (Pick<BookerEvent, "length" | "bookingFields" | "price" | "currency" | "metadata"> & {
          id?: number;
          title?: string;
          owner?: { name?: string | null } | null;
        })
      | null;
  };
  customClassNames?: {
    availableTimeSlotsContainer?: string;
    availableTimeSlotsTitle?: string;
    availableTimeSlotsHeaderContainer?: string;
    availableTimeSlotsTimeFormatToggle?: string;
    availableTimes?: string;
  };
  confirmStepClassNames?: {
    confirmButton?: string;
  };
  loadingStates: IUseBookingLoadingStates;
  isVerificationCodeSending: boolean;
  renderConfirmNotVerifyEmailButtonCond: boolean;
  onSubmit: (timeSlot?: string) => void;
  skipConfirmStep: boolean;
  shouldRenderCaptcha?: boolean;
  watchedCfToken?: string;
  /**
   * This is the list of time slots that are unavailable to book
   */
  unavailableTimeSlots: string[];
  confirmButtonDisabled?: boolean;
  onAvailableTimeSlotSelect: (time: string) => void;
  hideAvailableTimesHeader?: boolean;
};

/**
 * Renders available time slots for a given date.
 * It will extract the date from the booker store.
 * Next to that you can also pass in the `extraDays` prop, this
 * will also fetch the next `extraDays` days and show multiple days
 * in columns next to each other.
 */

export const AvailableTimeSlots = ({
  extraDays,
  limitHeight,
  showAvailableSeatsCount,
  schedule,
  isLoading,
  customClassNames,
  skipConfirmStep,
  seatsPerTimeSlot,
  onSubmit,
  unavailableTimeSlots,
  confirmButtonDisabled,
  confirmStepClassNames,
  onAvailableTimeSlotSelect,
  hideAvailableTimesHeader = false,
  ...props
}: AvailableTimeSlotsProps) => {
  const selectedDate = useBookerStoreContext((state) => state.selectedDate);

  const setSeatedEventData = useBookerStoreContext((state) => state.setSeatedEventData);
  const date = selectedDate || dayjs().format("YYYY-MM-DD");
  const [layout] = useBookerStoreContext((state) => [state.layout]);
  const isColumnView = layout === BookerLayouts.COLUMN_VIEW;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { setTentativeSelectedTimeslots, tentativeSelectedTimeslots } = useBookerStoreContext((state) => ({
    setTentativeSelectedTimeslots: state.setTentativeSelectedTimeslots,
    tentativeSelectedTimeslots: state.tentativeSelectedTimeslots,
  }));

  const onTentativeTimeSelect = ({
    time,
    attendees: _attendees,
    seatsPerTimeSlot: _seatsPerTimeSlot,
    bookingUid: _bookingUid,
  }: {
    time: string;
    attendees: number;
    seatsPerTimeSlot?: number | null;
    bookingUid?: string;
  }) => {
    // We don't intentionally invalidate schedule here because that could remove the slot itself that was clicked, causing a bad UX.
    // We could start doing that after we fix this behaviour.
    // schedule?.invalidate();

    // Earlier we had multiple tentative slots, but now we can only have one tentative slot.
    setTentativeSelectedTimeslots([time]);
  };

  const scheduleData = schedule?.data;

  const nonEmptyScheduleDays = useNonEmptyScheduleDays(scheduleData?.slots);
  const nonEmptyScheduleDaysFromSelectedDate = nonEmptyScheduleDays.filter(
    (slot) => dayjs(selectedDate).diff(slot, "day") <= 0
  );

  // Creates an array of dates to fetch slots for.
  // If `extraDays` is passed in, we will extend the array with the next `extraDays` days.
  const dates = useMemo(() => {
    if (!extraDays) return [date];
    if (nonEmptyScheduleDaysFromSelectedDate.length > 0) {
      return nonEmptyScheduleDaysFromSelectedDate.slice(0, extraDays);
    }
    return [];
  }, [date, extraDays, nonEmptyScheduleDaysFromSelectedDate]);

  const { slotsPerDay, toggleConfirmButton } = useSlotsForAvailableDates(dates, scheduleData?.slots);

  const overlayCalendarToggled =
    getQueryParam("overlayCalendar") === "true" || localStorage.getItem("overlayCalendarSwitchDefault");

  const onTimeSelect = useCallback(
    (time: string, attendees: number, seatsPerTimeSlot?: number | null, bookingUid?: string) => {
      // Temporarily allow disabling it, till we are sure that it doesn't cause any significant load on the system
      if (PUBLIC_INVALIDATE_AVAILABLE_SLOTS_ON_BOOKING_FORM) {
        // Ensures that user has latest available slots when they are about to confirm the booking by filling up the details
        schedule?.invalidate();
      }
      setTentativeSelectedTimeslots([]);
      // note(Lauris): setting setSeatedEventData before setSelectedTimeslot so that in useSlots we have seated event data available
      // and only then we invoke handleReserveSlot that is triggered by the changes in setSelectedTimeslot.
      if (seatsPerTimeSlot) {
        setSeatedEventData({
          seatsPerTimeSlot,
          attendees,
          bookingUid,
          showAvailableSeatsCount,
        });
      }

      onAvailableTimeSlotSelect(time);

      const isTimeSlotAvailable = !unavailableTimeSlots.includes(time);
      if (skipConfirmStep && isTimeSlotAvailable) {
        onSubmit(time);
      }
      return;
    },
    [
      onSubmit,
      setSeatedEventData,
      skipConfirmStep,
      showAvailableSeatsCount,
      unavailableTimeSlots,
      schedule,
      setTentativeSelectedTimeslots,
      onAvailableTimeSlotSelect,
    ]
  );

  const handleSlotClick = useCallback(
    (selectedSlot: Slot, isOverlapping: boolean) => {
      if ((overlayCalendarToggled && isOverlapping) || skipConfirmStep) {
        toggleConfirmButton(selectedSlot);
      } else {
        onTimeSelect(
          selectedSlot.time,
          selectedSlot?.attendees || 0,
          seatsPerTimeSlot,
          selectedSlot.bookingUid
        );
      }
    },
    [overlayCalendarToggled, onTimeSelect, seatsPerTimeSlot, skipConfirmStep, toggleConfirmButton]
  );

  const { t } = useLocale();
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [waitlistDateYmd, setWaitlistDateYmd] = useState<string | null>(null);
  const eventData = props.event?.data;
  const eventTypeId = eventData?.id ?? null;

  const waitlistConfigQuery = trpc.viewer.waitlist.getPublicConfig.useQuery(
    { eventTypeId },
    { enabled: Boolean(eventTypeId), staleTime: 60_000 }
  );
  const waitlistEnabled = Boolean(waitlistConfigQuery.data?.enabled);

  return (
    <>
      <div
        className={classNames(
          `flex`,
          hideAvailableTimesHeader && "hidden",
          `${customClassNames?.availableTimeSlotsContainer}`
        )}>
        {isLoading ? (
          <div className="mb-3 h-8" />
        ) : (
          slotsPerDay.length > 0 &&
          slotsPerDay.map((slots) => {
            // Check if this day is OOO - since OOO is date-level, just check the first slot
            const isOOODay = slots.slots.length > 0 && slots.slots[0]?.away;
            return (
              <AvailableTimesHeader
                customClassNames={{
                  availableTimeSlotsHeaderContainer: customClassNames?.availableTimeSlotsHeaderContainer,
                  availableTimeSlotsTitle: customClassNames?.availableTimeSlotsTitle,
                  availableTimeSlotsTimeFormatToggle: customClassNames?.availableTimeSlotsTimeFormatToggle,
                }}
                key={slots.date}
                date={dayjs(slots.date)}
                showTimeFormatToggle={!isColumnView && !isOOODay}
                availableMonth={
                  dayjs(selectedDate).format("MM") !== dayjs(slots.date).format("MM")
                    ? dayjs(slots.date).format("MMM")
                    : undefined
                }
              />
            );
          })
        )}
      </div>

      <div
        ref={containerRef}
        className={classNames(
          limitHeight && "no-scrollbar grow overflow-auto md:h-[400px]",
          !limitHeight && "flex h-full w-full flex-row gap-4",
          `${customClassNames?.availableTimeSlotsContainer}`
        )}>
        {isLoading && // Shows exact amount of days as skeleton.
          Array.from({ length: 1 + (extraDays ?? 0) }).map((_, i) => <AvailableTimesSkeleton key={i} />)}
        {!isLoading &&
          slotsPerDay.length > 0 &&
          slotsPerDay.map((slots) => (
            <div key={slots.date} className="no-scrollbar overflow-x-hidden! h-full w-full overflow-y-auto">
              {slots.slots.length === 0 && waitlistEnabled ? (
                <div className="surface-card grid gap-3 rounded-2xl p-5 text-center">
                  <div className="grid gap-1">
                    <p className="type-callout font-semibold text-foreground">
                      {t("waitlist_full_day_title")}
                    </p>
                    <p className="type-footnote text-muted-foreground">{t("waitlist_full_day_subtitle")}</p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => {
                      triggerHaptic("selection");
                      setWaitlistDateYmd(slots.date);
                      setWaitlistOpen(true);
                    }}
                    className={classNames("min-h-[44px] w-full border-transparent", BRAND_BUTTON_CLASS)}>
                    {t("waitlist_join_day_cta")}
                  </Button>
                </div>
              ) : (
                <AvailableTimes
                  className={customClassNames?.availableTimeSlotsContainer}
                  customClassNames={customClassNames?.availableTimes}
                  showTimeFormatToggle={!isColumnView}
                  onTimeSelect={onTimeSelect}
                  onTentativeTimeSelect={onTentativeTimeSelect}
                  unavailableTimeSlots={unavailableTimeSlots}
                  slots={slots.slots}
                  showAvailableSeatsCount={showAvailableSeatsCount}
                  skipConfirmStep={skipConfirmStep}
                  seatsPerTimeSlot={seatsPerTimeSlot}
                  handleSlotClick={handleSlotClick}
                  confirmButtonDisabled={confirmButtonDisabled}
                  confirmStepClassNames={confirmStepClassNames}
                  {...props}
                />
              )}
            </div>
          ))}
      </div>

      {!isLoading && waitlistEnabled && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hairline)] pt-3">
          <span className="type-caption text-muted-foreground">{t("waitlist_general_prompt")}</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              triggerHaptic("selection");
              setWaitlistDateYmd(null);
              setWaitlistOpen(true);
            }}>
            {t("waitlist_join_cta")}
          </Button>
        </div>
      )}

      {waitlistEnabled && eventData && eventData.id && (
        <WaitlistJoinSheet
          open={waitlistOpen}
          onOpenChange={setWaitlistOpen}
          businessName={eventData.owner?.name || eventData.title || ""}
          services={[{ id: eventData.id, title: eventData.title || "", length: eventData.length }]}
          initialEventTypeId={eventData.id}
          initialDateYmd={waitlistDateYmd}
          offerTimeoutMinutes={waitlistConfigQuery.data?.offerTimeoutMinutes ?? 10}
          requirePhoneOtp={waitlistConfigQuery.data?.requirePhoneOtp ?? true}
        />
      )}
    </>
  );
};
