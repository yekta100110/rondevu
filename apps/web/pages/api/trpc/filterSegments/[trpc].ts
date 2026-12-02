import { createNextApiHandler } from "@rondevu/trpc/server/createNextApiHandler";
import { filterSegmentsRouter } from "@rondevu/trpc/server/routers/viewer/filterSegments/_router";

export default createNextApiHandler(filterSegmentsRouter);
