import { getDashboardHomeService } from "@rondevu/features/dashboard-home/di/DashboardHomeService.container";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";

const ZHomeInputSchema = z.object({
  period: z.enum(["today", "week", "month"]).default("today"),
});

const ZMarkNoShowSchema = z.object({
  bookingId: z.number().int().positive(),
  noShow: z.boolean(),
});

const ZMarkCreditSchema = z.object({
  bookingId: z.number().int().positive(),
  amount: z.number().positive().optional(),
  note: z.string().max(200).optional(),
});

const ZRemoveCreditSchema = z.object({
  bookingId: z.number().int().positive(),
});

const ZAddLedgerEntrySchema = z.object({
  kind: z.enum(["income", "expense", "credit", "debt"]),
  amount: z.number().positive(),
  title: z.string().trim().min(1).max(120),
  note: z.string().max(240).optional(),
  dateKey: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

const ZSettleLedgerEntrySchema = z.object({
  entryId: z.string().min(1),
  settled: z.boolean(),
});

const ZDeleteLedgerEntrySchema = z.object({
  entryId: z.string().min(1),
});

function toTrpcError(err: unknown): never {
  if (err instanceof ErrorWithCode) {
    const code =
      err.code === ErrorCode.BookingNotFound
        ? "NOT_FOUND"
        : err.code === ErrorCode.Unauthorized
          ? "UNAUTHORIZED"
          : "BAD_REQUEST";
    throw new TRPCError({ code, message: err.message });
  }
  throw err;
}

export const dashboardHomeRouter = router({
  get: authedProcedure.input(ZHomeInputSchema).query(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    return getDashboardHomeService().getHome({ id, timeZone, username, defaultScheduleId }, input.period);
  }),

  markBookingNoShow: authedProcedure.input(ZMarkNoShowSchema).mutation(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    try {
      return await getDashboardHomeService().markBookingNoShow(
        { id, timeZone, username, defaultScheduleId },
        input
      );
    } catch (err) {
      toTrpcError(err);
    }
  }),

  markBookingCredit: authedProcedure.input(ZMarkCreditSchema).mutation(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    try {
      return await getDashboardHomeService().markBookingCredit(
        { id, timeZone, username, defaultScheduleId },
        input
      );
    } catch (err) {
      toTrpcError(err);
    }
  }),

  removeBookingCredit: authedProcedure.input(ZRemoveCreditSchema).mutation(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    try {
      return await getDashboardHomeService().removeBookingCredit(
        { id, timeZone, username, defaultScheduleId },
        input
      );
    } catch (err) {
      toTrpcError(err);
    }
  }),

  addLedgerEntry: authedProcedure.input(ZAddLedgerEntrySchema).mutation(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    try {
      return await getDashboardHomeService().addLedgerEntry(
        { id, timeZone, username, defaultScheduleId },
        input
      );
    } catch (err) {
      toTrpcError(err);
    }
  }),

  settleLedgerEntry: authedProcedure.input(ZSettleLedgerEntrySchema).mutation(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    try {
      return await getDashboardHomeService().settleLedgerEntry(
        { id, timeZone, username, defaultScheduleId },
        input
      );
    } catch (err) {
      toTrpcError(err);
    }
  }),

  deleteLedgerEntry: authedProcedure.input(ZDeleteLedgerEntrySchema).mutation(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    try {
      return await getDashboardHomeService().deleteLedgerEntry(
        { id, timeZone, username, defaultScheduleId },
        input
      );
    } catch (err) {
      toTrpcError(err);
    }
  }),
});
