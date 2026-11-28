import { z } from "zod";

export const ZStatsInputSchema = z.object({
  range: z.enum(["7", "30", "90", "365"]).default("30"),
});

export type TStatsInputSchema = z.infer<typeof ZStatsInputSchema>;
