import process from "node:process";
import { DailyLocationType } from "@rondevu/app-store/constants";
import { FAKE_DAILY_CREDENTIAL } from "@rondevu/app-store/dailyvideo/lib/VideoApiAdapter";
import { eventTypeMetaDataSchemaWithTypedApps } from "@rondevu/app-store/zod-utils";
import dayjs from "@rondevu/dayjs";
import { sendCancelledEmailsAndSMS } from "@rondevu/emails/email-manager";
import { BookingReferenceRepository } from "@rondevu/features/bookingReference/repositories/BookingReferenceRepository";
import EventManager from "@rondevu/features/bookings/lib/EventManager";
import { getCalEventResponses } from "@rondevu/features/bookings/lib/getCalEventResponses";
import { processNoShowFeeOnCancellation } from "@rondevu/features/bookings/lib/payment/processNoShowFeeOnCancellation";
import { processPaymentRefund } from "@rondevu/features/bookings/lib/payment/processPaymentRefund";
import {
  type EventTypeBrandingData,
  getEventTypeService,
} from "@rondevu/features/eventtypes/di/EventTypeService.container";
import tasker from "@rondevu/features/tasker";
import { UserRepository } from "@rondevu/features/users/repositories/UserRepository";
import type { GetSubscriberOptions } from "@rondevu/features/webhooks/lib/getWebhooks";
import getWebhooks from "@rondevu/features/webhooks/lib/getWebhooks";
import {
  cancelNoShowTasksForBooking,
  deleteWebhookScheduledTriggers,
} from "@rondevu/features/webhooks/lib/scheduleTrigger";
import sendPayload from "@rondevu/features/webhooks/lib/sendOrSchedulePayload";
import type { EventTypeInfo } from "@rondevu/features/webhooks/lib/sendPayload";
import { notifyWaitlistBookingFreedSafe } from "@rondevu/features/waitlist/services/WaitlistService";
import { notifyBookingWhatsAppSafe } from "@rondevu/features/whatsapp/services/WhatsAppBookingNotificationService";
import { getTranslation } from "@rondevu/i18n/server";
import { contructEmailFromPhoneNumber } from "@rondevu/lib/contructEmailFromPhoneNumber";
import { HttpError } from "@rondevu/lib/http-error";
import { isPrismaObjOrUndefined } from "@rondevu/lib/isPrismaObj";
import { parseRecurringEvent } from "@rondevu/lib/isRecurringEvent";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import logger from "@rondevu/lib/logger";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { safeStringify } from "@rondevu/lib/safeStringify";
import { isPrismaError } from "@rondevu/lib/server/getServerErrorFromUnknown";
import { getTimeFormatStringFromUserTimeFormat } from "@rondevu/lib/timeFormat";
// TODO: Prisma import would be used from DI in a followup PR when we remove `handler` export
import prisma from "@rondevu/prisma";
import type { WebhookTriggerEvents } from "@rondevu/prisma/enums";
import { BookingStatus } from "@rondevu/prisma/enums";
import type { EventTypeMetadata } from "@rondevu/prisma/zod-utils";
import { bookingCancelInput } from "@rondevu/prisma/zod-utils";
import type { CalendarEvent } from "@rondevu/types/Calendar";
import type { z } from "zod";
import { BookingRepository } from "../repositories/BookingRepository";
import { PrismaBookingAttendeeRepository } from "../repositories/PrismaBookingAttendeeRepository";
import { isCancellationReasonRequired } from "./cancellationReason";
import type {
  CancelBookingMeta,
  CancelRegularBookingData,
  HandleCancelBookingResponse,
} from "./dto/BookingCancel";
import { getAllCredentialsIncludeServiceAccountKey } from "./getAllCredentialsForUsersOnEvent/getAllCredentials";
import { getBookingToDelete } from "./getBookingToDelete";
import cancelAttendeeSeat from "./handleSeats/cancel/cancelAttendeeSeat";
import type { IBookingCancelService } from "./interfaces/IBookingCancelService";

const log = logger.getSubLogger({ prefix: ["handleCancelBooking"] });

type PlatformParams = {
  platformClientId?: string;
  platformRescheduleUrl?: string;
  platformCancelUrl?: string;
  platformBookingUrl?: string;
  arePlatformEmailsEnabled?: boolean;
};

