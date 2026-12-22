import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import getIP from "@rondevu/lib/getIP";
import { HttpError } from "@rondevu/lib/http-error";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { piiHasher } from "@rondevu/lib/server/PiiHasher";
import prisma from "@rondevu/prisma";
import { BookingStatus } from "@rondevu/prisma/enums";
import { TRPCError } from "@trpc/server";
import type { NextApiRequest } from "next";
import type { TRPCContext } from "../../createContext";
import type { TSubmitPublicReviewInputSchema } from "./submitPublicReview.schema";

export default async function submitPublicReviewHandler({
  input,
  ctx,
}: {
  input: TSubmitPublicReviewInputSchema;
  ctx?: { req?: TRPCContext["req"] };
}) {
  const ipIdentifier = ctx?.req
    ? piiHasher.hash(getIP(ctx.req as NextApiRequest))
    : input.bookingUid || input.customerPhone || "anonymous";
  try {
    await checkRateLimitAndThrowError({
      rateLimitingType: "core",
      identifier: `submitPublicReview:${ipIdentifier}`,
    });
  } catch (err) {
    if (err instanceof HttpError && err.statusCode === 429) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "rate_limited" });
    }
    throw err;
  }

  const bookingSelect = {
    id: true,
    userId: true,
    title: true,
    status: true,
    endTime: true,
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
  } as const;

  let booking = input.bookingUid
    ? await prisma.booking.findUnique({
        where: { uid: input.bookingUid },
        select: bookingSelect,
      })
    : null;

  if (!booking && input.customerPhone && (input.teamSlug || input.username)) {
    const normalizedPhone = normalizePhoneNumber(input.customerPhone) ?? input.customerPhone.trim();
    const digitsTail = normalizedPhone.replace(/\D/g, "").slice(-10);
    if (digitsTail.length >= 10) {
      booking = await prisma.booking.findFirst({
        where: {
          status: BookingStatus.ACCEPTED,
          endTime: { lte: new Date() },
          businessReview: null,
          ...(input.teamSlug
            ? { eventType: { team: { slug: input.teamSlug } } }
            : { user: { username: input.username } }),
          attendees: {
            some: {
              phoneNumber: { endsWith: digitsTail },
            },
          },
        },
        orderBy: { endTime: "desc" },
        select: bookingSelect,
      });
    }
  }

  if (!booking) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found" });
  }
  if (booking.status !== BookingStatus.ACCEPTED) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Booking is not eligible for review" });
  }
  if (booking.endTime && booking.endTime > new Date()) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Booking has not completed yet" });
  }
  if (booking.businessReview) {
    throw new TRPCError({ code: "CONFLICT", message: "Review already submitted for this booking" });
  }

  const bookingId = booking.id;
  const ownerUserId = booking.userId;
  const serviceTitle = input.serviceTitle ?? booking.eventType?.title ?? booking.title;
  let teamId: number | null = null;
  let staffUserId: number | null = input.staffUserId ?? null;
  let reviewMode: "PUBLIC_REVIEW" | "INTERNAL_FEEDBACK" = "PUBLIC_REVIEW";
  let reviewNotify = true;

  if (booking.eventType?.team) {
    teamId = booking.eventType.team.id;
    reviewMode = booking.eventType.team.reviewMode;
    reviewNotify = booking.eventType.team.reviewNotify;
    if (staffUserId) {
      const membership = await prisma.membership.findFirst({
        where: {
          teamId,
          userId: staffUserId,
          accepted: true,
        },
        select: { id: true },
      });
      if (!membership) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid staff member for this business" });
      }
    } else if (booking.userId) {
      staffUserId = booking.userId;
    }
  } else if (booking.user) {
    reviewMode = booking.user.reviewMode;
    reviewNotify = booking.user.reviewNotify;
    if (staffUserId && staffUserId !== booking.user.id) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid staff member for this business" });
    }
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
