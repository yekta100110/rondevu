import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";
import { ZStatsInputSchema } from "./stats.schema";

export const dashboardRouter = router({
  today: authedProcedure.query(async ({ ctx }) => {
    const { todayHandler } = await import("./today.handler");
    return todayHandler({ ctx });
  }),

  stats: authedProcedure.input(ZStatsInputSchema).query(async ({ ctx, input }) => {
    const { statsHandler } = await import("./stats.handler");
    return statsHandler({ ctx, input });
  }),
});
