import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import getIP from "@rondevu/lib/getIP";
import { HttpError } from "@rondevu/lib/http-error";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { verifyReviewToken } from "@rondevu/lib/reviews/reviewToken";
import { piiHasher } from "@rondevu/lib/server/PiiHasher";
import prisma from "@rondevu/prisma";
import { Prisma } from "@rondevu/prisma/client";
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
  const verified = verifyReviewToken(input.reviewToken);
  if (!verified.valid) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message:
        verified.reason === "expired"
          ? "Değerlendirme bağlantısının süresi dolmuş."
          : "Geçersiz değerlendirme bağlantısı.",
    });
  }

  const ipIdentifier = ctx?.req ? piiHasher.hash(getIP(ctx.req as NextApiRequest)) : verified.bookingUid;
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

  const booking = await prisma.booking.findUnique({
    where: { uid: verified.bookingUid },
    select: {
      id: true,
      userId: true,
      title: true,
      status: true,
      endTime: true,
      smsReminderNumber: true,
      attendees: {
        select: {
          name: true,
          email: true,
          phoneNumber: true,
        },
        orderBy: { id: "asc" },
        take: 1,
      },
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
    throw new TRPCError({ code: "NOT_FOUND", message: "Randevu bulunamadı." });
  }
  if (booking.status !== BookingStatus.ACCEPTED) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Bu randevu değerlendirme için uygun değil." });
  }
  if (booking.endTime && booking.endTime > new Date()) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Randevunuz tamamlandıktan sonra değerlendirme bırakabilirsiniz.",
    });
  }
  if (booking.businessReview) {
    throw new TRPCError({ code: "CONFLICT", message: "Bu randevu için zaten değerlendirme yapılmış." });
  }

  const bookingId = booking.id;
  const ownerUserId = booking.userId;
  const serviceTitle = booking.eventType?.title ?? booking.title;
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

  const primaryAttendee = booking.attendees?.[0];
  const resolvedName = input.customerName?.trim() || primaryAttendee?.name?.trim() || "Müşteri";
  const resolvedEmail =
    primaryAttendee?.email && !isSmsCalEmail(primaryAttendee.email) ? primaryAttendee.email.trim() : null;
  const resolvedPhone =
    primaryAttendee?.phoneNumber?.trim() || booking.smsReminderNumber?.trim() || null;

  const isPublic = reviewMode === "PUBLIC_REVIEW";

  try {
    const created = await prisma.businessReview.create({
      data: {
        ownerUserId,
        teamId,
        staffUserId,
        bookingId,
        rating: input.rating,
        comment: input.comment?.trim() ? input.comment.trim() : null,
        customerName: resolvedName,
        customerEmail: resolvedEmail,
        customerPhone: resolvedPhone,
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
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new TRPCError({ code: "CONFLICT", message: "Bu randevu için zaten değerlendirme yapılmış." });
    }
    throw err;
  }
}
