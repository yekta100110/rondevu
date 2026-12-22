import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { noShowPolicyRouter } from "@rondevu/trpc/server/routers/viewer/noShowPolicy/_router";

export default createNextApiHandler(noShowPolicyRouter);
