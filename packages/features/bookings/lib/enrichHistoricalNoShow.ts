import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import type { PrismaClient } from "@rondevu/prisma";
import { BookingStatus } from "@rondevu/prisma/enums";

/**
 * Extracts digit characters from a string.
 */
function extractDigits(val?: string | null): string {
  if (!val) return "";
  return val.replace(/\D/g, "");
}

/**
 * Normalizes email address for lookup.
 */
function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

/**
 * Collects candidate search terms (emails and phone variations) for batch querying.
 */
function collectSearchTerms(attendees: ReadonlyArray<{ email: string; phoneNumber?: string | null }>): {
  emails: Set<string>;
  phones: Set<string>;
} {
  const emails = new Set<string>();
  const phones = new Set<string>();

  for (const attendee of attendees) {
    if (attendee.email) {
      const email = normalizeEmail(attendee.email);
      emails.add(email);

      if (isSmsCalEmail(email)) {
        const smsDigits = extractDigits(email.split("@")[0]);
        if (smsDigits) {
          phones.add(smsDigits);
          if (smsDigits.length >= 10) {
            const last10 = smsDigits.slice(-10);
            phones.add(`+90${last10}`);
            phones.add(`0${last10}`);
            phones.add(last10);
            phones.add(`90${last10}`);
            emails.add(`90${last10}@sms.rondevu.org`);
          }
        }
      }
    }

    if (attendee.phoneNumber) {
      const rawPhone = attendee.phoneNumber.trim();
      phones.add(rawPhone);

      const digits = extractDigits(rawPhone);
      if (digits) {
        phones.add(digits);
        if (digits.length >= 10) {
          const last10 = digits.slice(-10);
          phones.add(`+90${last10}`);
          phones.add(`0${last10}`);
          phones.add(last10);
          phones.add(`90${last10}`);
          emails.add(`90${last10}@sms.rondevu.org`);
        }
      }
    }
  }

  return { emails, phones };
}

/**
 * Determines whether two attendee contact records match (either by email or phone digits).
 */
export function areContactsMatching(
  a: { email: string; phoneNumber?: string | null },
  b: { email: string; phoneNumber?: string | null }
): boolean {
  const aIsSms = isSmsCalEmail(a.email);
  const bIsSms = isSmsCalEmail(b.email);

  // 1. Direct standard email match (ignoring synthetic SMS emails)
  if (!aIsSms && !bIsSms) {
    if (normalizeEmail(a.email) === normalizeEmail(b.email)) {
      return true;
    }
  }

  // 2. Phone / synthetic SMS email digit cross-match
  const aDigits: string[] = [];
  if (a.phoneNumber) {
    const d = extractDigits(a.phoneNumber);
    if (d) aDigits.push(d);
  }
  if (aIsSms) {
    const d = extractDigits(a.email.split("@")[0]);
    if (d) aDigits.push(d);
  }

  const bDigits: string[] = [];
  if (b.phoneNumber) {
    const d = extractDigits(b.phoneNumber);
    if (d) bDigits.push(d);
  }
  if (bIsSms) {
    const d = extractDigits(b.email.split("@")[0]);
    if (d) bDigits.push(d);
  }

  for (const d1 of aDigits) {
    for (const d2 of bDigits) {
      if (d1 === d2) return true;
      if (d1.length >= 10 && d2.length >= 10 && d1.slice(-10) === d2.slice(-10)) {
        return true;
      }
      if (d1.length >= 7 && d2.length >= 7 && (d1.endsWith(d2) || d2.endsWith(d1))) {
        return true;
      }
    }
  }

  return false;
}

export type EnrichedAttendeeWithNoShow<TAttendee> = TAttendee & {
  historicalNoShowCount: number;
};

export type EnrichedBookingWithNoShow<
  TBooking extends { attendees: ReadonlyArray<unknown> },
  TAttendee = TBooking["attendees"][number],
> = Omit<TBooking, "attendees"> & {
  historicalNoShowCount: number;
  attendees: Array<EnrichedAttendeeWithNoShow<TAttendee>>;
};

function extractPhoneKey10(raw?: string | null): string | null {
  const digits = extractDigits(raw);
  if (!digits) return null;
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : null;
}

function contactKeysFor(attendee: { email?: string | null; phoneNumber?: string | null }): {
  standardEmail: string | null;
  phoneKeys: string[];
} {
  let standardEmail: string | null = null;
  const phoneKeys = new Set<string>();

  if (attendee.email) {
    const email = normalizeEmail(attendee.email);
    if (isSmsCalEmail(email)) {
      const k = extractPhoneKey10(email.split("@")[0]);
      if (k) phoneKeys.add(k);
    } else if (email) {
      standardEmail = email;
    }
  }

  if (attendee.phoneNumber) {
    const k = extractPhoneKey10(attendee.phoneNumber);
    if (k) phoneKeys.add(k);
  }

  return { standardEmail, phoneKeys: Array.from(phoneKeys) };
}

