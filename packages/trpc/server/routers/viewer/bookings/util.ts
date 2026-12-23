import { prisma } from "@rondevu/prisma";
import type { Prisma } from "@rondevu/prisma/client";
import { MembershipRole, SchedulingType } from "@rondevu/prisma/enums";
import { TRPCError } from "@trpc/server";
import authedProcedure from "../../../procedures/authedProcedure";
import { commonBookingSchema } from "./types";

const destinationCalendarSelect = {
  id: true,
  integration: true,
  externalId: true,
  primaryEmail: true,
  userId: true,
  eventTypeId: true,
  credentialId: true,
  delegationCredentialId: true,
  createdAt: true,
  updatedAt: true,
  customCalendarReminder: true,
} satisfies Prisma.DestinationCalendarSelect;

const bookingSelect = {
  id: true,
  uid: true,
  idempotencyKey: true,
  userId: true,
  userPrimaryEmail: true,
  eventTypeId: true,
  title: true,
  description: true,
  customInputs: true,
  responses: true,
  startTime: true,
  endTime: true,
  location: true,
  createdAt: true,
  updatedAt: true,
  status: true,
  paid: true,
  destinationCalendarId: true,
  cancellationReason: true,
  rejectionReason: true,
  reassignReason: true,
  reassignById: true,
  dynamicEventSlugRef: true,
  dynamicGroupSlugRef: true,
  rescheduled: true,
  fromReschedule: true,
  recurringEventId: true,
  smsReminderNumber: true,
  scheduledJobs: true,
  metadata: true,
  isRecorded: true,
  iCalUID: true,
  iCalSequence: true,
  rating: true,
  ratingFeedback: true,
  noShowHost: true,
  oneTimePassword: true,
  cancelledBy: true,
  rescheduledBy: true,
  creationSource: true,
  attendees: {
    select: {
      id: true,
      email: true,
      name: true,
      timeZone: true,
      locale: true,
      phoneNumber: true,
      bookingId: true,
      noShow: true,
    },
  },
  eventType: {
    select: {
      id: true,
      title: true,
      slug: true,
      metadata: true,
      recurringEvent: true,
      seatsPerTimeSlot: true,
      seatsShowAttendees: true,
      hideOrganizerEmail: true,
      customReplyToEmail: true,
      team: {
        select: {
          id: true,
          name: true,
          parentId: true,
        },
      },
    },
  },
  destinationCalendar: {
    select: destinationCalendarSelect,
  },
  references: {
    select: {
      id: true,
      type: true,
      uid: true,
      meetingId: true,
      meetingPassword: true,
      meetingUrl: true,
      bookingId: true,
      externalCalendarId: true,
      deleted: true,
      credentialId: true,
      delegationCredentialId: true,
      thirdPartyRecurringEventId: true,
    },
  },
  user: {
    select: {
      id: true,
      email: true,
      name: true,
      timeZone: true,
      locale: true,
      destinationCalendar: {
        select: destinationCalendarSelect,
      },
      profiles: {
        select: {
          organizationId: true,
        },
      },
    },
  },
} satisfies Prisma.BookingSelect;

export const bookingsProcedure = authedProcedure
  .input(commonBookingSchema)
  .use(async ({ ctx, input, next }) => {
    const { bookingId } = input;
    const loggedInUser = ctx.user;

    const bookingByBeingAdmin = await prisma.booking.findFirst({
      where: {
        id: bookingId,
        eventType: {
          team: {
            members: {
              some: {
                userId: loggedInUser.id,
                accepted: true,
                role: {
                  in: [MembershipRole.ADMIN, MembershipRole.OWNER],
                },
              },
            },
          },
        },
      },
      select: bookingSelect,
    });

    if (bookingByBeingAdmin) {
      return next({ ctx: { booking: bookingByBeingAdmin } });
    }

    const bookingByBeingOrganizerOrCollectiveEventMember = await prisma.booking.findFirst({
      where: {
        id: bookingId,
        AND: [
          {
            OR: [
              { userId: ctx.user.id },
              {
                eventType: {
                  schedulingType: SchedulingType.COLLECTIVE,
                  users: {
                    some: {
                      id: ctx.user.id,
                    },
                  },
                },
              },
            ],
          },
        ],
      },
      select: bookingSelect,
    });

    if (!bookingByBeingOrganizerOrCollectiveEventMember) throw new TRPCError({ code: "UNAUTHORIZED" });

    return next({ ctx: { booking: bookingByBeingOrganizerOrCollectiveEventMember } });
  });

export type BookingsProcedureContext = {
  booking: Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;
};
