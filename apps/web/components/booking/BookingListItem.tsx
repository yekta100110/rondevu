import { getPaymentAppData } from "@rondevu/app-store/_utils/payments/getPaymentAppData";
import type { getEventLocationValue } from "@rondevu/app-store/locations";
import { getSuccessPageLocationMessage, guessEventLocationType } from "@rondevu/app-store/locations";
import dayjs from "@rondevu/dayjs";
import { parseAppliedNoShowLoyaltyFromMetadata } from "@rondevu/features/noShow/lib/noShowPolicyMath";
import { formatLira } from "@rondevu/lib/displayPrice";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Controller, useFieldArray, useForm } from "react-hook-form";
// TODO: Use browser locale, implement Intl in Dayjs maybe?
import "@rondevu/dayjs/locales";
import assignmentReasonBadgeTitleMap from "@lib/booking/assignmentReasonBadgeTitleMap";
import { formatTime } from "@rondevu/lib/dayjs";
import { useCopy } from "@rondevu/lib/hooks/useCopy";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { getEveryFreqFor } from "@rondevu/lib/recurringStrings";
import type { AssignmentReason } from "@rondevu/prisma/client";
import { BookingStatus } from "@rondevu/prisma/enums";
import { bookingMetadataSchema } from "@rondevu/prisma/zod-utils";
import { trpc } from "@rondevu/trpc/react";
import type { Ensure } from "@rondevu/types/utils";
import classNames from "@rondevu/ui/classNames";
import { Badge } from "@rondevu/ui/components/badge";
import { Button } from "@rondevu/ui/components/button";
import {
  Dropdown,
  DropdownItem,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@rondevu/ui/components/dropdown";
import { Icon } from "@rondevu/ui/components/icon";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import { buildBookingLink } from "../../modules/bookings/lib/buildBookingLink";
import { useBookingDetailsSheetStore } from "../../modules/bookings/store/bookingDetailsSheetStore";
import type { BookingAttendee } from "../../modules/bookings/types";
import { AcceptBookingButton } from "./AcceptBookingButton";
import { BookingActionsDropdown } from "./actions/BookingActionsDropdown";
import { BookingActionsStoreProvider } from "./actions/BookingActionsStoreProvider";
import { type BookingActionContext, shouldShowPendingActions } from "./actions/bookingActions";
import { BookingStatusBadge, getBookingDisplayStatus } from "./BookingStatusBadge";
import type { BookingItemProps } from "./types";

type ParsedBooking = ReturnType<typeof buildParsedBooking>;
type TeamEvent = Ensure<NonNullable<ParsedBooking["eventType"]>, "team">;
type TeamEventBooking = Omit<ParsedBooking, "eventType"> & {
  eventType: TeamEvent;
};

function buildParsedBooking(booking: BookingItemProps) {
  // The way we fetch bookings there could be eventType object even without an eventType, but id confirms its existence
  const bookingEventType = booking.eventType.id
    ? (booking.eventType as Ensure<
        typeof booking.eventType,
        // It would only ensure that the props are present, if they are optional in the original type. So, it is safe to assert here.
        "id" | "length" | "title" | "slug" | "schedulingType" | "team"
      >)
    : null;

  const parsedMetadata = bookingMetadataSchema.safeParse(booking.metadata ?? null);
  const bookingMetadata = parsedMetadata.success ? parsedMetadata.data : null;

  return {
    ...booking,
    eventType: bookingEventType,
    metadata: bookingMetadata,
  };
}

const ConditionalLink = ({
  children,
  onClick,
  bookingLink,
  className,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  bookingLink: string;
  className?: string;
}) => {
  const { t } = useLocale();

  if (onClick) {
    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onClick();
      }
    };

    return (
      <div
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={handleKeyDown}
        className={className}
        aria-label={t("view_booking_details")}>
        {children}
      </div>
    );
  }
  return (
    <Link href={bookingLink} className={className}>
      {children}
    </Link>
  );
};

