import { teamsRbacRouter } from "@rondevu/trpc/server/routers/viewer/teamsRbac/_router";
import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";

export default createNextApiHandler(teamsRbacRouter);
