import { z } from "zod";

import { BOOKING_ORDERS } from "@rondevu/features/teams/lib/teamSettings";
import { workingHoursSchema } from "@rondevu/features/teams/lib/workingHours";

export const ZTeamGetSchema = z
  .object({
    teamId: z.number().int().positive().optional(),
  })
  .optional();

export const ZTeamCreateSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(48),
  bookingOrder: z.enum(BOOKING_ORDERS).optional(),
});

export const ZTeamUpdateSchema = z.object({
  teamId: z.number().int().positive(),
  name: z.string().trim().min(2).max(80).optional(),
  slug: z.string().trim().min(2).max(48).optional(),
  bio: z.string().max(400).nullable().optional(),
  logo: z.string().nullable().optional(),
  bookingOrder: z.enum(BOOKING_ORDERS).optional(),
});

export const ZAddManagedStaffSchema = z.object({
  teamId: z.number().int().positive(),
  name: z.string().trim().min(2).max(80),
  title: z.string().trim().max(80).optional(),
  avatar: z.string().nullable().optional(),
  workingHours: workingHoursSchema.optional(),
  eventTypeIds: z.array(z.number().int().positive()).optional(),
});

export const ZUpdateStaffSchema = z.object({
  teamId: z.number().int().positive(),
  staffId: z.number().int().positive(),
  name: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().max(80).nullable().optional(),
  avatar: z.string().nullable().optional(),
  workingHours: workingHoursSchema.optional(),
  role: z.enum(["ADMIN", "MEMBER"]).optional(),
});

export const ZRemoveStaffSchema = z.object({
  teamId: z.number().int().positive(),
  staffId: z.number().int().positive(),
});

export const ZInviteMemberSchema = z.object({
  teamId: z.number().int().positive(),
  email: z.string().trim().email(),
  name: z.string().trim().max(80).optional(),
  role: z.enum(["ADMIN", "MEMBER"]).optional(),
});

export const ZAcceptInviteSchema = z.object({
  teamId: z.number().int().positive(),
});

export const ZConvertStaffToInviteSchema = z.object({
  teamId: z.number().int().positive(),
  staffId: z.number().int().positive(),
  email: z.string().trim().email(),
});

export const ZSetStaffServicesSchema = z.object({
  teamId: z.number().int().positive(),
  staffId: z.number().int().positive(),
  eventTypeIds: z.array(z.number().int().positive()),
});

export const ZCreateTeamServiceSchema = z.object({
  teamId: z.number().int().positive(),
  title: z.string().trim().min(1).max(120),
  length: z.number().int().min(5).max(720),
  description: z.string().max(1000).nullable().optional(),
  price: z.number().min(0).max(1_000_000).nullable().optional(),
  staffIds: z.array(z.number().int().positive()),
});

export const ZUpdateTeamServiceSchema = z.object({
  teamId: z.number().int().positive(),
  eventTypeId: z.number().int().positive(),
  title: z.string().trim().min(1).max(120).optional(),
  length: z.number().int().min(5).max(720).optional(),
  description: z.string().max(1000).nullable().optional(),
  price: z.number().min(0).max(1_000_000).nullable().optional(),
  hidden: z.boolean().optional(),
});

export const ZDeleteTeamServiceSchema = z.object({
  teamId: z.number().int().positive(),
  eventTypeId: z.number().int().positive(),
});
