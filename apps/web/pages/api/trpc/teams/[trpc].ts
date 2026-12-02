import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { teamsRouter } from "@rondevu/trpc/server/routers/viewer/teams/_router";

export default createNextApiHandler(teamsRouter);
