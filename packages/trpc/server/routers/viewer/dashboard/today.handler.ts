import { getDashboardService } from "@rondevu/features/dashboard/di/DashboardService.container";
import type { TrpcSessionUser } from "@rondevu/trpc/server/types";

type TodayOptions = {
  ctx: { user: NonNullable<TrpcSessionUser> };
};

export async function todayHandler({ ctx }: TodayOptions) {
  const { id, timeZone, username, defaultScheduleId } = ctx.user;
  return getDashboardService().getToday({ id, timeZone, username, defaultScheduleId });
}

export default todayHandler;
