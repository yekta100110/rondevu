import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { voiceConfirmationRouter } from "@rondevu/trpc/server/routers/viewer/voiceConfirmation/_router";

export default createNextApiHandler(voiceConfirmationRouter);
