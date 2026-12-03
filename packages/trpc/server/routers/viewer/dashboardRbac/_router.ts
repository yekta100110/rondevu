import { getDashboardService } from "@rondevu/features/dashboard/di/DashboardService.container";
import { getTeamPermissionService } from "@rondevu/features/team-rbac/di/TeamPermissionService.container";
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

    const staff = access.permissions.canViewTeamStats ? result.staff : null;
    if (access.permissions.canViewFinance) {
      return { ...result, staff };
    }

    return {
      ...result,
      staff,
      kpis: {
        ...result.kpis,
        revenue: { value: 0, previous: 0 },
      },
      trend: result.trend.map((point) => ({ ...point, revenue: 0 })),
      services: result.services.map((svc) => ({ ...svc, revenue: 0, price: null })),
    };
  }),
});
