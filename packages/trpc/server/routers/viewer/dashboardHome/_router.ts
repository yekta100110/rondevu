import { getDashboardHomeService } from "@rondevu/features/dashboard-home/di/DashboardHomeService.container";
import { getTeamPermissionService } from "@rondevu/features/team-rbac/di/TeamPermissionService.container";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import prisma from "@rondevu/prisma";
import { TRPCError } from "@trpc/server";

const isSyntheticSmsEmail = (email: string | null | undefined): boolean =>
  Boolean(email && /@sms\.rondevu\.(org|com\.tr)$/i.test(email.trim()));

import { z } from "zod";
import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";

const ZDateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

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
  category: z.string().trim().max(60).optional(),
});

const ZRemoveCreditSchema = z.object({
  bookingId: z.number().int().positive(),
});

const ZListLedgerSchema = z
  .object({
    kind: z.enum(["income", "expense", "credit", "debt"]).optional(),
    status: z.enum(["open", "settled"]).optional(),
    category: z.string().trim().max(60).optional(),
    fromDateKey: ZDateKeySchema.optional(),
    toDateKey: ZDateKeySchema.optional(),
  })
  .optional();

const ZAddLedgerEntrySchema = z.object({
  kind: z.enum(["income", "expense", "credit", "debt"]),
  amount: z.number().positive(),
  title: z.string().trim().min(1).max(120),
  category: z.string().trim().max(60).nullable().optional(),
  note: z.string().max(240).optional(),
  dateKey: ZDateKeySchema.optional(),
});

const ZUpdateLedgerEntrySchema = z.object({
  entryId: z.string().min(1),
  title: z.string().trim().min(1).max(120).optional(),
  amount: z.number().positive().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  note: z.string().max(240).nullable().optional(),
  dateKey: ZDateKeySchema.optional(),
});

const ZSettleLedgerEntrySchema = z.object({
  entryId: z.string().min(1),
  settled: z.boolean(),
});

const ZDeleteLedgerEntrySchema = z.object({
  entryId: z.string().min(1),
});

const ZRecurringFrequencySchema = z.enum(["weekly", "monthly", "yearly"]);

const ZCreateRecurringExpenseSchema = z.object({
  title: z.string().trim().min(1).max(120),
  amount: z.number().positive(),
  category: z.string().trim().max(60).nullable().optional(),
  frequency: ZRecurringFrequencySchema,
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  monthOfYear: z.number().int().min(1).max(12).nullable().optional(),
  startDateKey: ZDateKeySchema.optional(),
  note: z.string().max(240).nullable().optional(),
});

const ZUpdateRecurringExpenseSchema = z.object({
  expenseId: z.string().min(1),
  title: z.string().trim().min(1).max(120).optional(),
  amount: z.number().positive().optional(),
  category: z.string().trim().max(60).nullable().optional(),
  frequency: ZRecurringFrequencySchema.optional(),
  dayOfMonth: z.number().int().min(1).max(31).nullable().optional(),
  dayOfWeek: z.number().int().min(0).max(6).nullable().optional(),
  monthOfYear: z.number().int().min(1).max(12).nullable().optional(),
  startDateKey: ZDateKeySchema.optional(),
  note: z.string().max(240).nullable().optional(),
  active: z.boolean().optional(),
});

const ZDeleteRecurringExpenseSchema = z.object({
  expenseId: z.string().min(1),
});

const ZPostRecurringExpensesSchema = z
  .object({
    expenseId: z.string().min(1).optional(),
    forceCurrentPeriod: z.boolean().optional(),
  })
  .optional();

const ZCreateCouponSchema = z.object({
  code: z.string().trim().min(2).max(32),
  discountType: z.enum(["percent", "amount"]),
  discountValue: z.number().positive(),
  active: z.boolean().optional(),
  expiresAt: ZDateKeySchema.nullable().optional(),
  allowRepeatPerCustomer: z.boolean().optional(),
  maxTotalUses: z.number().int().positive().nullable().optional(),
});

const ZUpdateCouponSchema = z.object({
  couponId: z.string().min(1),
  code: z.string().trim().min(2).max(32).optional(),
  discountType: z.enum(["percent", "amount"]).optional(),
  discountValue: z.number().positive().optional(),
  active: z.boolean().optional(),
  expiresAt: ZDateKeySchema.nullable().optional(),
  allowRepeatPerCustomer: z.boolean().optional(),
  maxTotalUses: z.number().int().positive().nullable().optional(),
});