/**
 * Enriches a list of bookings with historical no-show counts for each attendee
 * under the current organizer (and optional team event types), executing a single
 * batch query and O(n) Map lookups to avoid N+1 and O(n^2) scans.
 */
export async function enrichBookingsWithHistoricalNoShow<
  TBooking extends {
    id: number;
    startTime: Date | string;
    attendees: ReadonlyArray<{ id: number; email: string; phoneNumber?: string | null }>;
  },
>({
  bookings,
  prisma,
  organizerUserId,
  teamEventTypeIds,
}: {
  bookings: TBooking[];
  prisma: PrismaClient;
  organizerUserId: number;
  teamEventTypeIds?: number[];
}): Promise<Array<EnrichedBookingWithNoShow<TBooking>>> {
  if (!bookings.length) {
    return [];
  }

  const allCurrentAttendees = bookings.flatMap((b) => b.attendees);
  const { emails, phones } = collectSearchTerms(allCurrentAttendees);

  const orConditions = [];
  if (emails.size > 0) {
    orConditions.push({ email: { in: Array.from(emails) } });
  }
  if (phones.size > 0) {
    orConditions.push({ phoneNumber: { in: Array.from(phones) } });
  }

  if (orConditions.length === 0) {
    return bookings.map((booking) => ({
      ...booking,
      historicalNoShowCount: 0,
      attendees: booking.attendees.map((attendee) => ({
        ...attendee,
        historicalNoShowCount: 0,
      })),
    }));
  }

  const bookingScope =
    teamEventTypeIds && teamEventTypeIds.length > 0
      ? { OR: [{ userId: organizerUserId }, { eventTypeId: { in: teamEventTypeIds } }] }
      : { userId: organizerUserId };

  // Single batch query across the entire page of bookings
  const pastNoShowAttendees = await prisma.attendee.findMany({
    where: {
      OR: orConditions,
      booking: {
        ...bookingScope,
        status: {
          notIn: [BookingStatus.CANCELLED, BookingStatus.REJECTED],
        },
      },
      AND: [
        {
          OR: [{ noShow: true }, { booking: { noShowHost: true } }],
        },
      ],
    },
    select: {
      id: true,
      email: true,
      phoneNumber: true,
      bookingId: true,
      booking: {
        select: {
          id: true,
          startTime: true,
        },
      },
    },
  });

  // Pre-index historical no-show entries by normalized email and normalized phone key in O(m)
  type PastNoShowEntry = { bookingId: number; startTimeMs: number | null };
  const byEmail = new Map<string, PastNoShowEntry[]>();
  const byPhone = new Map<string, PastNoShowEntry[]>();

  for (const past of pastNoShowAttendees) {
    if (!past.bookingId) continue;
    const entry: PastNoShowEntry = {
      bookingId: past.bookingId,
      startTimeMs: past.booking?.startTime ? new Date(past.booking.startTime).getTime() : null,
    };
    const { standardEmail, phoneKeys } = contactKeysFor(past);
    if (standardEmail) {
      const list = byEmail.get(standardEmail) ?? [];
      list.push(entry);
      byEmail.set(standardEmail, list);
    }
    for (const phoneKey of phoneKeys) {
      const list = byPhone.get(phoneKey) ?? [];
      list.push(entry);
      byPhone.set(phoneKey, list);
    }
  }

  return bookings.map((booking) => {
    const bookingStartTime = new Date(booking.startTime).getTime();

    const enrichedAttendees = booking.attendees.map((attendee) => {
      const distinctPastBookingIds = new Set<number>();
      const { standardEmail, phoneKeys } = contactKeysFor(attendee);

      const collect = (entries: PastNoShowEntry[] | undefined) => {
        if (!entries) return;
        for (const past of entries) {
          if (past.bookingId === booking.id) continue;
          if (past.startTimeMs !== null && past.startTimeMs >= bookingStartTime) continue;
          distinctPastBookingIds.add(past.bookingId);
        }
      };

      if (standardEmail) collect(byEmail.get(standardEmail));
      for (const phoneKey of phoneKeys) collect(byPhone.get(phoneKey));

      return {
        ...attendee,
        historicalNoShowCount: distinctPastBookingIds.size,
      };
    });

    const maxCount = enrichedAttendees.reduce((max, a) => Math.max(max, a.historicalNoShowCount), 0);

    return {
      ...booking,
      historicalNoShowCount: maxCount,
      attendees: enrichedAttendees,
    };
  });
}
