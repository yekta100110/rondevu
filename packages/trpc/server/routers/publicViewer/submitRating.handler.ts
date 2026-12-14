import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import getIP from "@rondevu/lib/getIP";
import { HttpError } from "@rondevu/lib/http-error";
import { piiHasher } from "@rondevu/lib/server/PiiHasher";
import { prisma } from "@rondevu/prisma";
import { BookingStatus } from "@rondevu/prisma/enums";
import { TRPCError } from "@trpc/server";
import type { NextApiRequest } from "next";
import type { TRPCContext } from "../../createContext";
import type { TSubmitRatingInputSchema } from "./submitRating.schema";

type SubmitRatingOptions = {
  input: TSubmitRatingInputSchema;
  ctx?: { req?: TRPCContext["req"] };
};

export const submitRatingHandler = async ({ input, ctx }: SubmitRatingOptions) => {
  const { bookingUid, rating, comment } = input;
  const ipIdentifier = ctx?.req ? piiHasher.hash(getIP(ctx.req as NextApiRequest)) : bookingUid;

  try {
    await checkRateLimitAndThrowError({
      rateLimitingType: "core",
      identifier: `submitRating:${ipIdentifier}`,
    });
  } catch (err) {
    if (err instanceof HttpError && err.statusCode === 429) {
      throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "rate_limited" });
    }
    throw err;
  }

  const booking = await prisma.booking.findUnique({
    where: { uid: bookingUid },
    select: {
      id: true,
      status: true,
      endTime: true,
      rating: true,
    },
  });

  if (!booking) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found" });
  }
  if (booking.status !== BookingStatus.ACCEPTED) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Booking is not eligible for rating" });
  }
  if (booking.endTime > new Date()) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Booking has not completed yet" });
  }
  if (booking.rating !== null) {
    throw new TRPCError({ code: "CONFLICT", message: "Rating already submitted for this booking" });
  }

  await prisma.booking.update({
    where: {
      id: booking.id,
    },
    data: {
      rating,
      ratingFeedback: comment,
    },
    select: { id: true },
  });
};

export default submitRatingHandler;
