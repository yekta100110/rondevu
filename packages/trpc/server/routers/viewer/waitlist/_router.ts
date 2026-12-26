import { getWaitlistService } from "@rondevu/features/waitlist/di/WaitlistService.container";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import {
  WaitlistChannel,
  WaitlistEntryStatus,
  WaitlistRankingStrategy,
  WaitlistSlotStatus,
} from "@rondevu/prisma/enums";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import authedProcedure from "../../../procedures/authedProcedure";
import publicProcedure from "../../../procedures/publicProcedure";
import { router } from "../../../trpc";

const ZScopeInputSchema = z
  .object({
    teamId: z.number().int().positive().nullable().optional(),
  })
  .optional();

const ZTimeRangeSchema = z
  .object({
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
  })
  .refine((r) => r.endMinute > r.startMinute, {
    message: "Bitiş saati başlangıç saatinden sonra olmalıdır.",
  });

const ZUpdateSettingsSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  enabled: z.boolean().optional(),
  autoCascadeOnCancel: z.boolean().optional(),
  autoCascadeOnReschedule: z.boolean().optional(),
  allowPublicAnnouncement: z.boolean().optional(),
  autoAnnounceWhenQueueEmpty: z.boolean().optional(),
  defaultChannel: z.nativeEnum(WaitlistChannel).optional(),
  offerTimeoutMinutes: z.number().int().min(5).max(60).optional(),
  maxCascadeAttempts: z.number().int().min(1).max(20).optional(),
  maxActiveEntriesPerCustomer: z.number().int().min(1).max(10).optional(),
  requirePhoneOtp: z.boolean().optional(),
  rankingStrategy: z.nativeEnum(WaitlistRankingStrategy).optional(),
});

const ZCreateEntrySchema = z.object({
  ownerUserId: z.number().int().positive().nullable().optional(),
  teamId: z.number().int().positive().nullable().optional(),
  eventTypeId: z.number().int().positive().nullable().optional(),
  preferredStaffUserId: z.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(32),
  customerEmail: z.string().trim().email().max(255).nullable().optional(),
  customerTimeZone: z.string().trim().max(64).optional(),
  customerLocale: z.string().trim().max(16).optional(),
  dateFrom: z.union([z.string().datetime(), z.date()]),
  dateTo: z.union([z.string().datetime(), z.date()]),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  timeRanges: z.array(ZTimeRangeSchema).max(12).optional(),
  preferredChannel: z.nativeEnum(WaitlistChannel).optional(),
  whatsappConsent: z.boolean().optional(),
  verificationCode: z.string().trim().max(12).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const ZListEntriesSchema = z
  .object({
    teamId: z.number().int().positive().nullable().optional(),
    status: z.nativeEnum(WaitlistEntryStatus).optional(),
    eventTypeId: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(200).optional(),
  })
  .optional();

const ZListSlotsSchema = z
  .object({
    teamId: z.number().int().positive().nullable().optional(),
    status: z.nativeEnum(WaitlistSlotStatus).optional(),
    limit: z.number().int().min(1).max(200).optional(),
  })
  .optional();

const ZOpenManualSlotSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  eventTypeId: z.number().int().positive(),
  staffUserId: z.number().int().positive().nullable().optional(),
  startTime: z.union([z.string().datetime(), z.date()]),
  endTime: z.union([z.string().datetime(), z.date()]).nullable().optional(),
  announcementNote: z.string().trim().max(300).nullable().optional(),
  publishDirectly: z.boolean().optional(),
});

const ZSlotActionSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  slotId: z.number().int().positive(),
  announcementNote: z.string().trim().max(300).nullable().optional(),
});

const ZCancelEntryAdminSchema = z.object({
  teamId: z.number().int().positive().nullable().optional(),
  entryId: z.number().int().positive(),
});

const ZTokenSchema = z.object({
  token: z.string().trim().min(8).max(128),
});

const ZRespondOfferSchema = z.object({
  token: z.string().trim().min(8).max(128),
  action: z.enum(["accept", "decline"]),
});

const ZListPublicAnnouncementsSchema = z.object({
  ownerUserId: z.number().int().positive().nullable().optional(),
  teamId: z.number().int().positive().nullable().optional(),
  eventTypeId: z.number().int().positive().nullable().optional(),
});

const ZClaimPublicAnnouncementSchema = z.object({
  publicToken: z.string().trim().min(8).max(128),
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(7).max(32),
  customerEmail: z.string().trim().email().max(255).nullable().optional(),
  customerTimeZone: z.string().trim().max(64).optional(),
  customerLocale: z.string().trim().max(16).optional(),
  verificationCode: z.string().trim().max(12).nullable().optional(),
});

