// page can be a server component

import { URLSearchParams } from "node:url";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { buildEventUrlFromBooking } from "@rondevu/features/bookings/lib/buildEventUrlFromBooking";
import { determineReschedulePreventionRedirect } from "@rondevu/features/bookings/lib/reschedule/determineReschedulePreventionRedirect";
import { getDefaultEvent } from "@rondevu/features/eventtypes/lib/defaultEvents";
import { UserRepository } from "@rondevu/features/users/repositories/UserRepository";
import { maybeGetBookingUidFromSeat } from "@rondevu/lib/server/maybeGetBookingUidFromSeat";
import prisma, { bookingMinimalSelect } from "@rondevu/prisma";
import type { GetServerSidePropsContext } from "next";
import { z } from "zod";

const querySchema = z.object({
  uid: z.string(),
  seatReferenceUid: z.string().optional(),
  rescheduledBy: z.string().optional(),
  allowRescheduleForCancelledBooking: z
    .string()
    .transform((value) => value === "true")
    .optional(),
});

export function resolveRescheduleDestinationUrls({
  eventUrl,
  teamSlug,
  dynamicGroupSlugRef,
  eventTypeSlug,
  bookingUserId,
}: {
  eventUrl: string;
  teamSlug?: string | null;
  dynamicGroupSlugRef?: string | null;
  eventTypeSlug?: string | null;
  bookingUserId?: number | null;
}) {
  // Team public booking lives at /team/[slug] (there is no /team/[slug]/[type] route).
  const isTeamBooking = Boolean(teamSlug && !dynamicGroupSlugRef);
  const destinationBaseUrl = isTeamBooking ? `/team/${teamSlug}` : eventUrl;

  if (!isTeamBooking) {
    return {
      isTeamBooking,
      destinationBaseUrl,
      preventionEventUrl: eventUrl,
    };
  }

  const teamParams = new URLSearchParams();
  if (eventTypeSlug) {
    teamParams.set("service", eventTypeSlug);
  }
  if (bookingUserId) {
    teamParams.set("staffId", String(bookingUserId));
  }
  const teamQuery = teamParams.toString();

  return {
    isTeamBooking,
    destinationBaseUrl,
    preventionEventUrl: teamQuery ? `${destinationBaseUrl}?${teamQuery}` : destinationBaseUrl,
  };
}

