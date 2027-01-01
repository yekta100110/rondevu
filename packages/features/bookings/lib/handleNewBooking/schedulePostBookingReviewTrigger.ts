import dayjs from "@rondevu/dayjs";
import tasker from "@rondevu/features/tasker";
import logger from "@rondevu/lib/logger";

const log = logger.getSubLogger({ prefix: ["[schedulePostBookingReviewTrigger]"] });
const POST_BOOKING_DELAY_MINUTES = 30;

export const schedulePostBookingReviewTrigger = async (booking: {
  id: number;
  uid: string;
  endTime: Date | string;
}): Promise<void> => {
  try {
    const sendAt = dayjs(booking.endTime).add(POST_BOOKING_DELAY_MINUTES, "minute");
    if (sendAt.isAfter(dayjs())) {
      await tasker.create(
        "sendPostBookingReview",
        JSON.stringify({
          bookingId: booking.id,
          bookingUid: booking.uid,
        }),
        {
          scheduledAt: sendAt.toDate(),
          referenceUid: booking.uid,
        }
      );
      log.info(`Scheduled post-booking review notification for booking ${booking.uid} at ${sendAt.toISOString()}`);
    }
  } catch (err) {
    log.error(`Failed to schedule post-booking review notification for booking ${booking.uid}`, err);
  }
};
