import { dashboardRbacRouter } from "@rondevu/trpc/server/routers/viewer/dashboardRbac/_router";
import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";

export default createNextApiHandler(dashboardRbacRouter);
