import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { paymentsRouter } from "@rondevu/trpc/server/routers/viewer/payments/_router";

export default createNextApiHandler(paymentsRouter);
