import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { meRouter } from "@rondevu/trpc/server/routers/viewer/me/_router";

export const config = {
  api: {
    bodyParser: {
      sizeLimit: "4mb",
    },
  },
};

export default createNextApiHandler(meRouter);
