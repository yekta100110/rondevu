import prisma from "@rondevu/prisma";
import { TRPCError } from "@trpc/server";
import type { TSubmitPublicReviewInputSchema } from "./submitPublicReview.schema";

export default async function submitPublicReviewHandler({
  input,
}: {
  input: TSubmitPublicReviewInputSchema;
}) {
  let ownerUserId: number | null = null;
  let teamId: number | null = null;
  let staffUserId: number | null = input.staffUserId ?? null;
  let bookingId: number | null = null;
  let serviceTitle: string | null = input.serviceTitle ?? null;
  let reviewMode: "PUBLIC_REVIEW" | "INTERNAL_FEEDBACK" = "PUBLIC_REVIEW";
  let reviewNotify = true;

  if (input.bookingUid) {
    const booking = await prisma.booking.findUnique({
      where: { uid: input.bookingUid },
      select: {
        id: true,
        userId: true,
        title: true,
        eventType: {
          select: {
            teamId: true,
            title: true,
            team: {
              select: {
                id: true,
                reviewMode: true,
                reviewNotify: true,
              },
            },
          },
        },
        user: {
          select: {
            id: true,
            reviewMode: true,
            reviewNotify: true,
          },
        },
        businessReview: {
          select: { id: true },
        },
      },
    });
    if (!booking) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found" });
    }
    if (booking.businessReview) {
      throw new TRPCError({ code: "CONFLICT", message: "Review already submitted for this booking" });
    }
    bookingId = booking.id;
    ownerUserId = booking.userId;
    serviceTitle = serviceTitle ?? booking.eventType?.title ?? booking.title;
    if (booking.eventType?.team) {
      teamId = booking.eventType.team.id;
      reviewMode = booking.eventType.team.reviewMode;
      reviewNotify = booking.eventType.team.reviewNotify;
      if (!staffUserId && booking.userId) {
        staffUserId = booking.userId;
      }
    } else if (booking.user) {
      reviewMode = booking.user.reviewMode;
      reviewNotify = booking.user.reviewNotify;
    }
  } else if (input.teamSlug) {
    const team = await prisma.team.findFirst({
      where: { slug: input.teamSlug, isOrganization: false },
      select: {
        id: true,
        reviewMode: true,
        reviewNotify: true,
        members: {
          where: { accepted: true },
          select: { userId: true, role: true },
          orderBy: { id: "asc" },
        },
      },
    });
    if (!team) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Team not found" });
    }
    teamId = team.id;
    reviewMode = team.reviewMode;
    reviewNotify = team.reviewNotify;
    const ownerMember = team.members.find((m) => m.role === "OWNER") ?? team.members[0];
    ownerUserId = ownerMember?.userId ?? null;
  } else if (input.username) {
    const user = await prisma.user.findFirst({
      where: { username: input.username },
      select: {
        id: true,
        reviewMode: true,
        reviewNotify: true,
      },
    });
    if (!user) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Business not found" });
    }
    ownerUserId = user.id;
    reviewMode = user.reviewMode;
    reviewNotify = user.reviewNotify;
  }

  if (!ownerUserId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Unable to resolve business owner" });
  }

  const isPublic = reviewMode === "PUBLIC_REVIEW";
  const created = await prisma.businessReview.create({
    data: {
      ownerUserId,
      teamId,
      staffUserId,
      bookingId,
      rating: input.rating,
      comment: input.comment?.trim() ? input.comment.trim() : null,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail?.trim() ? input.customerEmail.trim() : null,
      customerPhone: input.customerPhone?.trim() ? input.customerPhone.trim() : null,
      serviceTitle,
      mode: reviewMode,
      isPublic,
      isRead: false,
      notifiedAt: reviewNotify ? new Date() : null,
    },
    select: {
      id: true,
      mode: true,
      isPublic: true,
      createdAt: true,
    },
  });

  return {
    id: created.id,
    mode: created.mode,
    isPublic: created.isPublic,
    createdAt: created.createdAt.toISOString(),
  };
}