function BookingListItem(booking: BookingItemProps) {
  const parsedBooking = buildParsedBooking(booking);
  const itemRef = useRef<HTMLDivElement>(null);

  const { userTimeZone, userTimeFormat: rawUserTimeFormat, userEmail } = booking.loggedInUser;
  const { onClick, onQuickConfirm, onQuickCancel } = booking;
  const {
    t,
    i18n: { language },
  } = useLocale();
  const isTr = language?.startsWith("tr");
  const userTimeFormat = rawUserTimeFormat ?? (isTr ? 24 : 12);
  const durationMinutes = Math.max(5, dayjs(booking.endTime).diff(dayjs(booking.startTime), "minute"));
  const durationLabel =
    durationMinutes >= 60 && durationMinutes % 60 === 0
      ? `${durationMinutes / 60} ${isTr ? "sa" : "h"}`
      : durationMinutes > 60
        ? `${Math.floor(durationMinutes / 60)} ${isTr ? "sa" : "h"} ${durationMinutes % 60} ${isTr ? "dk" : "m"}`
        : `${durationMinutes} ${isTr ? "dk" : "m"}`;

  // Get selected booking UID from store
  // The provider should always be available when BookingListItem is rendered (bookingsV3Enabled is true)
  const selectedBookingUid = useBookingDetailsSheetStore((state) => state.selectedBookingUid);
  const isSelected = !!selectedBookingUid && selectedBookingUid === booking.uid;

  // Scroll into view when this booking becomes selected
  useEffect(() => {
    if (isSelected && itemRef.current) {
      itemRef.current.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [isSelected]);

  const attendeeList = booking.attendees.map((attendee) => ({
    ...attendee,
    noShow: attendee.noShow || false,
  }));

  const isUpcoming = new Date(booking.endTime) >= new Date();
  const isOngoing = isUpcoming && new Date() >= new Date(booking.startTime);
  const isBookingInPast = new Date(booking.endTime) < new Date();
  const isCancelled = booking.status === BookingStatus.CANCELLED;
  const isConfirmed = booking.status === BookingStatus.ACCEPTED;
  const isRejected = booking.status === BookingStatus.REJECTED;
  const isPending = booking.status === BookingStatus.PENDING;
  const isNoShow = attendeeList.some((attendee) => Boolean(attendee.noShow));
  const displayStatus = getBookingDisplayStatus({
    isPending,
    isCancelled,
    isRejected,
    isBookingInPast,
    isNoShow,
  });
  const isRescheduled = booking.fromReschedule !== null;
  const isRecurring = booking.recurringEventId !== null;

  const isTabRecurring = booking.listingStatus === "recurring";
  const isTabUnconfirmed = booking.listingStatus === "unconfirmed";

  const userSeat = booking.seatsReferences.find((seat) => !!userEmail && seat.attendee?.email === userEmail);

  const isAttendee = !!userSeat;

  const paymentAppData = getPaymentAppData(booking.eventType);

  const location = booking.location as ReturnType<typeof getEventLocationValue>;
  const locationVideoCallUrl = parsedBooking.metadata?.videoCallUrl;

  const locationToDisplay = getSuccessPageLocationMessage(
    locationVideoCallUrl ? locationVideoCallUrl : location,
    t,
    booking.status
  );
  const provider = guessEventLocationType(location);

  const isDisabledCancelling = booking.eventType.disableCancelling;
  const isDisabledRescheduling = booking.eventType.disableRescheduling;
  const cardCharged = booking?.payment[0]?.success;

  const getSeatReferenceUid = () => {
    return userSeat?.referenceUid;
  };

  const actionContext: BookingActionContext = {
    booking,
    isUpcoming,
    isOngoing,
    isBookingInPast,
    isCancelled,
    isConfirmed,
    isRejected,
    isPending,
    isRescheduled,
    isRecurring,
    isTabRecurring,
    isTabUnconfirmed,
    isDisabledCancelling,
    isDisabledRescheduling,
    isCalVideoLocation:
      !booking.location ||
      booking.location === "integrations:daily" ||
      (typeof booking.location === "string" && booking.location.trim() === ""),
    showPendingPayment: paymentAppData.enabled && booking.payment.length && !booking.paid,
    isAttendee,
    cardCharged,
    attendeeList,
    getSeatReferenceUid,
    t,
  } as BookingActionContext;

  const RequestSentMessage = () => {
    return (
      <Badge startIcon="send" size="md" variant="gray" data-testid="request_reschedule_sent">
        {t("reschedule_request_sent")}
      </Badge>
    );
  };

  const bookingYear = dayjs(booking.startTime).year();
  const currentYear = dayjs().year();
  const isDifferentYear = bookingYear !== currentYear;

  const startTime = dayjs(booking.startTime)
    .tz(userTimeZone)
    .locale(language)
    .format(isUpcoming ? (isDifferentYear ? "ddd, D MMM YYYY" : "ddd, D MMM") : "D MMMM YYYY");

  // Getting accepted recurring dates to show
  const recurringDates = booking.recurringInfo?.bookings[BookingStatus.ACCEPTED]
    .concat(booking.recurringInfo?.bookings[BookingStatus.CANCELLED])
    .concat(booking.recurringInfo?.bookings[BookingStatus.PENDING])
    .sort((date1: Date, date2: Date) => date1.getTime() - date2.getTime());

  const bookingLink = buildBookingLink({
    bookingUid: booking.uid,
    allRemainingBookings: isTabRecurring,
    email: booking.attendees?.[0]?.email,
  });

  const title = booking.title;
  const primaryAttendee = booking.attendees[0];
  const primaryAttendeeName = primaryAttendee?.name?.trim() || primaryAttendee?.phoneNumber?.trim() || title;
  const serviceTitle = parsedBooking.eventType?.title;
  const secondaryMeta = [
    serviceTitle,
    parsedBooking.eventType?.team?.name,
    primaryAttendee?.phoneNumber && primaryAttendee.phoneNumber !== primaryAttendeeName
      ? primaryAttendee.phoneNumber
      : null,
  ]
    .filter((part): part is string => Boolean(part && part.trim()))
    .join(" · ");

  const showPendingPayment = paymentAppData.enabled && booking.payment.length && !booking.paid;

  return (
    <div
      ref={itemRef}
      data-testid="booking-item"
      data-today={String(booking.isToday)}
      data-booking-list-item="true"
      data-booking-uid={booking.uid}
      className={classNames(
        "group relative w-full transition-colors duration-150 ease-out",
        "hover:bg-muted/40",
        isSelected &&
          "bg-accent before:absolute before:top-0 before:left-0 before:h-full before:w-[3px] before:bg-foreground"
      )}>
      <div className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
        {/* Column 1: Vertical 28px Time Block (14:00 + 45 dk) & Date */}
        <ConditionalLink
          onClick={onClick}
          bookingLink={bookingLink}
          className="flex cursor-pointer items-center justify-between gap-3 sm:w-44 sm:shrink-0 sm:justify-start">
          <div
            data-testid="booking-time-block"
            className="flex min-h-[28px] w-14 shrink-0 flex-col justify-center border-border/70 border-r pr-2.5">
            <span className="tnum font-mono font-semibold text-[13px] leading-tight text-foreground antialiased">
              {formatTime(booking.startTime, userTimeFormat, userTimeZone)}
            </span>
            <span className="type-micro tnum text-muted-foreground leading-tight">{durationLabel}</span>
          </div>
          <div className="min-w-0 font-sans text-[12.5px] text-muted-foreground tabular-nums leading-snug antialiased">
            {startTime}
          </div>
        </ConditionalLink>

        {/* Column 2: Customer Name & Service (unclamped flexible width) */}
        <div
          data-testid="title-and-attendees"
          className={classNames("min-w-0 flex-1", isRejected && "line-through")}>
          <ConditionalLink
            onClick={onClick}
            bookingLink={bookingLink}
            className="block min-w-0 cursor-pointer">
            <div className="flex min-w-0 items-center gap-2">
              <span
                title={primaryAttendeeName}
                className={classNames(
                  "line-clamp-1 font-semibold text-[14px] text-foreground leading-snug",
                  isCancelled && "line-through opacity-70"
                )}>
                {primaryAttendeeName}
              </span>
              {showPendingPayment && (
                <Badge className="shrink-0 font-mono text-[11px]" variant="gray">
                  {t("pending_payment")}
                </Badge>
              )}
            </div>
            {secondaryMeta && (
              <p
                title={secondaryMeta}
                className="mt-0.5 truncate text-[12.5px] text-muted-foreground leading-snug">
                {secondaryMeta}
              </p>
            )}
            {!isPending &&
              (provider?.label ||
                (typeof locationToDisplay === "string" && locationToDisplay?.startsWith("https://"))) &&
              locationToDisplay.startsWith("http") && (
                <a
                  href={locationToDisplay}
                  onClick={(e) => e.stopPropagation()}
                  target="_blank"
                  title={locationToDisplay}
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 text-foreground text-xs underline-offset-4 hover:underline">
                  {provider?.iconUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={provider.iconUrl}
                      width={14}
                      height={14}
                      className="h-3.5 w-3.5 rounded-sm"
                      alt={`${provider?.label} logo`}
                    />
                  )}
                  {provider?.label
                    ? t("join_event_location", { eventLocationType: provider?.label })
                    : t("join_meeting")}
                </a>
              )}
          </ConditionalLink>
        </div>

        {/* Column 3: Status & Single Actions Menu */}
        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
          <div className="flex items-center gap-2">
            <BookingStatusBadge status={displayStatus} />
            {isCancelled && booking.rescheduled && <RequestSentMessage />}
          </div>
          <div className="flex items-center gap-1.5">
            {shouldShowPendingActions(actionContext) &&
              (onQuickConfirm ? (
                <Button
                  size="sm"
                  color="primary"
                  data-testid="quick-confirm-booking"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic("success");
                    onQuickConfirm();
                  }}>
                  {t("confirm")}
                </Button>
              ) : (
                <AcceptBookingButton
                  bookingId={booking.id}
                  bookingUid={booking.uid}
                  recurringEventId={booking.recurringEventId}
                  isRecurring={isRecurring}
                  isTabRecurring={isTabRecurring}
                  isTabUnconfirmed={isTabUnconfirmed}
                />
              ))}
            {onQuickCancel &&
              !isCancelled &&
              !isRejected &&
              !isBookingInPast &&
              !isDisabledCancelling && (
                <Button
                  size="sm"
                  color="minimal"
                  data-testid="quick-cancel-booking"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerHaptic("warning");
                    onQuickCancel();
                  }}
                  className="text-muted-foreground hover:text-destructive">
                  {t("cancel")}
                </Button>
              )}
            <BookingActionsDropdown booking={booking} context="list" />
          </div>
        </div>
      </div>
      <BookingItemBadges
        booking={booking}
        isPending={isPending}
        isRejected={isRejected}
        recurringDates={recurringDates}
        userTimeFormat={userTimeFormat}
        userTimeZone={userTimeZone}
        isRescheduled={isRescheduled}
        onAssignmentReasonClick={undefined}
      />
    </div>
  );
}

