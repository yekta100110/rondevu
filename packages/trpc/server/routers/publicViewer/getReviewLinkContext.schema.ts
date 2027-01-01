import { z } from "zod";

export const ZGetReviewLinkContextInputSchema = z.object({
  reviewToken: z.string().trim().min(1),
});

export type TGetReviewLinkContextInputSchema = z.infer<typeof ZGetReviewLinkContextInputSchema>;
