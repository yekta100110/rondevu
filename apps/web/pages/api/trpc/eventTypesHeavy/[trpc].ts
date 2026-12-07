import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { eventTypesRouter } from "@rondevu/trpc/server/routers/viewer/eventTypes/heavy/_router";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "4mb",
    },
  },
};

export default createNextApiHandler(eventTypesRouter);