export async function getServerSideProps(context: GetServerSidePropsContext) {
  const session = await getServerSession({ req: context.req });

  const {
    uid: bookingUid,
    seatReferenceUid,
    rescheduledBy,
    /**
     * This is for the case of request-reschedule where the booking is cancelled
     */
    allowRescheduleForCancelledBooking,
  } = querySchema.parse(context.query);

  const coepFlag = context.query["flag.coep"];
  const {
    uid,
    seatReferenceUid: maybeSeatReferenceUid,
    bookingSeat,
  } = await maybeGetBookingUidFromSeat(prisma, seatReferenceUid ? seatReferenceUid : bookingUid);

  const booking = await prisma.booking.findUnique({
    where: {
      uid,
    },
    select: {
      ...bookingMinimalSelect,
      userId: true,
      responses: true,
      eventType: {
        select: {
          users: {
            select: {
              username: true,
            },
          },
          slug: true,
          allowReschedulingPastBookings: true,
          disableRescheduling: true,
          allowReschedulingCancelledBookings: true,
          minimumRescheduleNotice: true,
          team: {
            select: {
              id: true,
              parentId: true,
              slug: true,
            },
          },
          seatsPerTimeSlot: true,
          userId: true,
          owner: {
            select: {
              id: true,
            },
          },
          hosts: {
            select: {
              user: {
                select: {
                  id: true,
                },
              },
            },
          },
        },
      },
      dynamicEventSlugRef: true,
      dynamicGroupSlugRef: true,
      user: true,
      status: true,
    },
  });
  const dynamicEventSlugRef = booking?.dynamicEventSlugRef || "";

  if (!booking) {
    return {
      notFound: true,
    } as const;
  }
  const eventType = booking.eventType ? booking.eventType : getDefaultEvent(dynamicEventSlugRef);

  const userRepo = new UserRepository(prisma);
  const enrichedBookingUser = booking.user
    ? await userRepo.enrichUserWithItsProfile({ user: booking.user })
    : null;

  const eventUrl = await buildEventUrlFromBooking({
    eventType,
    dynamicGroupSlugRef: booking.dynamicGroupSlugRef ?? null,
    profileEnrichedBookingUser: enrichedBookingUser,
  });

  if (!booking?.eventType && !booking?.dynamicEventSlugRef) {
    // TODO: Show something in UI to let user know that this booking is not rescheduleable
    return {
      notFound: true,
    } as const;
  }

  const { isTeamBooking, destinationBaseUrl, preventionEventUrl } = resolveRescheduleDestinationUrls({
    eventUrl,
    teamSlug: eventType.team?.slug,
    dynamicGroupSlugRef: booking.dynamicGroupSlugRef,
    eventTypeSlug: eventType.slug,
    bookingUserId: booking.userId,
  });

  // Check if reschedule should be prevented based on booking status and event type settings
  const reschedulePreventionRedirectUrl = determineReschedulePreventionRedirect({
    booking: {
      uid,
      status: booking.status,
      startTime: booking.startTime,
      endTime: booking.endTime,
      responses: booking.responses,
      userId: booking.userId,
      eventType: {
        disableRescheduling: !!eventType?.disableRescheduling,
        allowReschedulingPastBookings: eventType.allowReschedulingPastBookings,
        allowBookingFromCancelledBookingReschedule: !!eventType.allowReschedulingCancelledBookings,
        minimumRescheduleNotice: eventType.minimumRescheduleNotice,
        teamId: eventType.team?.id ?? null,
      },
    },
    eventUrl: preventionEventUrl,
    forceRescheduleForCancelledBooking: allowRescheduleForCancelledBooking,
    currentUserId: session?.user?.id ?? null,
    bookingSeat,
  });

  if (reschedulePreventionRedirectUrl) {
    return {
      redirect: {
        destination: reschedulePreventionRedirectUrl,
        permanent: false,
      },
    };
  }

  // if booking event type is for a seated event and no seat reference uid is provided, throw not found
  if (booking?.eventType?.seatsPerTimeSlot && !maybeSeatReferenceUid) {
    const userId = session?.user?.id;

    if (!userId && !seatReferenceUid) {
      return {
        redirect: {
          destination: `/auth/login?callbackUrl=/reschedule/${bookingUid}`,
          permanent: false,
        },
      };
    }
    const userIsHost = booking?.eventType.hosts.find((host) => {
      if (host.user.id === userId) return true;
    });

    const userIsOwnerOfEventType = booking?.eventType.owner?.id === userId;

    if (!userIsHost && !userIsOwnerOfEventType) {
      return {
        notFound: true,
      } as {
        notFound: true;
      };
    }
  }

  const destinationUrlSearchParams = new URLSearchParams();

  destinationUrlSearchParams.set("rescheduleUid", seatReferenceUid || bookingUid);

  if (allowRescheduleForCancelledBooking) {
    destinationUrlSearchParams.set("allowRescheduleForCancelledBooking", "true");
  }

  // TODO: I think we should just forward all the query params here including coep flag
  if (coepFlag) {
    destinationUrlSearchParams.set("flag.coep", coepFlag as string);
  }

  const currentUserEmail = rescheduledBy ?? session?.user?.email;

  if (currentUserEmail) {
    destinationUrlSearchParams.set("rescheduledBy", currentUserEmail);
  }

  if (isTeamBooking) {
    if (eventType.slug) {
      destinationUrlSearchParams.set("service", eventType.slug);
    }
    if (booking.userId) {
      destinationUrlSearchParams.set("staffId", String(booking.userId));
    }
  }

  return {
    redirect: {
      destination: `${destinationBaseUrl}?${destinationUrlSearchParams.toString()}${
        eventType.seatsPerTimeSlot ? "&bookingUid=null" : ""
      }`,
      permanent: false,
    },
  };
}