const BookingItemBadges = ({
  booking,
  recurringDates,
  userTimeFormat,
  userTimeZone,
  isRescheduled,
  onAssignmentReasonClick,
}: {
  booking: BookingItemProps;
  isPending: boolean;
  isRejected: boolean;
  recurringDates: Date[] | undefined;
  userTimeFormat: number | null | undefined;
  userTimeZone: string | undefined;
  isRescheduled: boolean;
  onAssignmentReasonClick?: () => void;
}) => {
  const { t } = useLocale();

  const hasRecurringBadge = Boolean(
    recurringDates !== undefined &&
      booking.recurringInfo &&
      booking.eventType?.recurringEvent?.freq != null &&
      (booking.listingStatus === "recurring" ||
        booking.listingStatus === "unconfirmed" ||
        booking.listingStatus === "cancelled")
  );
  const parsedLoyalty = parseAppliedNoShowLoyaltyFromMetadata(booking.metadata);
  const hasAnyBadge =
    isRescheduled ||
    Boolean(booking.eventType?.team) ||
    booking?.assignmentReasonSortedByCreatedAt.length > 0 ||
    Boolean(booking.report) ||
    Boolean(booking.paid) ||
    Boolean(parsedLoyalty) ||
    hasRecurringBadge;

  if (!hasAnyBadge) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2 px-4 pb-3 sm:pl-[10rem]">
      {isRescheduled && (
        <Tooltip content={`${t("rescheduled_by")} ${booking.rescheduler}`}>
          <Badge variant="gray" className="font-mono text-[11px] ltr:mr-2 rtl:ml-2">
            {t("rescheduled")}
          </Badge>
        </Tooltip>
      )}
      {booking.eventType?.team && (
        <Badge className="font-mono text-[11px] ltr:mr-2 rtl:ml-2" variant="gray">
          {booking.eventType.team.name}
        </Badge>
      )}
      {booking?.assignmentReasonSortedByCreatedAt.length > 0 && (
        <AssignmentReasonTooltip
          assignmentReason={
            booking.assignmentReasonSortedByCreatedAt[booking.assignmentReasonSortedByCreatedAt.length - 1]
          }
          onClick={onAssignmentReasonClick}
        />
      )}
      {booking.report && (
        <Tooltip
          content={
            <div className="text-xs">
              {(() => {
                const reasonKey = `report_reason_${booking.report.reason.toLowerCase()}`;
                const reasonText = t(reasonKey);
                return booking.report.description
                  ? `${reasonText}: ${booking.report.description}`
                  : reasonText;
              })()}
            </div>
          }>
          <Badge className="font-mono text-[11px] ltr:mr-2 rtl:ml-2" variant="gray">
            {t("reported")}
          </Badge>
        </Tooltip>
      )}
      {booking.paid && !booking.payment[0] ? (
        <Badge className="font-mono text-[11px] ltr:mr-2 rtl:ml-2" variant="gray">
          {t("error_collecting_card")}
        </Badge>
      ) : booking.paid ? (
        <Badge className="font-mono text-[11px] ltr:mr-2 rtl:ml-2" variant="gray" data-testid="paid_badge">
          {booking.payment[0].paymentOption === "HOLD" ? t("card_held") : t("paid")}
        </Badge>
      ) : null}
      {parsedLoyalty && (
        <Badge
          className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 ltr:mr-2 rtl:ml-2"
          variant="gray"
          data-testid="loyalty_discount_badge">
          {parsedLoyalty.discountType === "PERCENT"
            ? `Sadakat −%${parsedLoyalty.discountValue} · ${formatLira(parsedLoyalty.netAmount)}`
            : `Sadakat −${formatLira(parsedLoyalty.discountAmount)} · ${formatLira(parsedLoyalty.netAmount)}`}
        </Badge>
      )}
      {recurringDates !== undefined && (
        <div className="text-muted -mt-1 text-sm">
          <RecurringBookingsTooltip
            userTimeFormat={userTimeFormat}
            userTimeZone={userTimeZone}
            booking={booking}
            recurringDates={recurringDates}
          />
        </div>
      )}
    </div>
  );
};

