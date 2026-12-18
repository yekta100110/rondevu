import { getDashboardService } from "@rondevu/features/dashboard/di/DashboardService.container";
import { getTeamPermissionService } from "@rondevu/features/team-rbac/di/TeamPermissionService.container";
import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";
import { ZStatsInputSchema } from "../dashboard/stats.schema";

export const dashboardRbacRouter = router({
  today: authedProcedure.query(async ({ ctx }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
    const [result, access] = await Promise.all([
      getDashboardService().getToday({ id, timeZone, username, defaultScheduleId }),
      getTeamPermissionService().resolveActiveWorkspaceAccess(id, workspacePref),
    ]);

    if (access.permissions.canViewFinance) {
      return result;
    }

    return {
      ...result,
      month: { ...result.month, revenue: 0 },
      bookings: result.bookings.map((b) => ({ ...b, price: null })),
      upcoming: result.upcoming.map((b) => ({ ...b, price: null })),
    };
  }),

  stats: authedProcedure.input(ZStatsInputSchema).query(async ({ ctx, input }) => {
    const { id, timeZone, username, defaultScheduleId } = ctx.user;
    const workspacePref = parseWorkspaceCookie(ctx.req?.cookies?.[WORKSPACE_COOKIE_NAME]);
    const [result, access] = await Promise.all([
      getDashboardService().getStats({ id, timeZone, username, defaultScheduleId }, input.range),
      getTeamPermissionService().resolveActiveWorkspaceAccess(id, workspacePref),
    ]);

    const enrichment = await getVoiceConfirmationService().getDashboardStatsEnrichment({
      userId: id,
      from: new Date(result.from),
      to: new Date(result.to),
    });

    const enrichedStaff =
      access.permissions.canViewTeamStats && result.staff
        ? result.staff.map((s) => {
            const extra = enrichment.staffRevenueByUserId.get(s.userId);
            return {
              ...s,
              completed: extra?.completed ?? 0,
              revenue: access.permissions.canViewFinance ? Math.round((extra?.revenue ?? 0) * 100) / 100 : 0,
            };
          })
        : null;

    const zeroRevenueSummary = {
      total: 0,
      completedRevenue: 0,
      confirmedRevenue: 0,
      averageBookingValue: 0,
    };

    if (access.permissions.canViewFinance) {
      return {
        ...result,
        staff: enrichedStaff,
        revenueSummary: enrichment.revenueSummary,
        voiceConfirmation: enrichment.voiceConfirmation,
      };
    }

    return {
      ...result,
      staff: enrichedStaff,
      revenueSummary: zeroRevenueSummary,
      voiceConfirmation: enrichment.voiceConfirmation,
      kpis: {
        ...result.kpis,
        revenue: { value: 0, previous: 0 },
      },
      trend: result.trend.map((point) => ({ ...point, revenue: 0 })),
      services: result.services.map((svc) => ({ ...svc, revenue: 0, price: null })),
    };
  }),
});
