import BookingPageTagManager from "@rondevu/app-store/BookingPageTagManager";
import { Timezone as PlatformTimezoneSelect } from "@rondevu/atoms/timezone";
import dayjs from "@rondevu/dayjs";
import { useEmbedUiConfig } from "@rondevu/embed-core/embed-iframe";
import { updateEmbedBookerState } from "@rondevu/embed-core/src/embed-iframe";
import { useBookerStoreContext } from "@rondevu/features/bookings/Booker/BookerStoreProvider";
import {
  fadeInLeft,
  getBookerSizeClassNames,
  useBookerResizeAnimation,
} from "@rondevu/features/bookings/Booker/config";
import framerFeatures from "@rondevu/features/bookings/Booker/framer-features";
import { useBookerTime } from "@rondevu/features/bookings/Booker/hooks/useBookerTime";
import type { BookerProps } from "@rondevu/features/bookings/Booker/types";
import { FromToTime } from "@rondevu/features/bookings/Booker/utils/dates";
import { isBookingDryRun } from "@rondevu/features/bookings/Booker/utils/isBookingDryRun";
import { isTimeSlotAvailable } from "@rondevu/features/bookings/Booker/utils/isTimeslotAvailable";
import { getQueryParam } from "@rondevu/features/bookings/Booker/utils/query-param";
import { BRAND_SCOPE_CLASS } from "@rondevu/features/bookings/components/brandScope";
import { Header } from "@rondevu/features/bookings/components/Header";
import { BookerSection } from "@rondevu/features/bookings/components/Section";
import { useTimePreferences } from "@rondevu/features/bookings/lib/timePreferences";
import { Dialog } from "@rondevu/features/components/controlled-dialog";
import { scrollIntoViewSmooth } from "@rondevu/lib/browser/browser.utils";
import {
  CLOUDFLARE_SITE_ID,
  CLOUDFLARE_USE_TURNSTILE_IN_BOOKER,
  PUBLIC_INVALIDATE_AVAILABLE_SLOTS_ON_BOOKING_FORM,
} from "@rondevu/lib/constants";
import { useCompatSearchParams } from "@rondevu/lib/hooks/useCompatSearchParams";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { markdownToSafeHTMLClient } from "@rondevu/lib/markdownToSafeHTMLClient";
import { CURRENT_TIMEZONE } from "@rondevu/lib/timezoneConstants";
import type { EventTypeTranslation } from "@rondevu/prisma/client";
import { EventTypeAutoTranslatedField, SchedulingType } from "@rondevu/prisma/enums";
import type { AppliedCouponMetadata } from "@rondevu/prisma/zod-utils";
import { BookerLayouts } from "@rondevu/prisma/zod-utils";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { UserAvatar } from "@rondevu/ui/components/avatar";
import { DialogContent } from "@rondevu/ui/components/dialog";
import { Icon } from "@rondevu/ui/components/icon";
import { UnpublishedEntity } from "@rondevu/ui/components/unpublished-entity";
import TurnstileCaptcha from "@rondevu/web/modules/auth/components/Turnstile";
import { useSkipConfirmStep } from "@rondevu/web/modules/bookings/hooks/useSkipConfirmStep";
import { BookingCoverBanner, getCoverAvatarClass } from "@rondevu/web/modules/gallery/BookingCoverBanner";
import { ReviewsDrawer, ReviewsTriggerPill } from "@rondevu/web/modules/reviews/ReviewsDrawer";
import { useNonEmptyScheduleDays } from "@rondevu/web/modules/schedules/hooks/useNonEmptyScheduleDays";
import { AnimatePresence, LazyMotion, MotionConfig } from "framer-motion";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import StickyBox from "react-sticky-box";
import { Toaster } from "sonner";
import { shallow } from "zustand/shallow";
import i18nConfiguration from "../../../../../i18n.json";
import { useIsQuickAvailabilityCheckFeatureEnabled } from "../hooks/useIsQuickAvailabilityCheckFeatureEnabled";
import type { WrappedBookerProps } from "../types";
import { AvailableTimeSlots } from "./AvailableTimeSlots";
import { BookEventForm } from "./BookEventForm/BookEventForm";
import { BookFormAsModal } from "./BookEventForm/BookFormAsModal";
import { BookerStepper } from "./BookerStepper";
import { BookerMobileSummaryBar, BookerSummaryCard } from "./BookerSummaryCard";
import { CustomerRestrictionCard, useCustomerNoShowStatus } from "./CustomerNoShowStatusBanner";
import { DatePicker } from "./DatePicker";
import { DryRunMessage } from "./DryRunMessage";
import { EventMeta } from "./EventMeta";
import { EventDuration } from "./event-meta/Duration";
import { HavingTroubleFindingTime } from "./HavingTroubleFindingTime";
import { LargeCalendar } from "./LargeCalendar";
import { OverlayCalendar } from "./OverlayCalendar/OverlayCalendar";
import { SeatsAvailabilityText } from "./SeatsAvailabilityText";
import { SlotSelectionModalHeader } from "./SlotSelectionModalHeader";
import { NotFound } from "./Unavailable";
import { VerifyCodeDialog } from "./VerifyCodeDialog";

const WebTimezoneSelect = dynamic(
  () => import("@rondevu/web/modules/timezone/components/TimezoneSelect").then((mod) => mod.TimezoneSelect),
  {
    ssr: false,
  }
);

const getTranslatedEventField = (
  translations: Array<Pick<EventTypeTranslation, "field" | "targetLocale" | "translatedText">> | undefined,
  field: EventTypeAutoTranslatedField,
  locale: string
) => {
  const i18nLocales = i18nConfiguration.locale.targets.concat([i18nConfiguration.locale.source]);

  return translations?.find(
    (trans) =>
      trans.field === field &&
      i18nLocales.includes(trans.targetLocale) &&
      (locale === trans.targetLocale || locale.split("-")[0] === trans.targetLocale)
  )?.translatedText;
};

