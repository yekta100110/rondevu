import { handleMarkHostNoShow } from "@rondevu/features/handleMarkNoShow";
import { checkRateLimitAndThrowError } from "@rondevu/lib/checkRateLimitAndThrowError";
import getIP from "@rondevu/lib/getIP";
import { HttpError } from "@rondevu/lib/http-error";
import { piiHasher } from "@rondevu/lib/server/PiiHasher";
import { prisma } from "@rondevu/prisma";
import { BookingStatus } from "@rondevu/prisma/enums";
import { TRPCError } from "@trpc/server";
import type { NextApiRequest } from "next";
import type { TRPCContext } from "../../createContext";
import type { TNoShowInputSchema } from "./markHostAsNoShow.schema";

type NoShowOptions = {
  input: TNoShowInputSchema;
  ctx?: { req?: TRPCContext["req"] };
};

export const noShowHandler = async ({ input, ctx }: NoShowOptions) => {
  const { bookingUid, noShowHost } = input;
  const ipIdentifier = ctx?.req ? piiHasher.hash(getIP(ctx.req as NextApiRequest)) : bookingUid;

  try {
    await checkRateLimitAndThrowError({
      rateLimitingType: "core",
      identifier: `markHostAsNoShow:${ipIdentifier}`,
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
      startTime: true,
    },
  });

  if (!booking) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Booking not found" });
  }
  if (booking.status !== BookingStatus.ACCEPTED) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Booking is not eligible for no-show" });
  }
  if (booking.startTime > new Date()) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Booking has not started yet" });
  }

  return handleMarkHostNoShow({
    bookingUid,
    noShowHost,
  });
};

export default noShowHandler;
