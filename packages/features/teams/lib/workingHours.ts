import { z } from "zod";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const workingHoursSchema = z
  .array(
    z
      .object({
        days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
        startTime: z.string().regex(TIME),
        endTime: z.string().regex(TIME),
      })
      .refine((range) => range.startTime < range.endTime, { message: "team_working_hours_order" })
  )
  .max(14);

export type WorkingHours = z.infer<typeof workingHoursSchema>;

/** Mon–Sat 09:00–18:00: the common opening hours of the salons and clinics rOndevu targets. */
export const DEFAULT_WORKING_HOURS: WorkingHours = [
  { days: [1, 2, 3, 4, 5, 6], startTime: "09:00", endTime: "18:00" },
];

/**
 * `Availability.startTime/endTime` are `@db.Time` columns: the wall clock is stored as a UTC time of day
 * and the schedule's timeZone gives it meaning, the same convention `getAvailabilityFromSchedule` uses.
 */
export function timeStringToDate(time: string): Date {
  const [hours, minutes] = time.split(":").map(Number);
  return new Date(Date.UTC(1970, 0, 1, hours, minutes));
}

export function dateToTimeString(date: Date): string {
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

export function toAvailabilityRows(hours: WorkingHours) {
  return hours.map((range) => ({
    days: Array.from(new Set(range.days)).sort((a, b) => a - b),
    startTime: timeStringToDate(range.startTime),
    endTime: timeStringToDate(range.endTime),
  }));
}

export function fromAvailabilityRows(
  rows: { days: number[]; startTime: Date; endTime: Date; date?: Date | null }[]
): WorkingHours {
  return rows
    .filter((row) => !row.date && row.days.length > 0)
    .map((row) => ({
      days: row.days,
      startTime: dateToTimeString(row.startTime),
      endTime: dateToTimeString(row.endTime),
    }));
}
