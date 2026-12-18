import process from "node:process";
import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import { VoiceConfirmScheduleMode } from "@rondevu/prisma/enums";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";

const ZDateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const ZHHMMSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/);

const ZScopeInputSchema = z
  .object({
    teamId: z.number().int().positive().nullable().optional(),
  })
  .optional();

const ZUpdateSettingsSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  enabled: z.boolean().optional(),
  scheduleMode: z.nativeEnum(VoiceConfirmScheduleMode).optional(),
  hoursBefore: z.number().int().min(1).max(24).optional(),
  fixedTimeHHMM: ZHHMMSchema.optional(),
  skipTrustedPhones: z.boolean().optional(),
  maxRetries: z.number().int().min(0).max(5).optional(),
});

const ZAddTrustedPhoneSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  phone: z.string().trim().min(7).max(32),
  label: z.string().trim().max(100).nullable().optional(),
  note: z.string().trim().max(300).nullable().optional(),
});

const ZRemoveTrustedPhoneSchema = z
  .object({
    teamId: z.number().int().positive().nullable().optional(),
    id: z.number().int().positive().optional(),
    phone: z.string().trim().min(7).max(32).optional(),
  })
  .refine((v) => v.id !== undefined || Boolean(v.phone), {
    message: "Silinecek numara kimliği veya telefon numarası gereklidir.",
  });

const ZTeamDailyScheduleSchema = z.object({
  teamId: z.number().int().positive().optional(),
  dateKey: ZDateKeySchema,
});

const ZManualConfirmOrCancelSchema = z.object({
  bookingId: z.number().int().positive(),
  action: z.enum(["confirm", "cancel"]),
  reason: z.string().trim().max(240).optional(),
});

const ZTriggerCallSchema = z.object({
  bookingId: z.number().int().positive(),
});

function toTrpcError(err: unknown): never {
  if (err instanceof ErrorWithCode) {
    const code =
      err.code === ErrorCode.BookingNotFound
        ? "NOT_FOUND"
        : err.code === ErrorCode.Unauthorized
          ? "UNAUTHORIZED"
          : err.code === ErrorCode.Forbidden
            ? "FORBIDDEN"
            : "BAD_REQUEST";
    throw new TRPCError({ code, message: err.message });
  }
  throw err;
}

function resolveTeamIdFromCtx(
  explicitTeamId: number | null | undefined,
  cookies?: Partial<Record<string, string>>
): number | null {
  if (explicitTeamId !== undefined) return explicitTeamId;
  const pref = parseWorkspaceCookie(cookies?.[WORKSPACE_COOKIE_NAME]);
  return pref?.mode === "team" && pref.teamId ? pref.teamId : null;
}

function resolveAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_WEBAPP_URL || "https://rondevu.org").replace(/\/$/, "");
}

export const voiceConfirmationRouter = router({
  getSettings: authedProcedure.input(ZScopeInputSchema).query(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
      return await getVoiceConfirmationService().getSettings(ctx.user.id, teamId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  updateSettings: authedProcedure.input(ZUpdateSettingsSchema).mutation(async ({ ctx, input }) => {
    try {
      const { teamId: explicitTeamId, ...rest } = input;
      const teamId = resolveTeamIdFromCtx(explicitTeamId, ctx.req?.cookies);
      return await getVoiceConfirmationService().updateSettings(ctx.user.id, teamId, rest);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listTrustedPhones: authedProcedure.input(ZScopeInputSchema).query(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
      return await getVoiceConfirmationService().listTrustedPhones(ctx.user.id, teamId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  addTrustedPhone: authedProcedure.input(ZAddTrustedPhoneSchema).mutation(async ({ ctx, input }) => {
    try {
      const { teamId: explicitTeamId, ...rest } = input;
      const teamId = resolveTeamIdFromCtx(explicitTeamId, ctx.req?.cookies);
      return await getVoiceConfirmationService().addTrustedPhone(ctx.user.id, teamId, rest);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  removeTrustedPhone: authedProcedure.input(ZRemoveTrustedPhoneSchema).mutation(async ({ ctx, input }) => {
    try {
      const { teamId: explicitTeamId, id, phone } = input;
      const teamId = resolveTeamIdFromCtx(explicitTeamId, ctx.req?.cookies);
      return await getVoiceConfirmationService().removeTrustedPhone(ctx.user.id, teamId, { id, phone });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  teamDailySchedule: authedProcedure.input(ZTeamDailyScheduleSchema).query(async ({ ctx, input }) => {
    try {
      const resolvedTeamId = resolveTeamIdFromCtx(input.teamId, ctx.req?.cookies) ?? undefined;
      return await getVoiceConfirmationService().getTeamDailySchedule({
        userId: ctx.user.id,
        teamId: resolvedTeamId,
        dateKey: input.dateKey,
        viewerTimeZone: ctx.user.timeZone,
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  manualConfirmOrCancel: authedProcedure
    .input(ZManualConfirmOrCancelSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await getVoiceConfirmationService().manualConfirmOrCancel({
          userId: ctx.user.id,
          bookingId: input.bookingId,
          action: input.action,
          reason: input.reason,
        });
      } catch (err) {
        toTrpcError(err);
      }
    }),

  triggerCall: authedProcedure.input(ZTriggerCallSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getVoiceConfirmationService().triggerManualCall({
        userId: ctx.user.id,
        bookingId: input.bookingId,
        appBaseUrl: resolveAppBaseUrl(),
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),
});