interface RecurringBookingsTooltipProps {
  booking: BookingItemProps;
  recurringDates: Date[];
  userTimeZone: string | undefined;
  userTimeFormat: number | null | undefined;
}

const RecurringBookingsTooltip = ({
  booking,
  recurringDates,
  userTimeZone,
  userTimeFormat,
}: RecurringBookingsTooltipProps) => {
  const {
    t,
    i18n: { language },
  } = useLocale();
  const now = new Date();
  const recurringCount = recurringDates.filter((recurringDate) => {
    return (
      recurringDate >= now &&
      !booking.recurringInfo?.bookings[BookingStatus.CANCELLED]
        .map((date) => date.toString())
        .includes(recurringDate.toString())
    );
  }).length;

  return (
    (booking.recurringInfo &&
      booking.eventType?.recurringEvent?.freq != null &&
      (booking.listingStatus === "recurring" ||
        booking.listingStatus === "unconfirmed" ||
        booking.listingStatus === "cancelled") && (
        <div className="underline decoration-current decoration-dashed underline-offset-2">
          <div className="flex">
            <Tooltip
              content={recurringDates.map((aDate, key) => {
                const pastOrCancelled =
                  aDate < now ||
                  booking.recurringInfo?.bookings[BookingStatus.CANCELLED]
                    .map((date) => date.toString())
                    .includes(aDate.toString());
                return (
                  <p key={key} className={classNames(pastOrCancelled && "line-through")}>
                    {formatTime(aDate, userTimeFormat, userTimeZone)}
                    {" - "}
                    {dayjs(aDate).locale(language).format("D MMMM YYYY")}
                  </p>
                );
              })}>
              <div className="text-default">
                <Icon
                  name="refresh-ccw"
                  strokeWidth="3"
                  className="text-muted float-left mr-1 mt-1.5 inline-block h-3 w-3"
                />
                <p className="mt-1 pl-5 text-xs">
                  {booking.status === BookingStatus.ACCEPTED
                    ? `${t("event_remaining_other", {
                        count: recurringCount,
                      })}`
                    : getEveryFreqFor({
                        t,
                        recurringEvent: booking.eventType.recurringEvent,
                        recurringCount: booking.recurringInfo.count,
                      })}
                </p>
              </div>
            </Tooltip>
          </div>
        </div>
      )) ||
    null
  );
};