const stripEmptyRichText = (html: string | null | undefined) => {
  if (!html) return null;
  const cleaned = html.replace(/<p>\s*(<br\s*\/?>)?\s*<\/p>/gi, "").trim();
  return cleaned.length > 0 ? html : null;
};

const BookerComponent = ({
  username,
  eventSlug,
  hideBranding = false,
  entity,
  onOverlayClickNoCalendar,
  onClickOverlayContinue,
  overlaySocialLoginProviders,
  onOverlaySwitchStateChange,
  sessionUsername,
  rescheduleUid,
  hasSession,
  extraOptions,
  bookings,
  verifyEmail,
  slots,
  calendars,
  bookerForm,
  event,
  bookerLayout,
  schedule,
  verifyCode,
  isPlatform,
  orgBannerUrl,
  customClassNames,
  userLocale,
  isBookingDryRun: isBookingDryRunProp,
  renderCaptcha,
  hashedLink,
  confirmButtonDisabled,
  timeZones,
  eventMetaChildren,
  roundRobinHideOrgAndTeam,
  hideOrgTeamAvatar,
  showNoAvailabilityDialog,
  appliedCoupon,
  onApplyCoupon,
}: BookerProps &
  WrappedBookerProps & {
    appliedCoupon?: AppliedCouponMetadata | null;
    onApplyCoupon?: (coupon: AppliedCouponMetadata | null) => void;
  }): JSX.Element | null => {
  const searchParams = useCompatSearchParams();
  const { t, i18n } = useLocale();
  const { timeFormat, timezone } = useBookerTime();
  const [setTimezone] = useTimePreferences((state) => [state.setTimezone]);
  const [bookerState, setBookerState] = useBookerStoreContext(
    (state) => [state.state, state.setState],
    shallow
  );
  const [setBookerStoreTimezone] = useBookerStoreContext((state) => [state.setTimezone], shallow);
  const selectedDate = useBookerStoreContext((state) => state.selectedDate);
  const bookingData = useBookerStoreContext((state) => state.bookingData);
  const storeRescheduleUid = useBookerStoreContext((state) => state.rescheduleUid);

  const [isSlotSelectionModalVisible, setIsSlotSelectionModalVisible] = useBookerStoreContext(
    (state) => [state.isSlotSelectionModalVisible, state.setIsSlotSelectionModalVisible],
    shallow
  );

  const {
    shouldShowFormInDialog,
    extraDays,
    columnViewExtraDays,
    isMobile,
    layout,
    hideEventTypeDetails,
    isEmbed,
    bookerLayouts,
    slotsViewOnSmallScreen,
  } = bookerLayout;

  const [seatedEventData, setSeatedEventData] = useBookerStoreContext(
    (state) => [state.seatedEventData, state.setSeatedEventData],
    shallow
  );
  const { selectedTimeslot, setSelectedTimeslot, allSelectedTimeslots } = slots;
  const [dayCount, setDayCount] = useBookerStoreContext(
    (state) => [state.dayCount, state.setDayCount],
    shallow
  );

  const nonEmptyScheduleDays = useNonEmptyScheduleDays(schedule?.data?.slots).filter(
    (slot) => dayjs(selectedDate).diff(slot, "day") <= 0
  );

  const totalWeekDays = 7;
  const addonDays =
    nonEmptyScheduleDays.length < extraDays
      ? (extraDays - nonEmptyScheduleDays.length + 1) * totalWeekDays
      : 0;
  // Taking one more available slot(extraDays + 1) to calculate the no of days in between, that next and prev button need to shift.
  const availableSlots = nonEmptyScheduleDays.slice(0, extraDays + 1);
  if (nonEmptyScheduleDays.length !== 0) {
    const slotIndex =
      availableSlots.length === extraDays + 1 ? availableSlots.length - 2 : availableSlots.length - 1;
    columnViewExtraDays.current =
      Math.abs(dayjs(selectedDate).diff(availableSlots[slotIndex], "day")) + addonDays;
  }

  const nextSlots =
    Math.abs(dayjs(selectedDate).diff(availableSlots[availableSlots.length - 1], "day")) + addonDays;

  const animationScope = useBookerResizeAnimation(layout, bookerState);

  const timeslotsRef = useRef<HTMLDivElement>(null);
  const isQuickAvailabilityCheckFeatureEnabled = useIsQuickAvailabilityCheckFeatureEnabled();

  const isMonthView = layout === BookerLayouts.MONTH_VIEW;
  const isHeaderLayout = isMonthView || layout === "mobile";
  const StickyOnDesktop = isMobile ? "div" : StickyBox;

  const TimezoneSelect = useMemo(
    () => (isPlatform ? PlatformTimezoneSelect : WebTimezoneSelect),
    [isPlatform]
  );

  // Header layout skips EventMeta, so honour locked event timezones directly here as well.
  useEffect(() => {
    if (!isHeaderLayout || !event.data?.lockTimeZoneToggleOnBookingPage) return;
    const lockedTz = event.data.lockedTimeZone || event.data.schedule?.timeZone;
    if (lockedTz) {
      setTimezone(lockedTz);
      setBookerStoreTimezone(lockedTz);
    }
  }, [isHeaderLayout, event.data, setTimezone, setBookerStoreTimezone]);

  const { bookerFormErrorRef, key, formEmail, bookingForm, errors: formErrors } = bookerForm;

  const { handleBookEvent, errors, loadingStates } = bookings;

  const watchedCfToken = bookingForm.watch("cfToken");

  const {
    isEmailVerificationModalVisible,
    setEmailVerificationModalVisible,
    handleVerifyEmail,
    renderConfirmNotVerifyEmailButtonCond,
    isVerificationCodeSending,
    isPhoneConfirmation,
  } = verifyEmail;

  const { overlayBusyDates, isOverlayCalendarEnabled, connectedCalendars, onToggleCalendar } = calendars;

  const scrolledToTimeslotsOnce = useRef(false);
  const embedUiConfig = useEmbedUiConfig();
  const scrollToTimeSlots = () => {
    // Don't scroll if slots view on small screen is enabled
    if (slotsViewOnSmallScreen) {
      return;
    }

    if (
      isMobile &&
      !scrolledToTimeslotsOnce.current &&
      timeslotsRef.current &&
      !embedUiConfig.disableAutoScroll
    ) {
      // eslint-disable-next-line @rondevu/eslint/no-scroll-into-view-embed -- We are allowing it here because scrollToTimeSlots is called on explicit user action where it makes sense to scroll, remember that the goal is to not do auto-scroll on embed load because that ends up scrolling the embedding webpage too
      scrollIntoViewSmooth(timeslotsRef.current, isEmbed);
      scrolledToTimeslotsOnce.current = true;
    }
  };

  const skipConfirmStep = useSkipConfirmStep(
    bookingForm,
    bookerState,
    layout === BookerLayouts.WEEK_VIEW,
    event?.data?.bookingFields,
    event?.data?.locations
  );

  // Cloudflare Turnstile Captcha
  // Note: process.env may be undefined in embed contexts, so we safely check it
  const isE2E = typeof process !== "undefined" && process.env?.NEXT_PUBLIC_IS_E2E;
  const shouldRenderCaptcha = !!(
    !isE2E &&
    renderCaptcha &&
    CLOUDFLARE_SITE_ID &&
    CLOUDFLARE_USE_TURNSTILE_IN_BOOKER === "1" &&
    (bookerState === "booking" || (bookerState === "selecting_time" && skipConfirmStep))
  );

  const onAvailableTimeSlotSelect = (time: string) => {
    setSelectedTimeslot(time);

    if (!skipConfirmStep) {
      setIsSlotSelectionModalVisible(false);
    }
  };

  updateEmbedBookerState({ bookerState, slotsQuery: schedule });

  useEffect(() => {
    if (event.isPending) return setBookerState("loading");
    if (!selectedDate) return setBookerState("selecting_date");
    if (!selectedTimeslot) return setBookerState("selecting_time");
    const isSkipConfirmStepSupported = layout !== BookerLayouts.WEEK_VIEW;
    if (selectedTimeslot && skipConfirmStep && isSkipConfirmStepSupported)
      return setBookerState("selecting_time");
    return setBookerState("booking");
  }, [event.isPending, selectedDate, selectedTimeslot, setBookerState, skipConfirmStep, layout]);

  const unavailableTimeSlots = isQuickAvailabilityCheckFeatureEnabled
    ? allSelectedTimeslots.filter((slot) => {
        return !isTimeSlotAvailable({
          scheduleData: schedule?.data ?? null,
          slotToCheckInIso: slot,
          quickAvailabilityChecks: slots.quickAvailabilityChecks,
        });
      })
    : [];

  const slot = getQueryParam("slot");

  useEffect(() => {
    setSelectedTimeslot(slot || null);
  }, [slot, setSelectedTimeslot]);

  const onSubmit = (timeSlot?: string) =>
    renderConfirmNotVerifyEmailButtonCond ? handleBookEvent(timeSlot) : handleVerifyEmail();

  const watchedPhone = bookerForm.bookingForm.watch("responses.attendeePhoneNumber");
  const { status: customerNoShowStatus } = useCustomerNoShowStatus({
    eventTypeId: event.data?.id ?? null,
    attendeeEmail: bookerForm.formEmail,
    attendeePhone: typeof watchedPhone === "string" ? watchedPhone : null,
  });
  const isCustomerRestricted = Boolean(customerNoShowStatus?.restricted);
  const effectiveConfirmButtonDisabled = confirmButtonDisabled || isCustomerRestricted;

  const EventBooker = useMemo(() => {
    if (bookerState !== "booking") {
      return null;
    }

    return (
      <BookEventForm
        key={key}
        timeslot={selectedTimeslot}
        shouldRenderCaptcha={shouldRenderCaptcha}
        onCancel={() => {
          setSelectedTimeslot(null);
          // Temporarily allow disabling it, till we are sure that it doesn't cause any significant load on the system
          if (PUBLIC_INVALIDATE_AVAILABLE_SLOTS_ON_BOOKING_FORM) {
            // Ensures that user has latest available slots when they want to re-choose from the slots
            schedule?.invalidate();
          }
          if (seatedEventData.bookingUid) {
            setSeatedEventData({
              ...seatedEventData,
              bookingUid: undefined,
              attendees: undefined,
            });
          }
        }}
        onSubmit={() => (renderConfirmNotVerifyEmailButtonCond ? handleBookEvent() : handleVerifyEmail())}
        errorRef={bookerFormErrorRef}
        errors={{ ...formErrors, ...errors }}
        isTimeslotUnavailable={unavailableTimeSlots.includes(selectedTimeslot || "")}
        loadingStates={loadingStates}
        renderConfirmNotVerifyEmailButtonCond={renderConfirmNotVerifyEmailButtonCond}
        bookingForm={bookingForm}
        eventQuery={event}
        extraOptions={extraOptions}
        isVerificationCodeSending={isVerificationCodeSending}
        confirmButtonDisabled={effectiveConfirmButtonDisabled}
        classNames={{
          confirmButton: customClassNames?.confirmStep?.confirmButton,
          backButton: customClassNames?.confirmStep?.backButton,
        }}
        isPlatform={isPlatform}
        isPhoneConfirmation={isPhoneConfirmation}
      />
    );
  }, [
    bookerFormErrorRef,
    bookerState,
    bookingForm,
    confirmButtonDisabled,
    customClassNames?.confirmStep?.backButton,
    customClassNames?.confirmStep?.confirmButton,
    errors,
    event,
    extraOptions,
    formErrors,
    handleBookEvent,
    handleVerifyEmail,
    isPhoneConfirmation,
    isPlatform,
    isVerificationCodeSending,
    key,
    loadingStates,
    renderConfirmNotVerifyEmailButtonCond,
    schedule,
    seatedEventData,
    selectedTimeslot,
    setSeatedEventData,
    setSelectedTimeslot,
    shouldRenderCaptcha,
    unavailableTimeSlots,
  ]);

  /**
   * Unpublished organization handling - Below
   * - Reschedule links in email are of the organization event for an unpublished org, so we need to allow rescheduling unpublished event
   * - Ideally, we should allow rescheduling only for the event that has an old link(non-org link) but that's a bit complex and we are fine showing all reschedule links on unpublished organization
   */
  const considerUnpublished = entity.considerUnpublished && !rescheduleUid;
  const skipPublicHeaderFetch = Boolean(
    considerUnpublished || (event.isSuccess && !event.data) || bookerState === "loading"
  );

  const primaryUser = event.data?.subsetOfUsers?.[0];
  const profileSlug = event.data?.profile?.username || username;
  const [userBannerUrl, setUserBannerUrl] = useState<string | null>(null);
  const [reviewsOpen, setReviewsOpen] = useState(false);

  useEffect(() => {
    if (skipPublicHeaderFetch || orgBannerUrl || !profileSlug || isPlatform) return;
    let cancelled = false;
    fetch(`/api/public/gallery?username=${encodeURIComponent(profileSlug)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { bannerUrl?: string | null } | null) => {
        if (!cancelled && data && typeof data.bannerUrl === "string") {
          setUserBannerUrl(data.bannerUrl);
        }
      })
      .catch((error) => {
        // Non-critical public gallery banner fetch; fall back to default header silently in production.
        if (process.env.NODE_ENV !== "production") {
          console.debug("[Booker] Failed to load public gallery banner:", error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [skipPublicHeaderFetch, orgBannerUrl, profileSlug, isPlatform]);

  const effectiveBannerUrl = orgBannerUrl || userBannerUrl;
  const hideHostIdentity = Boolean(
    event.data?.schedulingType === SchedulingType.ROUND_ROBIN && roundRobinHideOrgAndTeam
  );
  const publicReviewsQuery = trpc.viewer.public.getPublicReviews.useQuery(
    { username: profileSlug || "" },
    { enabled: !skipPublicHeaderFetch && Boolean(profileSlug) && !isPlatform && !hideHostIdentity }
  );

  if (considerUnpublished) {
    return <UnpublishedEntity {...entity} />;
  }

  if (event.isSuccess && !event.data) {
    return <NotFound />;
  }

  if (bookerState === "loading") {
    return null;
  }

  const resolvedLocale =
    userLocale ?? (typeof navigator !== "undefined" ? navigator.language : i18n.language);
  const translatedTitle = getTranslatedEventField(
    event.data?.fieldTranslations,
    EventTypeAutoTranslatedField.TITLE,
    resolvedLocale
  );
  const translatedDescription = getTranslatedEventField(
    event.data?.fieldTranslations,
    EventTypeAutoTranslatedField.DESCRIPTION,
    resolvedLocale
  );

  const showHeaderAvatar =
    !hideHostIdentity && !(event.data?.schedulingType === SchedulingType.ROUND_ROBIN && hideOrgTeamAvatar);
  const headerServiceTitle = translatedTitle ?? event.data?.title ?? "";
  const hasMultipleDurationSelector = Boolean(
    event.data &&
      (event.data.metadata?.multipleDuration?.length || event.data.isDynamic) &&
      !event.data.metadata?.hideDurationSelectorInBookingPage
  );

  const headerBioHtml = stripEmptyRichText(
    event.data?.profile?.bio ? markdownToSafeHTMLClient(event.data.profile.bio) : null
  );
  const rawDescription = translatedDescription ?? event.data?.description ?? null;
  const headerDescriptionHtml = stripEmptyRichText(
    rawDescription ? markdownToSafeHTMLClient(rawDescription) : null
  );

  const effectiveRescheduleUid = rescheduleUid || storeRescheduleUid;
  const showHeaderTimeslots = bookerState !== "booking" && !(slotsViewOnSmallScreen && isMobile);

  const bookingSeatAttendeesQty = seatedEventData?.attendees || bookingData?.attendees.length;
  const eventTotalSeats = seatedEventData?.seatsPerTimeSlot || event.data?.seatsPerTimeSlot;
  const isHalfFull =
    bookingSeatAttendeesQty && eventTotalSeats && bookingSeatAttendeesQty / eventTotalSeats >= 0.5;
  const isNearlyFull =
    bookingSeatAttendeesQty && eventTotalSeats && bookingSeatAttendeesQty / eventTotalSeats >= 0.83;
  let seatsColorClass = "text-muted-foreground";
  if (isNearlyFull) {
    seatsColorClass = "text-foreground";
  } else if (isHalfFull) {
    seatsColorClass = "text-foreground/80";
  }

  const renderOverlay = () => {
    if (isEmbed) return null;
    return (
      <OverlayCalendar
        isOverlayCalendarEnabled={isOverlayCalendarEnabled}
        connectedCalendars={connectedCalendars}
        overlayBusyDates={overlayBusyDates}
        onToggleCalendar={onToggleCalendar}
        hasSession={hasSession}
        handleClickContinue={onClickOverlayContinue}
        socialLoginProviders={overlaySocialLoginProviders}
        handleSwitchStateChange={onOverlaySwitchStateChange}
        handleClickNoCalendar={() => {
          onOverlayClickNoCalendar();
        }}
      />
    );
  };

  return (
    <>
      {event.data && !isPlatform ? <BookingPageTagManager eventType={event.data} /> : <></>}
      {(isBookingDryRunProp || isBookingDryRun(searchParams)) && <DryRunMessage isEmbed={isEmbed} />}
      <div
        className={classNames(
          // In a popup embed, if someone clicks outside the main(having main class or main tag), it closes the embed
          "main",
          BRAND_SCOPE_CLASS,
          "flex min-h-full w-full flex-col items-center text-foreground",
          !isEmbed && "bg-background",
          isHeaderLayout ? "overflow-x-clip" : "overflow-clip",
          customClassNames?.bookerWrapper
        )}>
        {isHeaderLayout ? (
          <div
            className={classNames(
              "mx-auto grid w-full min-w-0 max-w-[960px] gap-3.5",
              !isEmbed && "px-4 pt-4 pb-16 sm:pt-5 lg:py-4"
            )}>
            {!hideEventTypeDetails && event.data && (
              <header
                data-testid="event-meta"
                className={classNames(
                  "overflow-hidden rounded-xl border border-border bg-card",
                  customClassNames?.eventMetaCustomClassNames?.eventMetaContainer
                )}>
                <BookingCoverBanner
                  bannerUrl={effectiveBannerUrl}
                  alt={event.data.entity?.name || event.data.profile?.name || "Banner"}
                />
                <div
                  className={classNames(
                    "relative z-10 flex flex-col gap-3 px-4 pb-3.5 sm:flex-row sm:items-end sm:px-5",
                    !showHeaderAvatar && "pt-3.5",
                    !effectiveBannerUrl && showHeaderAvatar && "pt-3.5"
                  )}>
                  {showHeaderAvatar && (
                    <UserAvatar
                      size="mdLg"
                      previewSrc={event.data.profile?.image}
                      noOrganizationIndicator={Boolean(event.data.team) || Boolean(hideOrgTeamAvatar)}
                      user={{
                        name: event.data.profile?.name ?? null,
                        username: profileSlug || null,
                        avatarUrl: primaryUser?.avatarUrl ?? null,
                        profile: primaryUser?.profile ?? {
                          id: null,
                          username: profileSlug || null,
                          organizationId: null,
                          organization: null,
                        },
                      }}
                      className={getCoverAvatarClass(Boolean(effectiveBannerUrl))}
                    />
                  )}
                  <div className={classNames("min-w-0 flex-1 sm:pb-0.5", effectiveBannerUrl && "sm:pt-2.5")}>
                    <h1
                      className={classNames(
                        "truncate font-semibold text-lg text-foreground tracking-tight lg:text-xl",
                        customClassNames?.eventMetaCustomClassNames?.eventMetaTitle
                      )}>
                      {hideHostIdentity ? headerServiceTitle : event.data.profile?.name || headerServiceTitle}
                    </h1>
                    {!hideHostIdentity && profileSlug && (
                      <p className="truncate font-sans text-[12px] text-muted-foreground antialiased">
                        {`rondevu.org/${profileSlug}`}
                      </p>
                    )}
                  </div>
                  {(hasMultipleDurationSelector ||
                    !isPlatform ||
                    (publicReviewsQuery.data?.enabled && publicReviewsQuery.data.totalCount > 0)) && (
                    <div className="flex flex-wrap items-center gap-2 self-start sm:mb-1 sm:self-end">
                      {publicReviewsQuery.data?.enabled && publicReviewsQuery.data.totalCount > 0 ? (
                        <ReviewsTriggerPill
                          averageRating={publicReviewsQuery.data.averageRating}
                          totalCount={publicReviewsQuery.data.totalCount}
                          onClick={() => setReviewsOpen(true)}
                        />
                      ) : null}
                      {hasMultipleDurationSelector && (
                        <div className="[&>div]:mr-0">
                          <EventDuration event={event.data} />
                        </div>
                      )}
                      {!isPlatform && (
                        <Header
                          isMyLink={Boolean(username === sessionUsername)}
                          eventSlug={eventSlug}
                          enabledLayouts={bookerLayouts.enabledLayouts}
                          extraDays={extraDays}
                          isMobile={isMobile}
                          nextSlots={nextSlots}
                          renderOverlay={renderOverlay}
                        />
                      )}
                    </div>
                  )}
                </div>
                {headerBioHtml && (
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: Content is sanitized via markdownToSafeHTMLClient
                  <div
                    className="wrap-break-word line-clamp-1 border-border border-t px-4 py-2 text-[13px] text-muted-foreground sm:px-5 [&_a]:!text-foreground [&_a]:underline"
                    dangerouslySetInnerHTML={{ __html: headerBioHtml }}
                  />
                )}
                {headerDescriptionHtml && headerDescriptionHtml !== headerBioHtml && (
                  // biome-ignore lint/security/noDangerouslySetInnerHtml: Content is sanitized via markdownToSafeHTMLClient
                  <div
                    data-testid="event-meta-description"
                    className="wrap-break-word line-clamp-2 border-border border-t px-4 py-2 text-[13px] text-muted-foreground sm:px-5 [&_a]:!text-foreground [&_a]:underline"
                    dangerouslySetInnerHTML={{ __html: headerDescriptionHtml }}
                  />
                )}
                {eventMetaChildren && (
                  <div className="border-border border-t px-4 py-2 sm:px-5">{eventMetaChildren}</div>
                )}
              </header>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <BookerStepper isBooking={bookerState === "booking"} />
              {hideEventTypeDetails && !isPlatform && (
                <Header
                  isMyLink={Boolean(username === sessionUsername)}
                  eventSlug={eventSlug}
                  enabledLayouts={bookerLayouts.enabledLayouts}
                  extraDays={extraDays}
                  isMobile={isMobile}
                  nextSlots={nextSlots}
                  renderOverlay={renderOverlay}
                />
              )}
            </div>

            <div
              className={classNames(
                "grid min-w-0 items-stretch gap-4",
                !isEmbed && "lg:grid-cols-[minmax(0,1fr)_280px]"
              )}>
              <div
                ref={animationScope}
                data-testid="booker-container"
                className={classNames(
                  ...getBookerSizeClassNames(layout, bookerState, hideEventTypeDetails),
                  "grid min-w-0 max-w-full items-start overflow-hidden rounded-xl border border-border bg-card",
                  isEmbed && "border-booker sm:border-booker-width",
                  customClassNames?.bookerContainer
                )}>
                <AnimatePresence>
                  <BookerSection
                    key="book-event-form"
                    area="main"
                    className="h-full min-w-0 w-full p-4 sm:p-6"
                    {...fadeInLeft}
                    visible={bookerState === "booking" && !shouldShowFormInDialog}>
                    {(effectiveRescheduleUid && bookingData) ||
                    (eventTotalSeats && bookingSeatAttendeesQty) ? (
                      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-border border-b pb-3 text-muted-foreground text-xs">
                        {effectiveRescheduleUid && bookingData && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Icon name="calendar" className="size-3.5 shrink-0" />
                            <span>{t("former_time")}:</span>
                            <span className="font-mono line-through tabular-nums" data-testid="former_time_p">
                              <FromToTime
                                date={bookingData.startTime.toString()}
                                duration={null}
                                timeFormat={timeFormat}
                                timeZone={timezone}
                                language={i18n.language}
                              />
                            </span>
                          </div>
                        )}
                        {eventTotalSeats && bookingSeatAttendeesQty ? (
                          <div className={classNames("flex items-center gap-1.5", seatsColorClass)}>
                            <Icon name="user" className="size-3.5 shrink-0" />
                            <SeatsAvailabilityText
                              showExact={!!seatedEventData.showAvailableSeatsCount}
                              totalSeats={eventTotalSeats}
                              bookedSeats={bookingSeatAttendeesQty || 0}
                              variant="fraction"
                            />
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    {isCustomerRestricted && (
                      <div className="mb-4">
                        <CustomerRestrictionCard status={customerNoShowStatus} />
                      </div>
                    )}
                    {EventBooker}
                  </BookerSection>

                  <BookerSection
                    key="datepicker"
                    area="main"
                    visible={bookerState !== "booking"}
                    {...fadeInLeft}
                    initial="visible"
                    className={classNames(
                      "flex h-full w-full shrink flex-col px-4 py-3 md:w-(--booker-main-width)",
                      showHeaderTimeslots && "border-border border-b md:border-r md:border-b-0"
                    )}>
                    <DatePicker
                      classNames={customClassNames?.datePickerCustomClassNames}
                      event={event}
                      slots={schedule?.data?.slots}
                      isLoading={schedule.isPending}
                      scrollToTimeSlots={scrollToTimeSlots}
                      showNoAvailabilityDialog={showNoAvailabilityDialog}
                      onDateChange={() => {
                        if (slotsViewOnSmallScreen) {
                          setIsSlotSelectionModalVisible(true);
                        }
                      }}
                    />
                    <div className="mt-3 flex flex-col gap-2 border-border border-t pt-3 text-muted-foreground text-xs md:mt-auto">
                      {effectiveRescheduleUid && bookingData && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Icon name="calendar" className="size-3.5 shrink-0" />
                          <span>{t("former_time")}:</span>
                          <span className="font-mono line-through tabular-nums" data-testid="former_time_p">
                            <FromToTime
                              date={bookingData.startTime.toString()}
                              duration={null}
                              timeFormat={timeFormat}
                              timeZone={timezone}
                              language={i18n.language}
                            />
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <Icon name="globe" className="size-3.5 shrink-0 text-muted-foreground" />
                        {event.data?.lockTimeZoneToggleOnBookingPage ? (
                          <span
                            className="truncate font-mono text-xs"
                            data-testid="event-meta-current-timezone">
                            {event.data.lockedTimeZone || timezone}
                          </span>
                        ) : (
                          <span className="min-w-0 flex-1" data-testid="event-meta-current-timezone">
                            <TimezoneSelect
                              timeZones={timeZones}
                              menuPosition="fixed"
                              menuPlacement="auto"
                              timezoneSelectCustomClassname={
                                customClassNames?.eventMetaCustomClassNames?.eventMetaTimezoneSelect
                              }
                              classNames={{
                                control: () =>
                                  "min-h-0! p-0 w-full border-0 bg-transparent focus-within:ring-0 shadow-none! text-xs",
                                menu: () => "w-64! max-w-[90vw] mb-1",
                                singleValue: () => "text-muted-foreground font-mono text-xs py-0.5",
                                indicatorsContainer: () => "ml-auto",
                                container: () => "max-w-full",
                              }}
                              value={timezone || CURRENT_TIMEZONE}
                              onChange={({ value }) => {
                                setTimezone(value);
                                setBookerStoreTimezone(value);
                              }}
                            />
                          </span>
                        )}
                      </div>
                    </div>
                  </BookerSection>

                  <BookerSection
                    key="timeslots"
                    area={{ default: "timeslots", month_view: "timeslots" }}
                    visible={showHeaderTimeslots}
                    className={classNames(
                      "flex h-full w-full flex-col overflow-x-auto p-3.5 pb-0 sm:p-4 sm:pb-0 lg:max-h-[420px]",
                      isMonthView && "overflow-hidden"
                    )}
                    ref={timeslotsRef}
                    {...fadeInLeft}>
                    <AvailableTimeSlots
                      onAvailableTimeSlotSelect={onAvailableTimeSlotSelect}
                      customClassNames={customClassNames?.availableTimeSlotsCustomClassNames}
                      extraDays={extraDays}
                      limitHeight={isMonthView}
                      schedule={schedule}
                      isLoading={schedule.isPending}
                      seatsPerTimeSlot={event.data?.seatsPerTimeSlot}
                      unavailableTimeSlots={unavailableTimeSlots}
                      showAvailableSeatsCount={event.data?.seatsShowAvailabilityCount}
                      event={event}
                      loadingStates={loadingStates}
                      renderConfirmNotVerifyEmailButtonCond={renderConfirmNotVerifyEmailButtonCond}
                      isVerificationCodeSending={isVerificationCodeSending}
                      onSubmit={onSubmit}
                      skipConfirmStep={skipConfirmStep}
                      shouldRenderCaptcha={shouldRenderCaptcha}
                      watchedCfToken={watchedCfToken}
                      confirmButtonDisabled={confirmButtonDisabled}
                      confirmStepClassNames={customClassNames?.confirmStep}
                    />
                  </BookerSection>
                </AnimatePresence>
              </div>

              {!isEmbed && event.data && (
                <BookerSummaryCard
                  event={event.data}
                  selectedTimeslot={selectedTimeslot}
                  selectedDate={selectedDate}
                  roundRobinHideOrgAndTeam={roundRobinHideOrgAndTeam}
                  userLocale={userLocale}
                  appliedCoupon={appliedCoupon}
                  onApplyCoupon={onApplyCoupon}
                  attendeeEmail={bookerForm.formEmail}
                  attendeePhone={
                    typeof bookerForm.bookingForm.watch("responses.attendeePhoneNumber") === "string"
                      ? (bookerForm.bookingForm.watch("responses.attendeePhoneNumber") as string)
                      : null
                  }
                />
              )}
            </div>

            <HavingTroubleFindingTime
              visible={bookerState !== "booking" && isMonthView && !isMobile}
              dayCount={dayCount}
              isScheduleLoading={schedule.isLoading}
              onButtonClick={() => {
                setDayCount(null);
              }}
            />

            {shouldRenderCaptcha && (
              <div className="mx-auto">
                <TurnstileCaptcha
                  appearance="interaction-only"
                  onVerify={(token) => {
                    bookingForm.setValue("cfToken", token);
                  }}
                />
              </div>
            )}

            {!isEmbed && event.data && (
              <BookerMobileSummaryBar
                event={event.data}
                selectedTimeslot={selectedTimeslot}
                selectedDate={selectedDate}
                roundRobinHideOrgAndTeam={roundRobinHideOrgAndTeam}
                userLocale={userLocale}
                appliedCoupon={appliedCoupon}
                onApplyCoupon={onApplyCoupon}
                attendeeEmail={bookerForm.formEmail}
                attendeePhone={
                  typeof bookerForm.bookingForm.watch("responses.attendeePhoneNumber") === "string"
                    ? (bookerForm.bookingForm.watch("responses.attendeePhoneNumber") as string)
                    : null
                }
              />
            )}

            {!hideBranding && !isEmbed && (
              <p className="text-center text-muted-foreground text-xs">{t("book_built_with")}</p>
            )}
          </div>
        ) : (
          <>
            <div
              ref={animationScope}
              data-testid="booker-container"
              className={classNames(
                ...getBookerSizeClassNames(layout, bookerState, hideEventTypeDetails),
                "grid max-w-full items-start bg-card dark:scheme-dark sm:transition-[width] sm:duration-300 sm:motion-reduce:transition-none md:flex-row",
                isEmbed && "rounded-xl border-subtle",
                !isEmbed && "sm:transition-[width] sm:duration-300",
                customClassNames?.bookerContainer
              )}>
              <AnimatePresence>
                <BookerSection area="header" className="sticky top-0 z-10 bg-card">
                  <Header
                    isMyLink={Boolean(username === sessionUsername)}
                    eventSlug={eventSlug}
                    enabledLayouts={bookerLayouts.enabledLayouts}
                    extraDays={layout === BookerLayouts.COLUMN_VIEW ? columnViewExtraDays.current : extraDays}
                    isMobile={isMobile}
                    nextSlots={nextSlots}
                    renderOverlay={renderOverlay}
                  />
                </BookerSection>
                <StickyOnDesktop key="meta" className="relative z-10 flex [grid-area:meta]">
                  <BookerSection
                    area="meta"
                    className="max-w-screen flex w-full flex-col md:w-(--booker-meta-width)">
                    {!hideEventTypeDetails && orgBannerUrl && (
                      <img
                        loading="eager"
                        className="-mb-9 h-auto w-full object-contain object-top ltr:rounded-tl-md rtl:rounded-tr-md sm:h-16 sm:object-cover"
                        alt="org banner"
                        src={orgBannerUrl}
                      />
                    )}
                    {!hideEventTypeDetails && (
                      <EventMeta
                        selectedTimeslot={selectedTimeslot}
                        classNames={{
                          eventMetaContainer: customClassNames?.eventMetaCustomClassNames?.eventMetaContainer,
                          eventMetaTitle: customClassNames?.eventMetaCustomClassNames?.eventMetaTitle,
                          eventMetaTimezoneSelect:
                            customClassNames?.eventMetaCustomClassNames?.eventMetaTimezoneSelect,
                        }}
                        event={event.data}
                        isPending={event.isPending}
                        isPlatform={isPlatform}
                        isPrivateLink={!!hashedLink}
                        locale={userLocale}
                        timeZones={timeZones}
                        roundRobinHideOrgAndTeam={roundRobinHideOrgAndTeam}
                        hideOrgTeamAvatar={hideOrgTeamAvatar}
                        hideEventTypeDetails={hideEventTypeDetails}>
                        {eventMetaChildren}
                      </EventMeta>
                    )}
                    <div className="mt-auto px-5 py-3">
                      <DatePicker
                        classNames={customClassNames?.datePickerCustomClassNames}
                        event={event}
                        slots={schedule?.data?.slots}
                        isLoading={schedule.isPending}
                        scrollToTimeSlots={scrollToTimeSlots}
                        showNoAvailabilityDialog={showNoAvailabilityDialog}
                        onDateChange={() => {
                          if (slotsViewOnSmallScreen) {
                            setIsSlotSelectionModalVisible(true);
                          }
                        }}
                      />
                    </div>
                  </BookerSection>
                </StickyOnDesktop>

                <BookerSection
                  key="book-event-form"
                  area="main"
                  className="sticky top-0 -ml-px h-full p-6 md:w-(--booker-main-width) md:border-l"
                  {...fadeInLeft}
                  visible={bookerState === "booking" && !shouldShowFormInDialog}>
                  {EventBooker}
                </BookerSection>

                <BookerSection
                  key="enable-calendar"
                  area="main"
                  visible={layout === BookerLayouts.WEEK_VIEW}
                  className="sticky top-0 -ml-px h-full border-subtle md:border-l"
                  {...fadeInLeft}>
                  <LargeCalendar
                    extraDays={extraDays}
                    schedule={schedule.data}
                    isLoading={schedule.isPending}
                    event={event}
                  />
                </BookerSection>

                <BookerSection
                  key="timeslots"
                  area="main"
                  visible={!(slotsViewOnSmallScreen && isMobile) && layout === BookerLayouts.COLUMN_VIEW}
                  className="sticky top-0 flex h-full w-full flex-col overflow-x-auto border-subtle px-5 py-4 pb-0 rtl:border-r ltr:md:border-l"
                  ref={timeslotsRef}
                  {...fadeInLeft}>
                  <AvailableTimeSlots
                    onAvailableTimeSlotSelect={onAvailableTimeSlotSelect}
                    customClassNames={customClassNames?.availableTimeSlotsCustomClassNames}
                    extraDays={extraDays}
                    limitHeight={false}
                    schedule={schedule}
                    isLoading={schedule.isPending}
                    seatsPerTimeSlot={event.data?.seatsPerTimeSlot}
                    unavailableTimeSlots={unavailableTimeSlots}
                    showAvailableSeatsCount={event.data?.seatsShowAvailabilityCount}
                    event={event}
                    loadingStates={loadingStates}
                    renderConfirmNotVerifyEmailButtonCond={renderConfirmNotVerifyEmailButtonCond}
                    isVerificationCodeSending={isVerificationCodeSending}
                    onSubmit={onSubmit}
                    skipConfirmStep={skipConfirmStep}
                    shouldRenderCaptcha={shouldRenderCaptcha}
                    watchedCfToken={watchedCfToken}
                    confirmButtonDisabled={confirmButtonDisabled}
                    confirmStepClassNames={customClassNames?.confirmStep}
                  />
                </BookerSection>
              </AnimatePresence>
            </div>

            {shouldRenderCaptcha && (
              <div className="mt-auto mb-6 pt-6">
                <TurnstileCaptcha
                  appearance="interaction-only"
                  onVerify={(token) => {
                    bookingForm.setValue("cfToken", token);
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>
      <>
        {verifyCode && formEmail ? (
          <VerifyCodeDialog
            isOpenDialog={isEmailVerificationModalVisible}
            setIsOpenDialog={setEmailVerificationModalVisible}
            email={formEmail}
            isUserSessionRequiredToVerify={false}
            verifyCodeWithSessionNotRequired={verifyCode.verifyCodeWithSessionNotRequired}
            verifyCodeWithSessionRequired={verifyCode.verifyCodeWithSessionRequired}
            error={verifyCode.error}
            resetErrors={verifyCode.resetErrors}
            isPending={verifyCode.isPending}
            setIsPending={verifyCode.setIsPending}
            onResendCode={handleVerifyEmail}
            onDismiss={() => {
              setEmailVerificationModalVisible(false);
              verifyCode.resetErrors();
              verifyCode.setIsPending(false);
            }}
          />
        ) : (
          <></>
        )}
      </>
      <BookFormAsModal
        onCancel={() => setSelectedTimeslot(null)}
        visible={bookerState === "booking" && shouldShowFormInDialog}>
        <div className={BRAND_SCOPE_CLASS}>{EventBooker}</div>
      </BookFormAsModal>
      <Dialog open={isMobile && isSlotSelectionModalVisible}>
        <DialogContent
          type={undefined}
          enableOverflow
          className={classNames(
            BRAND_SCOPE_CLASS,
            "fixed! inset-0! top-0! left-0! m-0! h-screen! max-h-screen! w-screen! max-w-none! translate-x-0! translate-y-0! rounded-none! px-8 pt-0 pb-8"
          )}>
          <SlotSelectionModalHeader
            onClick={() => setIsSlotSelectionModalVisible(false)}
            event={event.data}
            isPlatform={isPlatform}
            timeZones={timeZones}
            selectedDate={selectedDate}
          />
          <AvailableTimeSlots
            onAvailableTimeSlotSelect={onAvailableTimeSlotSelect}
            customClassNames={customClassNames?.availableTimeSlotsCustomClassNames}
            extraDays={extraDays}
            limitHeight={isMonthView}
            schedule={schedule}
            isLoading={schedule.isPending}
            seatsPerTimeSlot={event.data?.seatsPerTimeSlot}
            unavailableTimeSlots={unavailableTimeSlots}
            showAvailableSeatsCount={event.data?.seatsShowAvailabilityCount}
            event={event}
            loadingStates={loadingStates}
            renderConfirmNotVerifyEmailButtonCond={renderConfirmNotVerifyEmailButtonCond}
            isVerificationCodeSending={isVerificationCodeSending}
            onSubmit={onSubmit}
            skipConfirmStep={skipConfirmStep}
            shouldRenderCaptcha={shouldRenderCaptcha}
            watchedCfToken={watchedCfToken}
            confirmButtonDisabled={confirmButtonDisabled}
            confirmStepClassNames={customClassNames?.confirmStep}
            hideAvailableTimesHeader
          />
        </DialogContent>
      </Dialog>
      {profileSlug && !isPlatform && !hideHostIdentity ? (
        <ReviewsDrawer
          open={reviewsOpen}
          onOpenChange={setReviewsOpen}
          username={profileSlug}
          businessName={event.data?.profile?.name || profileSlug}
        />
      ) : null}
      <Toaster position="top-center" />
    </>
  );
};

export const Booker = (
  props: BookerProps &
    WrappedBookerProps & {
      appliedCoupon?: AppliedCouponMetadata | null;
      onApplyCoupon?: (coupon: AppliedCouponMetadata | null) => void;
    }
) => {
  return (
    <LazyMotion strict features={framerFeatures}>
      <MotionConfig reducedMotion="user">
        <BookerComponent {...props} />
      </MotionConfig>
    </LazyMotion>
  );
};
