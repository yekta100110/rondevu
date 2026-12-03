import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { teamsRbacRouter } from "@rondevu/trpc/server/routers/viewer/teamsRbac/_router";

export default createNextApiHandler(teamsRbacRouter);