const ZDeleteCouponSchema = z.object({
  couponId: z.string().min(1),
});

const ZUpdateBookingLimitsSchema = z.object({
  minimumBookingNoticeHours: z.number().int().min(0).max(720),
  maxAdvanceDays: z.number().int().min(1).max(365).nullable(),
  applyToAllServices: z.boolean().optional(),
});

const ZDetailedStatsSchema = z.object({
  range: z.enum(["7d", "30d", "90d", "1y", "custom"]).default("30d"),
  fromDateKey: ZDateKeySchema.optional(),
  toDateKey: ZDateKeySchema.optional(),
});

const ZUpdateLoyaltySettingsSchema = z.object({
  enabled: z.boolean(),
  targetVisits: z.number().int().min(2).max(50),
  rewardTitle: z.string().trim().min(1).max(120),
  discountType: z.enum(["percent", "amount"]).optional(),
  discountValue: z.number().positive().nullable().optional(),
  discountPercent: z.number().int().min(1).max(100).nullable().optional(),
  eventTypeIds: z.array(z.number().int().positive()).max(100).optional(),
});

const ZCreateManualBookingSchema = z.object({
  eventTypeId: z.number().int().positive(),
  dateKey: ZDateKeySchema,
  startTimeHHMM: z.string().regex(/^\d{2}:\d{2}$/),
  customerName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().max(40).nullable().optional(),
  customerEmail: z.string().trim().email().max(160).nullable().optional().or(z.literal("")),
  note: z.string().trim().max(500).nullable().optional(),
  applyLoyaltyDiscount: z.boolean().optional(),
  staffUserId: z.number().int().positive().nullable().optional(),
});

const ZSaveCustomerNoteSchema = z.object({
  customerKey: z.string().trim().min(1).max(200),
  contactKeys: z.array(z.string().trim().min(1).max(200)).max(24).optional(),
  note: z.string().max(1000),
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

function buildViewer(ctx: {
  user: { id: number; timeZone: string; username: string | null; defaultScheduleId: number | null };
  req?: { cookies?: Partial<Record<string, string>> };
}) {
  return {
    id: ctx.user.id,
    timeZone: ctx.user.timeZone,
    username: ctx.user.username,
    defaultScheduleId: ctx.user.defaultScheduleId,
    workspacePref: parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]),
  };
}

