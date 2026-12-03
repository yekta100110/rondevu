import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { dashboardRbacRouter } from "@rondevu/trpc/server/routers/viewer/dashboardRbac/_router";

export default createNextApiHandler(dashboardRbacRouter);
