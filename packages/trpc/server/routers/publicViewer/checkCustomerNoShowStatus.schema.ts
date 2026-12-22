import { z } from "zod";

export const ZCheckCustomerNoShowStatusInputSchema = z.object({
  eventTypeId: z.number().int().positive(),
  email: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
});

export type TCheckCustomerNoShowStatusInputSchema = z.infer<typeof ZCheckCustomerNoShowStatusInputSchema>;
