import dayjs from "@rondevu/dayjs";
import { BookingRepository } from "@rondevu/features/bookings/repositories/BookingRepository";
import { getErrorFromUnknown } from "@rondevu/lib/errors";
import { HttpError } from "@rondevu/lib/http-error";
import { ascendingLimitKeys, intervalLimitKeyToUnit } from "@rondevu/lib/intervalLimits/intervalLimit";
import type { IntervalLimit, IntervalLimitKey } from "@rondevu/lib/intervalLimits/intervalLimitSchema";
import { parseDurationLimit } from "@rondevu/lib/intervalLimits/isDurationLimits";
import prisma from "@rondevu/prisma";

export async function checkDurationLimits(
  durationLimits: IntervalLimit,
  eventStartDate: Date,
  eventId: number,
  rescheduleUid?: string,
  timeZone?: string
) {
  const parsedDurationLimits = parseDurationLimit(durationLimits);
  if (!parsedDurationLimits) return false;

  // not iterating entries to preserve types
  const limitCalculations = ascendingLimitKeys.map((key) =>
    checkDurationLimit({
      key,
      limitingNumber: parsedDurationLimits[key],
      eventStartDate,
      eventId,
      rescheduleUid,
      timeZone,
    })
  );

  try {
    return !!(await Promise.all(limitCalculations));
  } catch (error) {
    throw new HttpError({ message: getErrorFromUnknown(error).message, statusCode: 401 });
  }
}

export async function checkDurationLimit({
  eventStartDate,
  eventId,
  key,
  limitingNumber,
  rescheduleUid,
  timeZone,
}: {
  eventStartDate: Date;
  eventId: number;
  key: IntervalLimitKey;
  limitingNumber: number | undefined;
  rescheduleUid?: string;
  timeZone?: string;
}) {
  {
    if (!limitingNumber) return;

    const unit = intervalLimitKeyToUnit(key);

    const baseDate = timeZone ? dayjs(eventStartDate).tz(timeZone) : dayjs.utc(eventStartDate);
    const startDate = baseDate.startOf(unit).toDate();
    const endDate = baseDate.endOf(unit).toDate();

    const bookingRepo = new BookingRepository(prisma);
    const totalBookingDuration = await bookingRepo.getTotalBookingDuration({
      eventId,
      startDate,
      endDate,
      rescheduleUid,
    });

    if (totalBookingDuration < limitingNumber) return;

    throw new HttpError({
      message: `duration_limit_reached`,
      statusCode: 403,
    });
  }
}
