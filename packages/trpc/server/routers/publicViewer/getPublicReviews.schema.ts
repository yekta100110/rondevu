import { z } from "zod";

export const ZGetPublicReviewsInputSchema = z
  .object({
    username: z.string().trim().min(1).optional(),
    teamSlug: z.string().trim().min(1).optional(),
    staffUserId: z.number().int().positive().optional(),
  })
  .refine((data) => Boolean(data.username || data.teamSlug), {
    message: "Either username or teamSlug is required",
  });

export type TGetPublicReviewsInputSchema = z.infer<typeof ZGetPublicReviewsInputSchema>;