function toTrpcError(err: unknown): never {
  if (err instanceof ErrorWithCode) {
    const code =
      err.code === ErrorCode.NotFound || err.code === ErrorCode.EventTypeNotFound
        ? "NOT_FOUND"
        : err.code === ErrorCode.Unauthorized
          ? "UNAUTHORIZED"
          : err.code === ErrorCode.Forbidden || err.code === ErrorCode.CustomerBookingRestricted
            ? "FORBIDDEN"
            : err.code === ErrorCode.BookingConflict
              ? "CONFLICT"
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

export const waitlistRouter = router({
  // --- Business Panel (Authenticated) ---
  getSettings: authedProcedure.input(ZScopeInputSchema).query(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
      return await getWaitlistService().getSettings(ctx.user.id, teamId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  updateSettings: authedProcedure.input(ZUpdateSettingsSchema).mutation(async ({ ctx, input }) => {
    try {
      const { teamId: explicitTeamId, ...rest } = input;
      const teamId = resolveTeamIdFromCtx(explicitTeamId, ctx.req?.cookies);
      return await getWaitlistService().updateSettings(ctx.user.id, teamId, rest);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listEntries: authedProcedure.input(ZListEntriesSchema).query(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
      return await getWaitlistService().listEntries(ctx.user.id, teamId, {
        status: input?.status,
        eventTypeId: input?.eventTypeId,
        limit: input?.limit,
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  cancelEntry: authedProcedure.input(ZCancelEntryAdminSchema).mutation(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input.teamId, ctx.req?.cookies);
      return await getWaitlistService().cancelEntryAsAdmin(ctx.user.id, teamId, input.entryId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listSlots: authedProcedure.input(ZListSlotsSchema).query(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
      return await getWaitlistService().listSlots(ctx.user.id, teamId, {
        status: input?.status,
        limit: input?.limit,
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  openManualSlot: authedProcedure.input(ZOpenManualSlotSchema).mutation(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input.teamId, ctx.req?.cookies);
      return await getWaitlistService().openManualSlot(ctx.user.id, {
        ...input,
        teamId,
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  publishAnnouncement: authedProcedure.input(ZSlotActionSchema).mutation(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input.teamId, ctx.req?.cookies);
      return await getWaitlistService().publishSlotAnnouncement(
        ctx.user.id,
        teamId,
        input.slotId,
        input.announcementNote
      );
    } catch (err) {
      toTrpcError(err);
    }
  }),

  triggerCascade: authedProcedure.input(ZSlotActionSchema).mutation(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input.teamId, ctx.req?.cookies);
      return await getWaitlistService().triggerCascadeAsAdmin(ctx.user.id, teamId, input.slotId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  cancelSlot: authedProcedure.input(ZSlotActionSchema).mutation(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input.teamId, ctx.req?.cookies);
      return await getWaitlistService().cancelSlot(ctx.user.id, teamId, input.slotId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getStats: authedProcedure.input(ZScopeInputSchema).query(async ({ ctx, input }) => {
    try {
      const teamId = resolveTeamIdFromCtx(input?.teamId, ctx.req?.cookies);
      return await getWaitlistService().getStats(ctx.user.id, teamId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  // --- Public Customer Flows ---
  getPublicConfig: publicProcedure.input(ZListPublicAnnouncementsSchema).query(async ({ input }) => {
    try {
      return await getWaitlistService().getPublicConfig(input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getPublicAnnouncement: publicProcedure.input(ZTokenSchema).query(async ({ input }) => {
    try {
      return await getWaitlistService().getPublicAnnouncementByToken(input.token);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  createEntry: publicProcedure.input(ZCreateEntrySchema).mutation(async ({ input }) => {
    try {
      return await getWaitlistService().createEntry(input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getEntryStatus: publicProcedure.input(ZTokenSchema).query(async ({ input }) => {
    try {
      return await getWaitlistService().getEntryByToken(input.token);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  cancelEntryByToken: publicProcedure.input(ZTokenSchema).mutation(async ({ input }) => {
    try {
      return await getWaitlistService().cancelEntryByToken(input.token);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getOfferDetails: publicProcedure.input(ZTokenSchema).query(async ({ input }) => {
    try {
      return await getWaitlistService().getPublicOfferDetails(input.token);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  respondToOffer: publicProcedure.input(ZRespondOfferSchema).mutation(async ({ input }) => {
    try {
      return await getWaitlistService().respondToOfferByToken({
        token: input.token,
        action: input.action,
        responseChannel: "public_web",
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listPublicAnnouncements: publicProcedure.input(ZListPublicAnnouncementsSchema).query(async ({ input }) => {
    try {
      return await getWaitlistService().listPublicAnnouncements(input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  claimPublicAnnouncement: publicProcedure
    .input(ZClaimPublicAnnouncementSchema)
    .mutation(async ({ input }) => {
      try {
        return await getWaitlistService().claimPublicAnnouncement(input);
      } catch (err) {
        toTrpcError(err);
      }
    }),
});
