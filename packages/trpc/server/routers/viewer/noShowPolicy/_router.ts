import { getNoShowPolicyService } from "@rondevu/features/noShow/di/NoShowPolicyService.container";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import { NoShowDiscountType } from "@rondevu/prisma/enums";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";

const ZScopeInputSchema = z
  .object({
    teamId: z.number().int().positive().nullable().optional(),
  })
  .optional();

const ZUpdateSettingsSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  loyaltyEnabled: z.boolean().optional(),
  loyaltyRequiredStreak: z.number().int().min(1).max(50).optional(),
  loyaltyDiscountType: z.nativeEnum(NoShowDiscountType).optional(),
  loyaltyDiscountValue: z.number().positive().max(100000).optional(),
  restrictionEnabled: z.boolean().optional(),
  restrictionNoShowThreshold: z.number().int().min(1).max(20).optional(),
  restrictionDurationDays: z.number().int().min(1).max(365).optional(),
});

const ZListRestrictedCustomersSchema = z
  .object({
    teamId: z.number().int().positive().nullable().optional(),
    includeLiftedOrExpired: z.boolean().optional(),
  })
  .optional();

const ZLiftRestrictionSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  standingId: z.number().int().positive(),
  reason: z.string().trim().max(300).nullable().optional(),
});

const ZGetCustomerStandingSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  email: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
});

function toTrpcError(err: unknown): never {
  if (err instanceof ErrorWithCode) {
    const code =
      err.code === ErrorCode.NotFound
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

export const noShowPolicyRouter = router({
  getSettings: authedProcedure.input(ZScopeInputSchema).query(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
      return await getNoShowPolicyService().getSettings(ctx.user.id, teamId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  updateSettings: authedProcedure.input(ZUpdateSettingsSchema).mutation(async ({ ctx, input }) => {
    try {
      const { teamId: explicitTeamId, ...rest } = input;
      const teamId = resolveTeamIdFromCtx(explicitTeamId, ctx.req?.cookies);
      return await getNoShowPolicyService().updateSettings(ctx.user.id, teamId, rest);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listRestrictedCustomers: authedProcedure
    .input(ZListRestrictedCustomersSchema)
    .query(async ({ ctx, input }) => {
      try {
        const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
        return await getNoShowPolicyService().listRestrictedCustomers(ctx.user.id, teamId, {
          includeLiftedOrExpired: input?.includeLiftedOrExpired,
        });
      } catch (err) {
        toTrpcError(err);
      }
    }),

  liftRestriction: authedProcedure.input(ZLiftRestrictionSchema).mutation(async ({ ctx, input }) => {
    try {
      const { teamId: explicitTeamId, standingId, reason } = input;
      const teamId = resolveTeamIdFromCtx(explicitTeamId, ctx.req?.cookies);
      return await getNoShowPolicyService().liftRestriction(ctx.user.id, teamId, {
        standingId,
        reason,
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getCustomerStanding: authedProcedure.input(ZGetCustomerStandingSchema).query(async ({ ctx, input }) => {
    try {
      const { teamId: explicitTeamId, email, phone } = input;
      const teamId = resolveTeamIdFromCtx(explicitTeamId, ctx.req?.cookies);
      return await getNoShowPolicyService().getCustomerStandingForBusiness(ctx.user.id, teamId, {
        email,
        phone,
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),
});
