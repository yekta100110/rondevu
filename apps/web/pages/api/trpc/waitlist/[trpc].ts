import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { waitlistRouter } from "@rondevu/trpc/server/routers/viewer/waitlist/_router";

export default createNextApiHandler(waitlistRouter);
