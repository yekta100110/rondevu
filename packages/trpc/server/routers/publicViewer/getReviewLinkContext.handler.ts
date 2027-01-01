import { verifyReviewToken } from "@rondevu/lib/reviews/reviewToken";
import prisma from "@rondevu/prisma";
import { BookingStatus } from "@rondevu/prisma/enums";
import type { TGetReviewLinkContextInputSchema } from "./getReviewLinkContext.schema";

export default async function getReviewLinkContextHandler({
  input,
}: {
  input: TGetReviewLinkContextInputSchema;
}) {
  const verified = verifyReviewToken(input.reviewToken);
  if (!verified.valid) {
    return {
      status: "invalid_token" as const,
      reason: verified.reason,
    };
  }

  const booking = await prisma.booking.findUnique({
    where: { uid: verified.bookingUid },
    select: {
      uid: true,
      title: true,
      status: true,
      startTime: true,
      endTime: true,
      attendees: {
        select: {
          name: true,
        },
        orderBy: { id: "asc" },
        take: 1,
      },
      eventType: {
        select: {
          title: true,
          team: {
            select: {
              name: true,
              reviewMode: true,
            },
          },
        },
      },
      user: {
        select: {
          name: true,
          username: true,
          reviewMode: true,
        },
      },
      businessReview: {
        select: {
          id: true,
          rating: true,
          createdAt: true,
        },
      },
    },
  });

  if (!booking) {
    return {
      status: "invalid_token" as const,
      reason: "not_found" as const,
    };
  }

  const isTeam = Boolean(booking.eventType?.team);
  const businessName =
    booking.eventType?.team?.name || booking.user?.name || booking.user?.username || "İşletme";
  const staffName = isTeam ? booking.user?.name || null : null;
  const serviceTitle = booking.eventType?.title || booking.title;
  const reviewMode = booking.eventType?.team?.reviewMode ?? booking.user?.reviewMode ?? "PUBLIC_REVIEW";
  const startTime = booking.startTime.toISOString();
  const endTime = booking.endTime.toISOString();

  if (booking.businessReview) {
    return {
      status: "already_submitted" as const,
      businessName,
      staffName,
      serviceTitle,
      startTime,
      endTime,
      reviewMode,
    };
  }

  if (booking.status !== BookingStatus.ACCEPTED) {
    return {
      status: "not_eligible" as const,
      businessName,
      staffName,
      serviceTitle,
      startTime,
      endTime,
      reviewMode,
    };
  }

  if (booking.endTime > new Date()) {
    return {
      status: "too_early" as const,
      businessName,
      staffName,
      serviceTitle,
      startTime,
      endTime,
      reviewMode,
    };
  }

  return {
    status: "ready" as const,
    businessName,
    staffName,
    serviceTitle,
    startTime,
    endTime,
    customerName: booking.attendees?.[0]?.name?.trim() || "",
    reviewMode,
  };
}