export type BookingToDelete = Awaited<ReturnType<typeof getBookingToDelete>>;

export type CancelBookingInput = {
  userId?: number;
  userUuid?: string;
  bookingData: z.infer<typeof bookingCancelInput>;
  actionSource?: string;
  actor?: unknown;
} & PlatformParams;

type Dependencies = {
  userRepository: UserRepository;
  bookingRepository: BookingRepository;
  bookingReferenceRepository: BookingReferenceRepository;
  attendeeRepository: PrismaBookingAttendeeRepository;
};

async function handler(input: CancelBookingInput, dependencies?: Dependencies) {
  const prismaClient = prisma;
  const { userRepository, bookingRepository, bookingReferenceRepository, attendeeRepository } =
    dependencies || {
      userRepository: new UserRepository(prismaClient),
      bookingRepository: new BookingRepository(prismaClient),
      bookingReferenceRepository: new BookingReferenceRepository({ prismaClient }),
      attendeeRepository: new PrismaBookingAttendeeRepository(prismaClient),
    };
  const body = input.bookingData;
  const {
    id,
    uid,
    allRemainingBookings,
    cancellationReason,
    seatReferenceUid,
    cancelledBy,
    cancelSubsequentBookings,
    skipCancellationReasonValidation = false,
    skipCalendarSyncTaskCancellation = false,
  } = bookingCancelInput.parse(body);
  let bookingToDelete: BookingToDelete;
  try {
    bookingToDelete = await getBookingToDelete(id, uid);
  } catch (error) {
    if (isPrismaError(error) && error.code === "P2025") {
      // Record not found
      throw new HttpError({
        statusCode: 404,
        message: "Booking not found.",
      });
    }
    throw error;
  }
  const {
    userId,
    platformBookingUrl,
    platformCancelUrl,
    platformClientId,
    platformRescheduleUrl,
    arePlatformEmailsEnabled,
  } = input;

  /**
   * Important: We prevent cancelling an already cancelled booking.
   * A booking could have been CANCELLED due to a reschedule,
   * in which case we simply update the existing calendar event and meeting.
   * We want to avoid deleting them by a subsequent cancellation attempt.
   */
  if (
    bookingToDelete.status === BookingStatus.CANCELLED ||
    bookingToDelete.status === BookingStatus.REJECTED
  ) {
    throw new HttpError({
      statusCode: 400,
      message: "This booking has already been cancelled or rejected.",
    });
  }

  if (!bookingToDelete.userId || !bookingToDelete.user) {
    throw new HttpError({ statusCode: 400, message: "User not found" });
  }

  if (bookingToDelete.eventType?.disableCancelling) {
    throw new HttpError({
      statusCode: 400,
      message: "This event type does not allow cancellations",
    });
  }

  // Authorization check: unauthenticated requests must supply valid cancelledBy matching host or attendee
  if (userId === -1 && !platformClientId) {
    const rawCancelledBy = cancelledBy?.trim() || "";
    const normalizedCancelledBy = rawCancelledBy.toLowerCase();
    const isHostEmail =
      Boolean(normalizedCancelledBy) && bookingToDelete.user?.email.toLowerCase() === normalizedCancelledBy;

    const normalizedCancelledByPhone = normalizePhoneNumber(rawCancelledBy, "twilio");
    const syntheticEmailFromPhone = normalizedCancelledByPhone
      ? contructEmailFromPhoneNumber(normalizedCancelledByPhone).toLowerCase()
      : null;
    const rawCancelledDigits = rawCancelledBy.replace(/\D/g, "");

    const isAttendee =
      Boolean(rawCancelledBy) &&
      bookingToDelete.attendees.some((a) => {
        // 1. Direct email match
        if (a.email.toLowerCase() === normalizedCancelledBy) return true;

        // 2. Synthetic email match (e.g. attendee entered their phone number)
        if (syntheticEmailFromPhone && a.email.toLowerCase() === syntheticEmailFromPhone) {
          return true;
        }

        // 3. Direct phone match if attendee record has phoneNumber
        if (a.phoneNumber && normalizedCancelledByPhone) {
          if (normalizePhoneNumber(a.phoneNumber, "twilio") === normalizedCancelledByPhone) {
            return true;
          }
        }

        // 4. Match against booking's smsReminderNumber if present
        if (bookingToDelete.smsReminderNumber && normalizedCancelledByPhone) {
          if (
            normalizePhoneNumber(bookingToDelete.smsReminderNumber, "twilio") === normalizedCancelledByPhone
          ) {
            return true;
          }
        }

        // 5. Fallback for synthetic email digit matching (e.g. 905521191987@sms.rondevu.org)
        if (isSmsCalEmail(a.email) && rawCancelledDigits.length >= 7) {
          const attendeeDigits = a.email.split("@")[0].replace(/\D/g, "");
          if (
            attendeeDigits === rawCancelledDigits ||
            attendeeDigits.endsWith(rawCancelledDigits) ||
            rawCancelledDigits.endsWith(attendeeDigits)
          ) {
            return true;
          }
        }

        return false;
      });

    if (!isHostEmail && !isAttendee) {
      throw new HttpError({
        statusCode: 401,
        message: "cancel_booking_unauthorized",
      });
    }
  }

  const isCancellationUserHost =
    bookingToDelete.userId === userId || bookingToDelete.user.email === cancelledBy;

  const isReasonRequired = isCancellationReasonRequired(
    bookingToDelete.eventType?.requiresCancellationReason,
    isCancellationUserHost
  );

  if (
    !platformClientId &&
    !cancellationReason?.trim() &&
    isReasonRequired &&
    !skipCancellationReasonValidation
  ) {
    throw new HttpError({
      statusCode: 400,
      message: "cancellation_reason_required",
    });
  }

  if (bookingToDelete.endTime && new Date() > new Date(bookingToDelete.endTime)) {
    throw new HttpError({
      statusCode: 400,
      message: "cannot_cancel_ended_booking",
    });
  }

  // If the booking is a seated event and there is no seatReferenceUid we should validate that logged in user is host
  if (bookingToDelete.eventType?.seatsPerTimeSlot && !seatReferenceUid) {
    const userIsHost = bookingToDelete.eventType.hosts.find((host) => {
      if (host.user.id === userId) return true;
    });

    const userIsOwnerOfEventType = bookingToDelete.eventType.owner?.id === userId;

    if (!userIsHost && !userIsOwnerOfEventType) {
      throw new HttpError({
        statusCode: 401,
        message: "User not a host of this event",
      });
    }
  }

  // get webhooks
  const eventTrigger: WebhookTriggerEvents = "BOOKING_CANCELLED";

  const subscriberOptions: GetSubscriberOptions = {
    userId: bookingToDelete.userId,
    eventTypeId: bookingToDelete.eventTypeId as number,
    triggerEvent: eventTrigger,
    teamId: null,
    orgId: undefined,
    oAuthClientId: platformClientId,
  };

  const eventTypeInfo: EventTypeInfo = {
    eventTitle: bookingToDelete?.eventType?.title || null,
    eventDescription: bookingToDelete?.eventType?.description || null,
    requiresConfirmation: bookingToDelete?.eventType?.requiresConfirmation || null,
    price: bookingToDelete?.eventType?.price || null,
    currency: bookingToDelete?.eventType?.currency || null,
    length: bookingToDelete?.eventType?.length || null,
  };

  const webhooks = await getWebhooks(subscriberOptions);

  const organizer = await userRepository.findByIdOrThrow({
    id: bookingToDelete.userId,
  });

  const attendeesListPromises = [];

  const respData = (bookingToDelete.responses as Record<string, { value?: unknown } | unknown>) || {};
  const respPhoneRaw = respData.attendeePhoneNumber || respData.phone;
  const respPhoneFallback =
    typeof respPhoneRaw === "object" && respPhoneRaw && "value" in respPhoneRaw
      ? String(respPhoneRaw.value)
      : typeof respPhoneRaw === "string"
        ? respPhoneRaw
        : undefined;

  for (const attendee of bookingToDelete.attendees) {
    const attendeePhone =
      attendee.phoneNumber || bookingToDelete.smsReminderNumber || respPhoneFallback || undefined;

    attendeesListPromises.push({
      name: attendee.name,
      email: attendee.email,
      timeZone: attendee.timeZone,
      phoneNumber: attendeePhone,
      language: {
        translate: await getTranslation(attendee.locale ?? "en", "common"),
        locale: attendee.locale ?? "en",
      },
    });
  }

  const attendeesList = await Promise.all(attendeesListPromises);
  const tOrganizer = await getTranslation(organizer.locale ?? "en", "common");

  const bookerUrl = process.env.NEXT_PUBLIC_WEBAPP_URL || "https://rondevu.org";

  const evt: CalendarEvent = {
    bookerUrl,
    title: bookingToDelete?.title,
    length: bookingToDelete?.eventType?.length,
    type: bookingToDelete?.eventType?.slug as string,
    additionalNotes: bookingToDelete?.description,
    description: bookingToDelete.eventType?.description,
    customInputs: isPrismaObjOrUndefined(bookingToDelete.customInputs),
    eventTypeId: bookingToDelete.eventTypeId as number,
    ...getCalEventResponses({
      bookingFields: bookingToDelete.eventType?.bookingFields ?? null,
      booking: bookingToDelete,
    }),
    startTime: bookingToDelete?.startTime ? dayjs(bookingToDelete.startTime).format() : "",
    endTime: bookingToDelete?.endTime ? dayjs(bookingToDelete.endTime).format() : "",
    organizer: {
      id: organizer.id,
      username: organizer.username || undefined,
      email: bookingToDelete?.userPrimaryEmail ?? organizer.email,
      name: organizer.name ?? "Nameless",
      timeZone: organizer.timeZone,
      timeFormat: getTimeFormatStringFromUserTimeFormat(organizer.timeFormat),
      language: { translate: tOrganizer, locale: organizer.locale ?? "en" },
    },
    attendees: attendeesList,
    uid: bookingToDelete?.uid,
    bookingId: bookingToDelete?.id,
    /* Include recurringEvent information only when cancelling all bookings */
    recurringEvent: allRemainingBookings
      ? parseRecurringEvent(bookingToDelete.eventType?.recurringEvent)
      : undefined,
    location: bookingToDelete?.location,
    destinationCalendar: bookingToDelete?.destinationCalendar
      ? [bookingToDelete?.destinationCalendar]
      : bookingToDelete?.user.destinationCalendar
        ? [bookingToDelete?.user.destinationCalendar]
        : [],
    cancellationReason: cancellationReason,
    seatsPerTimeSlot: bookingToDelete.eventType?.seatsPerTimeSlot,
    seatsShowAttendees: bookingToDelete.eventType?.seatsShowAttendees,
    iCalUID: bookingToDelete.iCalUID,
    iCalSequence: bookingToDelete.iCalSequence + 1,
    platformClientId,
    platformRescheduleUrl,
    platformCancelUrl,
    hideOrganizerEmail: bookingToDelete.eventType?.hideOrganizerEmail,
    platformBookingUrl,
    customReplyToEmail: bookingToDelete.eventType?.customReplyToEmail,
    schedulingType: bookingToDelete.eventType?.schedulingType,
    hideBranding: bookingToDelete.eventTypeId
      ? await getEventTypeService().shouldHideBrandingForEventType(bookingToDelete.eventTypeId, {
          team: bookingToDelete.eventType?.team
            ? {
                hideBranding: bookingToDelete.eventType.team.hideBranding,
                parent: bookingToDelete.eventType.team.parent,
              }
            : null,
          owner: bookingToDelete.user
            ? {
                id: bookingToDelete.user.id,
                hideBranding: bookingToDelete.user.hideBranding,
                profiles: bookingToDelete.user.profiles ?? [],
              }
            : null,
        } satisfies EventTypeBrandingData)
      : false,
    smsReminderNumber: bookingToDelete.smsReminderNumber || undefined,
  } as CalendarEvent;

  const dataForWebhooks = { evt, webhooks, eventTypeInfo };

  // If it's just an attendee of a booking then just remove them from that booking
  const result = await cancelAttendeeSeat(
    {
      seatReferenceUid: seatReferenceUid,
      bookingToDelete,
    },
    dataForWebhooks,
    bookingToDelete?.eventType?.metadata as EventTypeMetadata
  );
  if (result)
    return {
      success: true,
      onlyRemovedAttendee: true,
      bookingId: bookingToDelete.id,
      bookingUid: bookingToDelete.uid,
      message: "Attendee successfully removed.",
      isPlatformManagedUserBooking: bookingToDelete.user.isPlatformManaged,
    } satisfies HandleCancelBookingResponse;

  const promises = webhooks.map((webhook) =>
    sendPayload(webhook.secret, eventTrigger, new Date().toISOString(), webhook, {
      ...evt,
      ...eventTypeInfo,
      status: "CANCELLED",
      smsReminderNumber: bookingToDelete.smsReminderNumber || undefined,
      cancelledBy: cancelledBy,
      requestReschedule: false,
    }).catch((e) => {
      logger.error(
        `Error executing webhook for event: ${eventTrigger}, URL: ${webhook.subscriberUrl}, bookingId: ${evt.bookingId}, bookingUid: ${evt.uid}`,
        safeStringify(e)
      );
    })
  );
  await Promise.all(promises);

  let updatedBookings: {
    id: number;
    uid: string;
    references: {
      type: string;
      credentialId: number | null;
      uid: string;
      externalCalendarId: string | null;
    }[];
    startTime: Date;
    endTime: Date;
  }[] = [];

  // by cancelling first, and blocking whilst doing so; we can ensure a cancel
  // action always succeeds even if subsequent integrations fail cancellation.
  if (
    bookingToDelete.eventType?.recurringEvent &&
    bookingToDelete.recurringEventId &&
    (allRemainingBookings || cancelSubsequentBookings)
  ) {
    const recurringEventId = bookingToDelete.recurringEventId;
    const gte = cancelSubsequentBookings ? bookingToDelete.startTime : new Date();
    // Proceed to mark as cancelled all remaining recurring events instances (greater than or equal to right now)
    await bookingRepository.updateMany({
      where: {
        recurringEventId,
        startTime: {
          gte,
        },
      },
      data: {
        status: BookingStatus.CANCELLED,
        cancellationReason: cancellationReason,
        cancelledBy: cancelledBy,
      },
    });
    const allUpdatedBookings = await bookingRepository.findManyIncludeReferences({
      where: {
        recurringEventId: bookingToDelete.recurringEventId,
        startTime: {
          gte: new Date(),
        },
      },
    });
    updatedBookings = updatedBookings.concat(allUpdatedBookings);
  } else {
    if (bookingToDelete?.eventType?.seatsPerTimeSlot) {
      await attendeeRepository.deleteManyByBookingId(bookingToDelete.id);
    }

    const updatedBooking = await bookingRepository.updateIncludeReferences({
      where: {
        uid: bookingToDelete.uid,
      },
      data: {
        status: BookingStatus.CANCELLED,
        cancellationReason: cancellationReason,
        cancelledBy: cancelledBy,
        // Assume that canceling the booking is the last action
        iCalSequence: evt.iCalSequence || 100,
      },
    });

    updatedBookings.push(updatedBooking);

    if (bookingToDelete.payment.some((payment) => payment.paymentOption === "ON_BOOKING")) {
      try {
        await processPaymentRefund({
          booking: bookingToDelete,
        });
      } catch (error) {
        log.error(`Error processing payment refund for booking ${bookingToDelete.uid}:`, error);
      }
    } else if (bookingToDelete.payment.some((payment) => payment.paymentOption === "HOLD")) {
      try {
        await processNoShowFeeOnCancellation({
          booking: bookingToDelete,
          payments: bookingToDelete.payment,
          cancelledByUserId: userId,
        });
      } catch (error) {
        log.error(`Error processing no-show fee for booking ${bookingToDelete.uid}:`, error);
      }
    }
  }

  /** TODO: Remove this without breaking functionality */
  if (bookingToDelete.location === DailyLocationType) {
    bookingToDelete.user.credentials.push({
      ...FAKE_DAILY_CREDENTIAL,
      teamId: null,
    });
  }

  const isBookingInRecurringSeries = !!(
    bookingToDelete.eventType?.recurringEvent &&
    bookingToDelete.recurringEventId &&
    allRemainingBookings
  );

  // Skip calendar event deletion when cancellation comes from a calendar subscription webhook
  // to avoid infinite loops (Google/Office365 → rOndevu → Google/Office365 → ...)
  if (!skipCalendarSyncTaskCancellation) {
    try {
      const bookingToDeleteEventTypeMetadataParsed = eventTypeMetaDataSchemaWithTypedApps.safeParse(
        bookingToDelete.eventType?.metadata || null
      );

      if (!bookingToDeleteEventTypeMetadataParsed.success) {
        log.error(
          `Error parsing metadata`,
          safeStringify({ error: bookingToDeleteEventTypeMetadataParsed?.error })
        );
        throw new Error("Error parsing metadata");
      }

      const bookingToDeleteEventTypeMetadata = bookingToDeleteEventTypeMetadataParsed.data;

      const credentials = await getAllCredentialsIncludeServiceAccountKey(bookingToDelete.user, {
        ...bookingToDelete.eventType,
        metadata: bookingToDeleteEventTypeMetadata,
      });

      const eventManager = new EventManager(
        { ...bookingToDelete.user, credentials },
        bookingToDeleteEventTypeMetadata?.apps
      );

      await eventManager.cancelEvent(evt, bookingToDelete.references, isBookingInRecurringSeries);
    } catch (error) {
      log.error(`Error deleting integrations`, safeStringify({ error }));
    }
  }

  // Always mark booking references as deleted for data consistency
  // (even when skipCalendarSyncTaskCancellation is true, since the external event is already deleted)
  try {
    await bookingReferenceRepository.updateManyByBookingId(bookingToDelete.id, { deleted: true });
  } catch (error) {
    log.error(`Error marking booking references as deleted`, safeStringify({ error }));
  }

  try {
    const webhookTriggerPromises = [];
    for (const booking of updatedBookings) {
      webhookTriggerPromises.push(deleteWebhookScheduledTriggers({ booking }));
      webhookTriggerPromises.push(cancelNoShowTasksForBooking({ bookingUid: booking.uid }));
      webhookTriggerPromises.push(tasker.cancelWithReference(booking.uid, "sendSms").catch(() => null));
    }

    await Promise.allSettled(webhookTriggerPromises).then((results) => {
      const rejectedReasons = results
        .filter((result): result is PromiseRejectedResult => result.status === "rejected")
        .map((result) => result.reason);

      if (rejectedReasons.length > 0) {
        log.error("An error occurred when deleting webhook triggers", rejectedReasons);
      }
    });
  } catch (error) {
    log.error("Error deleting scheduled webhooks", safeStringify({ error }));
  }

  try {
    // TODO: if emails fail try to requeue them
    if (!platformClientId || (platformClientId && arePlatformEmailsEnabled))
      await sendCancelledEmailsAndSMS(
        evt,
        { eventName: bookingToDelete?.eventType?.eventName },
        bookingToDelete?.eventType?.metadata as EventTypeMetadata
      );
  } catch (error) {
    log.error("Error deleting event", error);
  }
  await notifyBookingWhatsAppSafe(bookingToDelete.uid, "BOOKING_CANCELLED");
  tasker.cancelWithReference(bookingToDelete.uid, "sendSms").catch(() => null);
  tasker.cancelWithReference(bookingToDelete.uid, "sendPostBookingReview").catch(() => null);
  await notifyWaitlistBookingFreedSafe({
    source: "CANCELLATION",
    sourceBookingId: bookingToDelete.id,
    eventTypeId: bookingToDelete.eventTypeId,
    staffUserId: bookingToDelete.userId,
    startTime: bookingToDelete.startTime,
    endTime: bookingToDelete.endTime,
    timeZone: bookingToDelete.user?.timeZone,
  });
  return {
    success: true,
    message: "Booking successfully cancelled.",
    onlyRemovedAttendee: false,
    bookingId: bookingToDelete.id,
    bookingUid: bookingToDelete.uid,
    isPlatformManagedUserBooking: bookingToDelete.user.isPlatformManaged,
  } satisfies HandleCancelBookingResponse;
}

type BookingCancelServiceDependencies = {
  userRepository: UserRepository;
  bookingRepository: BookingRepository;
  profileRepository?: unknown;
  bookingReferenceRepository: BookingReferenceRepository;
  attendeeRepository: PrismaBookingAttendeeRepository;
};

/**
 * Takes care of cancelling bookings. This includes regular bookings, recurring bookings, seated bookings, etc.
 * Handles both individual booking cancellations and bulk cancellations for recurring events.
 */
export class BookingCancelService implements IBookingCancelService {
  constructor(private readonly deps: BookingCancelServiceDependencies) {}

  async cancelBooking(input: { bookingData: CancelRegularBookingData; bookingMeta?: CancelBookingMeta }) {
    const cancelBookingInput: CancelBookingInput = {
      bookingData: input.bookingData,
      ...(input.bookingMeta || {}),
    };

    return handler(cancelBookingInput, this.deps);
  }
}

export default handler;
