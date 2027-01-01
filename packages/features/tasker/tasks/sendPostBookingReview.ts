import { sendAttendeePostBookingReviewEmail } from "@rondevu/emails/email-manager";
import { notifyBookingWhatsAppSafe } from "@rondevu/features/whatsapp/services/WhatsAppBookingNotificationService";
import { getTranslation } from "@rondevu/i18n/server";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import logger from "@rondevu/lib/logger";
import { buildBookingReviewUrl } from "@rondevu/lib/reviews/reviewToken";
import { prisma } from "@rondevu/prisma";
import { BookingStatus } from "@rondevu/prisma/enums";

const log = logger.getSubLogger({ prefix: ["[Tasker:sendPostBookingReview]"] });

interface PostBookingReviewTaskPayload {
  bookingUid?: string;
  bookingId?: number;
}

export const sendPostBookingReview = async (payload: string, taskId?: string): Promise<void> => {
  log.info(`Processing sendPostBookingReview task ${taskId || ""}`);

  let parsed: PostBookingReviewTaskPayload;
  try {
    parsed = typeof payload === "string" ? JSON.parse(payload) : payload;
  } catch {
    log.error("Failed to parse sendPostBookingReview task payload");
    throw new Error("Invalid sendPostBookingReview payload");
  }

  if (!parsed.bookingUid) {
    return;
  }

  const booking = await prisma.booking.findUnique({
    where: { uid: parsed.bookingUid },
    select: {
      id: true,
      uid: true,
      title: true,
      status: true,
      endTime: true,
      businessReview: {
        select: { id: true },
      },
      eventType: {
        select: {
          title: true,
          team: {
            select: {
              name: true,
            },
          },
        },
      },
      user: {
        select: {
          name: true,
          username: true,
        },
      },
      attendees: {
        select: {
          name: true,
          email: true,
          locale: true,
        },
        orderBy: { id: "asc" },
      },
    },
  });

  if (!booking) {
    log.warn(`Booking ${parsed.bookingUid} not found, skipping post-booking review notification.`);
    return;
  }

  if (booking.status !== BookingStatus.ACCEPTED) {
    log.info(`Booking ${booking.uid} status is ${booking.status}, skipping post-booking review.`);
    return;
  }

  if (booking.businessReview) {
    log.info(`Booking ${booking.uid} already has a review, skipping post-booking review.`);
    return;
  }

  if (booking.endTime > new Date()) {
    log.info(`Booking ${booking.uid} has not ended yet, skipping post-booking review.`);
    return;
  }

  const businessName =
    booking.eventType?.team?.name || booking.user?.name || booking.user?.username || "rOndevu";
  const serviceTitle = booking.eventType?.title || booking.title;
  const reviewUrl = buildBookingReviewUrl(booking.uid, { bookingEndTime: booking.endTime });

  const emailPromises = booking.attendees
    .filter((attendee) => attendee.email && !isSmsCalEmail(attendee.email))
    .map(async (attendee) => {
      const t = await getTranslation(attendee.locale || "tr", "common");
      await sendAttendeePostBookingReviewEmail({
        attendeeName: attendee.name,
        attendeeEmail: attendee.email,
        businessName,
        serviceTitle,
        reviewUrl,
        t,
      });
    });

  await Promise.allSettled(emailPromises);
  await notifyBookingWhatsAppSafe(booking.uid, "BOOKING_COMPLETED");
};
