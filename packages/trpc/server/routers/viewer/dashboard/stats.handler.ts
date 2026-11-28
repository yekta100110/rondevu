import { getDashboardService } from "@rondevu/features/dashboard/di/DashboardService.container";
import type { TrpcSessionUser } from "@rondevu/trpc/server/types";

import type { TStatsInputSchema } from "./stats.schema";

type StatsOptions = {
  ctx: { user: NonNullable<TrpcSessionUser> };
  input: TStatsInputSchema;
};

export async function statsHandler({ ctx, input }: StatsOptions) {
  const { id, timeZone, username, defaultScheduleId } = ctx.user;
  return getDashboardService().getStats({ id, timeZone, username, defaultScheduleId }, input.range);
}

export default statsHandler;
