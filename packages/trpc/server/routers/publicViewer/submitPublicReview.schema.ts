import { z } from "zod";

export const ZSubmitPublicReviewInputSchema = z
  .object({
    username: z.string().trim().min(1).optional(),
    teamSlug: z.string().trim().min(1).optional(),
    bookingUid: z.string().trim().min(1).optional(),
    staffUserId: z.number().int().positive().optional(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(1000).optional(),
    customerName: z.string().trim().min(2).max(120),
    customerEmail: z.string().trim().email().optional().or(z.literal("")),
    customerPhone: z.string().trim().max(32).optional(),
    serviceTitle: z.string().trim().max(120).optional(),
  })
  .refine(
    (data) =>
      Boolean(data.bookingUid || (data.customerPhone && data.customerPhone.replace(/\D/g, "").length >= 10)),
    {
      message: "Randevu kodu veya telefon numarası gereklidir.",
    }
  );

export type TSubmitPublicReviewInputSchema = z.infer<typeof ZSubmitPublicReviewInputSchema>;