interface UserProps {
  id: number;
  name: string | null;
  email: string;
}

const FirstAttendee = ({
  user,
  currentEmail,
  hideOrganizerEmail,
}: {
  user: UserProps;
  currentEmail: string | null | undefined;
  hideOrganizerEmail?: boolean;
}) => {
  const { t } = useLocale();
  if (user.email === currentEmail) {
    return <div className="inline-block">{t("you")}</div>;
  }
  if (hideOrganizerEmail) {
    return <span className="inline-block">{user.name || ""}</span>;
  }
  return (
    <a
      key={user.email}
      className="hover:text-subtle"
      href={`mailto:${user.email}`}
      onClick={(e) => e.stopPropagation()}>
      {user.name || user.email}
    </a>
  );
};

type NoShowProps = {
  bookingUid: string;
  isBookingInPast: boolean;
};

const Attendee = (
  attendeeProps: BookingAttendee &
    NoShowProps & {
      hideOrganizerEmail?: boolean;
      organizerEmail?: string | null;
      eventTypeHosts?: Array<{ user: { email: string } | null }> | null;
    }
) => {
  const {
    email,
    name,
    bookingUid,
    isBookingInPast,
    noShow,
    phoneNumber,
    user,
    hideOrganizerEmail,
    organizerEmail,
    eventTypeHosts,
    historicalNoShowCount,
  } = attendeeProps;
  const { t } = useLocale();

  const utils = trpc.useUtils();
  const [openDropdown, setOpenDropdown] = useState(false);
  const { copyToClipboard, isCopied } = useCopy();

  const noShowMutation = trpc.viewer.loggedInViewerRouter.markNoShow.useMutation({
    onSuccess: async (data) => {
      showToast(data.message, "success");
      await utils.viewer.bookings.invalidate();
    },
    onError: (err) => {
      showToast(err.message, "error");
    },
  });

  const displayName = user?.name || name || user?.email || email;

  const isTeamMemberOrHost =
    email === organizerEmail || eventTypeHosts?.some((host) => host.user?.email === email);
  const shouldHideEmail = hideOrganizerEmail && isTeamMemberOrHost;
  const count = historicalNoShowCount ?? 0;

  return (
    <Dropdown open={openDropdown} onOpenChange={setOpenDropdown}>
      <DropdownMenuTrigger asChild>
        <button
          data-testid="guest"
          onClick={(e) => e.stopPropagation()}
          className="radix-state-open:text-subtle inline-flex items-center gap-1.5 transition hover:text-subtle">
          <span>{displayName}</span>
          {count >= 1 ? (
            <Badge variant="gray" size="sm" startIcon="eye-off" data-testid="historical-no-show-badge">
              {count > 1
                ? t("no_show_badge_with_count", {
                    count,
                    defaultValue: `Katılmadı (${count})`,
                  })
                : t("no_show_badge", { defaultValue: "Katılmadı" })}
            </Badge>
          ) : noShow ? (
            <Icon name="eye-off" className="inline h-4" />
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuPortal>
        <DropdownMenuContent>
          {!isSmsCalEmail(email) && !shouldHideEmail && (
            <DropdownMenuItem className="focus:outline-none">
              <DropdownItem
                StartIcon="mail"
                href={`mailto:${email}`}
                onClick={(e) => {
                  setOpenDropdown(false);
                  e.stopPropagation();
                }}>
                <a href={`mailto:${email}`}>{t("email")}</a>
              </DropdownItem>
            </DropdownMenuItem>
          )}

          <DropdownMenuItem className="focus:outline-none">
            <DropdownItem
              StartIcon={isCopied ? "clipboard-check" : "clipboard"}
              onClick={(e) => {
                e.preventDefault();
                const isEmailCopied = isSmsCalEmail(email);
                copyToClipboard(isEmailCopied ? email : (phoneNumber ?? ""));
                setOpenDropdown(false);
                showToast(isEmailCopied ? t("email_copied") : t("phone_number_copied"), "success");
              }}>
              {!isCopied ? t("copy") : t("copied")}
            </DropdownItem>
          </DropdownMenuItem>

          {isBookingInPast && (
            <DropdownMenuItem className="focus:outline-none">
              <DropdownItem
                data-testid={noShow ? "unmark-no-show" : "mark-no-show"}
                onClick={(e) => {
                  e.preventDefault();
                  setOpenDropdown(false);
                  noShowMutation.mutate({ bookingUid, attendees: [{ noShow: !noShow, email }] });
                }}
                StartIcon={noShow ? "eye" : "eye-off"}>
                {noShow ? t("unmark_as_no_show") : t("mark_as_no_show")}
              </DropdownItem>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenuPortal>
    </Dropdown>
  );
};

type GroupedAttendeeProps = {
  attendees: BookingAttendee[];
  bookingUid: string;
};

const GroupedAttendees = (groupedAttendeeProps: GroupedAttendeeProps) => {
  const { bookingUid, attendees } = groupedAttendeeProps;
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const noShowMutation = trpc.viewer.loggedInViewerRouter.markNoShow.useMutation({
    onSuccess: async (data) => {
      showToast(t(data.message), "success");
      await utils.viewer.bookings.invalidate();
    },
    onError: (err) => {
      showToast(err.message, "error");
    },
  });

  type FormValues = {
    attendees: Array<{ id: number; email: string; noShow: boolean }>;
  };

  const { control, handleSubmit } = useForm<FormValues>({
    defaultValues: {
      attendees: attendees.map((a) => ({ id: a.id, email: a.email, noShow: a.noShow || false })),
    },
    mode: "onBlur",
  });

  const { fields } = useFieldArray({
    control,
    name: "attendees",
  });

  const onSubmit = (data: FormValues) => {
    const filteredData = data.attendees.slice(1).map((attendee) => ({
      email: attendee.email,
      noShow: attendee.noShow,
    }));
    noShowMutation.mutate({ bookingUid, attendees: filteredData });
    setOpenDropdown(false);
  };

  const [openDropdown, setOpenDropdown] = useState(false);

  return (
    <Dropdown open={openDropdown} onOpenChange={setOpenDropdown}>
      <DropdownMenuTrigger asChild>
        <button
          data-testid="more-guests"
          onClick={(e) => e.stopPropagation()}
          className="radix-state-open:text-subtle transition hover:text-subtle focus:outline-none">
          {t("plus_more", { count: attendees.length - 1 })}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[300px]">
        <DropdownMenuLabel className="font-medium text-muted-foreground text-xs">
          {t("mark_as_no_show_title")}
        </DropdownMenuLabel>
        <form onSubmit={handleSubmit(onSubmit)}>
          {fields.slice(1).map((field, index) => {
            const attendee = attendees[index + 1];
            const displayName =
              attendee.user?.name || attendee.name || attendee.user?.email || attendee.email;
            const hasName = attendee.name || attendee.user?.name;

            return (
              <Controller
                key={field.id}
                name={`attendees.${index + 1}.noShow`}
                control={control}
                render={({ field: { onChange, value } }) => (
                  <DropdownMenuCheckboxItem
                    checked={value || false}
                    onCheckedChange={onChange}
                    className="focus:outline-none"
                    onClick={(e) => {
                      e.preventDefault();
                      onChange(!value);
                    }}>
                    <div className={`w-full ${value ? "line-through" : ""}`}>
                      {hasName ? (
                        <>
                          <div>{displayName}</div>
                          <div className="text-subtle text-xs">{field.email}</div>
                        </>
                      ) : (
                        <div>{field.email}</div>
                      )}
                    </div>
                  </DropdownMenuCheckboxItem>
                )}
              />
            );
          })}
          <DropdownMenuSeparator />
          <div className="flex justify-end p-2">
            <Button
              data-testid="update-no-show"
              color="secondary"
              onClick={(e) => {
                e.preventDefault();
                handleSubmit(onSubmit)();
              }}>
              {t("mark_as_no_show_title")}
            </Button>
          </div>
        </form>
      </DropdownMenuContent>
    </Dropdown>
  );
};

const GroupedGuests = ({ guests }: { guests: BookingAttendee[] }) => {
  const [openDropdown, setOpenDropdown] = useState(false);
  const { t } = useLocale();
  const { copyToClipboard, isCopied } = useCopy();
  const [selectedEmail, setSelectedEmail] = useState("");

  return (
    <Dropdown
      open={openDropdown}
      onOpenChange={(value) => {
        setOpenDropdown(value);
        setSelectedEmail("");
      }}>
      <DropdownMenuTrigger asChild>
        <button
          onClick={(e) => e.stopPropagation()}
          className="radix-state-open:text-subtle transition hover:text-subtle focus:outline-none">
          {t("plus_more", { count: guests.length - 1 })}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-[300px]">
        <DropdownMenuLabel className="font-medium text-muted-foreground text-xs">
          {t("guests")}
        </DropdownMenuLabel>
        {guests.slice(1).map((guest) => {
          const displayName = guest.user?.name || guest.name || guest.user?.email || guest.email;
          const hasName = guest.name || guest.user?.name;

          return (
            <DropdownMenuItem key={guest.id}>
              <DropdownItem
                className="pr-6 focus:outline-none"
                StartIcon={selectedEmail === guest.email ? "circle-check" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setSelectedEmail(guest.email);
                }}>
                <div className={`${selectedEmail !== guest.email ? "pl-6" : ""}`}>
                  {hasName ? (
                    <>
                      <div>{displayName}</div>
                      <div className="text-subtle text-xs">{guest.email}</div>
                    </>
                  ) : (
                    <div>{guest.email}</div>
                  )}
                </div>
              </DropdownItem>
            </DropdownMenuItem>
          );
        })}
        <DropdownMenuSeparator />
        <div className="flex justify-end gap-2 p-2">
          <Link href={`mailto:${selectedEmail}`}>
            <Button
              color="secondary"
              disabled={selectedEmail.length === 0}
              onClick={(e) => {
                setOpenDropdown(false);
                e.stopPropagation();
              }}>
              {t("email")}
            </Button>
          </Link>
          <Button
            color="secondary"
            disabled={selectedEmail.length === 0}
            onClick={(e) => {
              e.preventDefault();
              copyToClipboard(selectedEmail);
              showToast(t("email_copied"), "success");
            }}>
            {!isCopied ? t("copy") : t("copied")}
          </Button>
        </div>
      </DropdownMenuContent>
    </Dropdown>
  );
};

const DisplayAttendees = ({
  attendees,
  user,
  currentEmail,
  bookingUid,
  isBookingInPast,
  hideOrganizerEmail,
  organizerEmail,
  eventTypeHosts,
}: {
  attendees: BookingAttendee[];
  user: UserProps | null;
  currentEmail?: string | null;
  bookingUid: string;
  isBookingInPast: boolean;
  hideOrganizerEmail?: boolean;
  organizerEmail?: string | null;
  eventTypeHosts?: Array<{ user: { email: string } | null }> | null;
}) => {
  const { t } = useLocale();
  attendees.sort((a, b) => a.id - b.id);

  return (
    <div className="text-emphasis text-sm" onClick={(e) => e.stopPropagation()}>
      {user && (
        <FirstAttendee user={user} currentEmail={currentEmail} hideOrganizerEmail={hideOrganizerEmail} />
      )}
      {attendees.length > 1 ? <span>,&nbsp;</span> : <span>&nbsp;{t("and")}&nbsp;</span>}
      <Attendee
        {...attendees[0]}
        bookingUid={bookingUid}
        isBookingInPast={isBookingInPast}
        hideOrganizerEmail={hideOrganizerEmail}
        organizerEmail={organizerEmail}
        eventTypeHosts={eventTypeHosts}
      />
      {attendees.length > 1 && (
        <>
          <div className="text-emphasis inline-block text-sm">&nbsp;{t("and")}&nbsp;</div>
          {attendees.length > 2 ? (
            <Tooltip
              content={attendees.slice(1).map((attendee) => (
                <p key={attendee.email}>
                  <Attendee
                    {...attendee}
                    bookingUid={bookingUid}
                    isBookingInPast={isBookingInPast}
                    hideOrganizerEmail={hideOrganizerEmail}
                    organizerEmail={organizerEmail}
                    eventTypeHosts={eventTypeHosts}
                  />
                </p>
              ))}>
              {isBookingInPast ? (
                <GroupedAttendees attendees={attendees} bookingUid={bookingUid} />
              ) : (
                <GroupedGuests guests={attendees} />
              )}
            </Tooltip>
          ) : (
            <Attendee
              {...attendees[1]}
              bookingUid={bookingUid}
              isBookingInPast={isBookingInPast}
              hideOrganizerEmail={hideOrganizerEmail}
              organizerEmail={organizerEmail}
              eventTypeHosts={eventTypeHosts}
            />
          )}
        </>
      )}
    </div>
  );
};

const AssignmentReasonTooltip = ({
  assignmentReason,
  onClick,
}: {
  assignmentReason: Pick<AssignmentReason, "reasonEnum" | "reasonString">;
  onClick?: () => void;
}) => {
  const { t } = useLocale();
  const badgeTitle = assignmentReasonBadgeTitleMap(assignmentReason.reasonEnum);
  return (
    <Tooltip content={<p>{assignmentReason.reasonString}</p>}>
      <Badge
        className={classNames("ltr:mr-2 rtl:ml-2", onClick && "cursor-pointer hover:opacity-80")}
        variant="gray"
        onClick={onClick}>
        {t(badgeTitle)}
      </Badge>
    </Tooltip>
  );
};

// Wrap BookingListItem with BookingActionsStoreProvider to provide isolated store for each booking
const BookingListItemWithProvider = (props: BookingItemProps) => {
  return (
    <BookingActionsStoreProvider>
      <BookingListItem {...props} />
    </BookingActionsStoreProvider>
  );
};

export default BookingListItemWithProvider;
