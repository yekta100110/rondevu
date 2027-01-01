import { z } from "zod";

export const ZSubmitPublicReviewInputSchema = z.object({
  reviewToken: z.string().trim().min(10, "Geçersiz değerlendirme bağlantısı."),
  staffUserId: z.number().int().positive().optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
  customerName: z.string().trim().min(2).max(120).optional(),
});

export type TSubmitPublicReviewInputSchema = z.infer<typeof ZSubmitPublicReviewInputSchema>;