export const dashboardHomeRouter = router({
  get: authedProcedure.input(ZHomeInputSchema).query(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().getHome(buildViewer(ctx), input.period);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listLedger: authedProcedure.input(ZListLedgerSchema).query(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().listLedger(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getDetailedStats: authedProcedure.input(ZDetailedStatsSchema).query(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().getDetailedStats(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  markBookingNoShow: authedProcedure.input(ZMarkNoShowSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().markBookingNoShow(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  markBookingCredit: authedProcedure.input(ZMarkCreditSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().markBookingCredit(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  removeBookingCredit: authedProcedure.input(ZRemoveCreditSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().removeBookingCredit(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  addLedgerEntry: authedProcedure.input(ZAddLedgerEntrySchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().addLedgerEntry(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  updateLedgerEntry: authedProcedure.input(ZUpdateLedgerEntrySchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().updateLedgerEntry(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  settleLedgerEntry: authedProcedure.input(ZSettleLedgerEntrySchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().settleLedgerEntry(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  deleteLedgerEntry: authedProcedure.input(ZDeleteLedgerEntrySchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().deleteLedgerEntry(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listRecurringExpenses: authedProcedure.query(async ({ ctx }) => {
    try {
      return await getDashboardHomeService().listRecurringExpenses(buildViewer(ctx));
    } catch (err) {
      toTrpcError(err);
    }
  }),

  createRecurringExpense: authedProcedure
    .input(ZCreateRecurringExpenseSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await getDashboardHomeService().createRecurringExpense(buildViewer(ctx), input);
      } catch (err) {
        toTrpcError(err);
      }
    }),

  updateRecurringExpense: authedProcedure
    .input(ZUpdateRecurringExpenseSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await getDashboardHomeService().updateRecurringExpense(buildViewer(ctx), input);
      } catch (err) {
        toTrpcError(err);
      }
    }),

  deleteRecurringExpense: authedProcedure
    .input(ZDeleteRecurringExpenseSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await getDashboardHomeService().deleteRecurringExpense(buildViewer(ctx), input.expenseId);
      } catch (err) {
        toTrpcError(err);
      }
    }),

  postDueRecurringExpenses: authedProcedure
    .input(ZPostRecurringExpensesSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await getDashboardHomeService().postDueRecurringExpenses(buildViewer(ctx), input);
      } catch (err) {
        toTrpcError(err);
      }
    }),

  listCoupons: authedProcedure.query(async ({ ctx }) => {
    try {
      return await getDashboardHomeService().listCoupons(buildViewer(ctx));
    } catch (err) {
      toTrpcError(err);
    }
  }),

  createCoupon: authedProcedure.input(ZCreateCouponSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().createCoupon(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  updateCoupon: authedProcedure.input(ZUpdateCouponSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().updateCoupon(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  deleteCoupon: authedProcedure.input(ZDeleteCouponSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().deleteCoupon(buildViewer(ctx), input.couponId);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getBookingLimits: authedProcedure.query(async ({ ctx }) => {
    try {
      return await getDashboardHomeService().getBookingLimits(buildViewer(ctx));
    } catch (err) {
      toTrpcError(err);
    }
  }),

  updateBookingLimits: authedProcedure.input(ZUpdateBookingLimitsSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().updateBookingLimits(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listCustomers: authedProcedure.query(async ({ ctx }) => {
    try {
      return await getDashboardHomeService().listCustomers(buildViewer(ctx));
    } catch (err) {
      toTrpcError(err);
    }
  }),

  updateLoyaltySettings: authedProcedure
    .input(ZUpdateLoyaltySettingsSchema)
    .mutation(async ({ ctx, input }) => {
      try {
        return await getDashboardHomeService().updateLoyaltySettings(buildViewer(ctx), input);
      } catch (err) {
        toTrpcError(err);
      }
    }),

  saveCustomerNote: authedProcedure.input(ZSaveCustomerNoteSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().saveCustomerNote(buildViewer(ctx), input);
    } catch (err) {
      toTrpcError(err);
    }
  }),

  listManualBookingOptions: authedProcedure.query(async ({ ctx }) => {
    try {
      return await getDashboardHomeService().listManualBookingOptions(buildViewer(ctx));
    } catch (err) {
      toTrpcError(err);
    }
  }),

  createManualBooking: authedProcedure.input(ZCreateManualBookingSchema).mutation(async ({ ctx, input }) => {
    try {
      return await getDashboardHomeService().createManualBooking(buildViewer(ctx), {
        ...input,
        customerEmail: input.customerEmail || null,
      });
    } catch (err) {
      toTrpcError(err);
    }
  }),

  getReviewSettings: authedProcedure.query(async ({ ctx }) => {
    const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
    const membership =
      workspacePref?.mode === "team" && workspacePref.teamId
        ? await prisma.membership.findFirst({
            where: {
              userId: ctx.user.id,
              teamId: workspacePref.teamId,
              accepted: true,
              team: { isOrganization: false },
            },
            select: {
              team: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  bannerUrl: true,
                  reviewMode: true,
                  reviewScope: true,
                  reviewNotify: true,
                },
              },
            },
          })
        : null;

    if (membership?.team) {
      return {
        isTeam: true,
        teamId: membership.team.id,
        bannerUrl: membership.team.bannerUrl ?? null,
        reviewMode: membership.team.reviewMode,
        reviewScope: membership.team.reviewScope,
        reviewNotify: membership.team.reviewNotify,
      };
    }

    const user = await prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: {
        bannerUrl: true,
        reviewMode: true,
        reviewScope: true,
        reviewNotify: true,
      },
    });

    return {
      isTeam: false,
      teamId: null,
      bannerUrl: user?.bannerUrl ?? null,
      reviewMode: user?.reviewMode ?? "PUBLIC_REVIEW",
      reviewScope: user?.reviewScope ?? "BOTH",
      reviewNotify: user?.reviewNotify ?? true,
    };
  }),

  updateReviewSettings: authedProcedure
    .input(
      z.object({
        reviewMode: z.enum(["PUBLIC_REVIEW", "INTERNAL_FEEDBACK"]).optional(),
        reviewScope: z.enum(["BUSINESS", "STAFF", "BOTH"]).optional(),
        reviewNotify: z.boolean().optional(),
        bannerUrl: z
          .string()
          .max(400_000)
          .refine(
            (val) =>
              val.startsWith("data:image/webp;base64,") ||
              val.startsWith("data:image/jpeg;base64,") ||
              val.startsWith("data:image/png;base64,") ||
              val.startsWith("https://") ||
              val.startsWith("/"),
            { message: "Invalid banner URL" }
          )
          .nullable()
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
      const membership =
        workspacePref?.mode === "team" && workspacePref.teamId
          ? await prisma.membership.findFirst({
              where: {
                userId: ctx.user.id,
                teamId: workspacePref.teamId,
                accepted: true,
                role: { in: ["OWNER", "ADMIN"] },
                team: { isOrganization: false },
              },
              select: { teamId: true },
            })
          : null;

      if (membership?.teamId) {
        const updatedTeam = await prisma.team.update({
          where: { id: membership.teamId },
          data: {
            ...(input.reviewMode !== undefined ? { reviewMode: input.reviewMode } : {}),
            ...(input.reviewScope !== undefined ? { reviewScope: input.reviewScope } : {}),
            ...(input.reviewNotify !== undefined ? { reviewNotify: input.reviewNotify } : {}),
            ...(input.bannerUrl !== undefined ? { bannerUrl: input.bannerUrl } : {}),
          },
          select: {
            id: true,
            bannerUrl: true,
            reviewMode: true,
            reviewScope: true,
            reviewNotify: true,
          },
        });
        return {
          isTeam: true,
          teamId: updatedTeam.id,
          bannerUrl: updatedTeam.bannerUrl ?? null,
          reviewMode: updatedTeam.reviewMode,
          reviewScope: updatedTeam.reviewScope,
          reviewNotify: updatedTeam.reviewNotify,
        };
      }

      const updatedUser = await prisma.user.update({
        where: { id: ctx.user.id },
        data: {
          ...(input.reviewMode !== undefined ? { reviewMode: input.reviewMode } : {}),
          ...(input.reviewScope !== undefined ? { reviewScope: input.reviewScope } : {}),
          ...(input.reviewNotify !== undefined ? { reviewNotify: input.reviewNotify } : {}),
          ...(input.bannerUrl !== undefined ? { bannerUrl: input.bannerUrl } : {}),
        },
        select: {
          bannerUrl: true,
          reviewMode: true,
          reviewScope: true,
          reviewNotify: true,
        },
      });

      return {
        isTeam: false,
        teamId: null,
        bannerUrl: updatedUser.bannerUrl ?? null,
        reviewMode: updatedUser.reviewMode,
        reviewScope: updatedUser.reviewScope,
        reviewNotify: updatedUser.reviewNotify,
      };
    }),

  listReviews: authedProcedure
    .input(
      z
        .object({
          ratingBucket: z.enum(["all", "high", "mid", "low"]).optional(),
          staffUserId: z.number().int().positive().optional(),
          readStatus: z.enum(["all", "unread", "read"]).optional(),
        })
        .optional()
    )
    .query(async ({ ctx, input }) => {
      const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
      const membership =
        workspacePref?.mode === "team" && workspacePref.teamId
          ? await prisma.membership.findFirst({
              where: {
                userId: ctx.user.id,
                teamId: workspacePref.teamId,
                accepted: true,
                team: { isOrganization: false },
              },
              select: {
                teamId: true,
                team: {
                  select: {
                    reviewMode: true,
                    reviewScope: true,
                    members: {
                      where: { accepted: true },
                      select: {
                        user: {
                          select: { id: true, name: true },
                        },
                      },
                    },
                  },
                },
              },
            })
          : null;

      const teamId = membership?.teamId ?? null;
      let canViewAllTeamReviews = true;
      if (teamId) {
        const teamAccess = await getTeamPermissionService().resolveTeamAccessForUser(ctx.user.id, teamId);
        canViewAllTeamReviews = Boolean(
          teamAccess &&
            (teamAccess.permissions.canViewAllBookings ||
              teamAccess.permissions.canViewTeamStats ||
              teamAccess.permissions.canManageTeam)
        );
      }

      const whereScope = teamId
        ? canViewAllTeamReviews
          ? { teamId }
          : { teamId, staffUserId: ctx.user.id }
        : { ownerUserId: ctx.user.id };

      const allRows = await prisma.businessReview.findMany({
        where: whereScope,
        select: {
          id: true,
          rating: true,
          comment: true,
          customerName: true,
          customerEmail: true,
          customerPhone: true,
          serviceTitle: true,
          staffUserId: true,
          bookingId: true,
          mode: true,
          isPublic: true,
          isRead: true,
          notifiedAt: true,
          createdAt: true,
          staffUser: {
            select: { id: true, name: true },
          },
          booking: {
            select: { startTime: true },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 250,
      });

      const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      let sum = 0;
      let unreadCount = 0;
      for (const row of allRows) {
        const r = Math.min(5, Math.max(1, row.rating)) as 1 | 2 | 3 | 4 | 5;
        distribution[r] += 1;
        sum += r;
        if (!row.isRead) unreadCount += 1;
      }

      const filtered = allRows.filter((row) => {
        if (input?.staffUserId && row.staffUserId !== input.staffUserId) return false;
        if (input?.readStatus === "unread" && row.isRead) return false;
        if (input?.readStatus === "read" && !row.isRead) return false;
        if (input?.ratingBucket === "high" && row.rating < 4) return false;
        if (input?.ratingBucket === "mid" && row.rating !== 3) return false;
        if (input?.ratingBucket === "low" && row.rating > 2) return false;
        return true;
      });

      const staffOptions = membership?.team.members
        ? membership.team.members
            .map((m) => ({ id: m.user.id, name: m.user.name ?? "Uzman" }))
            .filter((v, idx, arr) => arr.findIndex((x) => x.id === v.id) === idx)
        : [];

      const userSettings = teamId
        ? null
        : await prisma.user.findUnique({
            where: { id: ctx.user.id },
            select: { reviewMode: true, reviewScope: true },
          });

      return {
        isTeam: Boolean(teamId),
        reviewMode: membership?.team.reviewMode ?? userSettings?.reviewMode ?? "PUBLIC_REVIEW",
        reviewScope: membership?.team.reviewScope ?? userSettings?.reviewScope ?? "BOTH",
        totalCount: allRows.length,
        unreadCount,
        averageRating: allRows.length > 0 ? Math.round((sum / allRows.length) * 10) / 10 : 0,
        distribution,
        staffOptions,
        items: filtered.map((row) => ({
          id: row.id,
          rating: row.rating,
          comment: row.comment,
          customerName: row.customerName,
          customerEmail:
            row.customerEmail && !isSyntheticSmsEmail(row.customerEmail) ? row.customerEmail : null,
          customerPhone: row.customerPhone,
          serviceTitle: row.serviceTitle,
          staffUserId: row.staffUserId,
          staffName: row.staffUser?.name ?? null,
          bookingId: row.bookingId,
          bookingStartTime: row.booking?.startTime?.toISOString() ?? null,
          mode: row.mode,
          isPublic: row.isPublic,
          isRead: row.isRead,
          notifiedAt: row.notifiedAt?.toISOString() ?? null,
          createdAt: row.createdAt.toISOString(),
        })),
      };
    }),

  markReviewRead: authedProcedure
    .input(
      z.object({
        reviewId: z.number().int().positive(),
        isRead: z.boolean(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
      const membership =
        workspacePref?.mode === "team" && workspacePref.teamId
          ? await prisma.membership.findFirst({
              where: {
                userId: ctx.user.id,
                teamId: workspacePref.teamId,
                accepted: true,
                team: { isOrganization: false },
              },
              select: { teamId: true },
            })
          : null;

      let canManageAllTeamReviews = true;
      if (membership?.teamId) {
        const teamAccess = await getTeamPermissionService().resolveTeamAccessForUser(
          ctx.user.id,
          membership.teamId
        );
        canManageAllTeamReviews = Boolean(
          teamAccess && (teamAccess.permissions.canManageAllBookings || teamAccess.permissions.canManageTeam)
        );
      }

      const existing = await prisma.businessReview.findFirst({
        where: {
          id: input.reviewId,
          ...(membership?.teamId
            ? canManageAllTeamReviews
              ? { teamId: membership.teamId }
              : { teamId: membership.teamId, staffUserId: ctx.user.id }
            : { ownerUserId: ctx.user.id }),
        },
        select: { id: true },
      });

      if (!existing) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Review not found" });
      }

      const updated = await prisma.businessReview.update({
        where: { id: existing.id },
        data: { isRead: input.isRead },
        select: { id: true, isRead: true },
      });

      return updated;
    }),
});
