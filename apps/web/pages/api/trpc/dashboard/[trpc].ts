import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { dashboardRouter } from "@rondevu/trpc/server/routers/viewer/dashboard/_router";

export default createNextApiHandler(dashboardRouter);
