import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { dashboardHomeRouter } from "@rondevu/trpc/server/routers/viewer/dashboardHome/_router";

export default createNextApiHandler(dashboardHomeRouter);
