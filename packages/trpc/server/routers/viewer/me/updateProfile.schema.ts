import { FULL_NAME_LENGTH_MAX_LIMIT } from "@rondevu/lib/constants";
import { timeZoneSchema } from "@rondevu/lib/dayjs/timeZone.schema";
import { bookerLayouts, businessGalleryPhotosSchema, userMetadata } from "@rondevu/prisma/zod-utils";
import { z } from "zod";

export type TUpdateUserMetadataAllowedKeys = {
  sessionTimeout?: number;
  defaultBookerLayouts?: z.infer<typeof bookerLayouts>;
  galleryPhotos?: z.infer<typeof businessGalleryPhotosSchema>;
};

export const updateUserMetadataAllowedKeys: z.ZodType<TUpdateUserMetadataAllowedKeys> = z.object({
  sessionTimeout: z.number().optional(), // Minutes
  defaultBookerLayouts: bookerLayouts.optional(),
  galleryPhotos: businessGalleryPhotosSchema.optional(),
});

const safeBannerUrlSchema = z
  .string()
  .max(400_000)
  .refine(
    (val) =>
      val.startsWith("data:image/webp;base64,") ||
      val.startsWith("data:image/jpeg;base64,") ||
      val.startsWith("data:image/png;base64,") ||
      val.startsWith("https://") ||
      val.startsWith("/"),
    { message: "Invalid banner URL" }
  )
  .nullable();

const reviewModeSchema = z.enum(["PUBLIC_REVIEW", "INTERNAL_FEEDBACK"]);
const reviewScopeSchema = z.enum(["BUSINESS", "STAFF", "BOTH"]);

export type TUpdateProfileInputSchemaInput = {
  username?: string;
  name?: string;
  email?: string;
  bio?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  reviewMode?: "PUBLIC_REVIEW" | "INTERNAL_FEEDBACK";
  reviewScope?: "BUSINESS" | "STAFF" | "BOTH";
  reviewNotify?: boolean;
  timeZone?: string;
  weekStart?: string;
  hideBranding?: boolean;
  allowDynamicBooking?: boolean;
  allowSEOIndexing?: boolean;
  receiveMonthlyDigestEmail?: boolean;
  requiresBookerEmailVerification?: boolean;
  brandColor?: string;
  darkBrandColor?: string;
  theme?: string | null;
  appTheme?: string | null;
  completedOnboarding?: boolean;
  locale?: string;
  timeFormat?: number;
  metadata?: z.infer<typeof userMetadata>;
  travelSchedules?: {
    id?: number;
    timeZone: string;
    endDate?: Date;
    startDate: Date;
  }[];
  secondaryEmails?: {
    id: number;
    email: string;
    isDeleted?: boolean;
  }[];
};

export type TUpdateProfileInputSchema = {
  username?: string;
  name?: string;
  email?: string;
  bio?: string;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  reviewMode?: "PUBLIC_REVIEW" | "INTERNAL_FEEDBACK";
  reviewScope?: "BUSINESS" | "STAFF" | "BOTH";
  reviewNotify?: boolean;
  timeZone?: string;
  weekStart?: string;
  hideBranding?: boolean;
  allowDynamicBooking?: boolean;
  allowSEOIndexing?: boolean;
  receiveMonthlyDigestEmail?: boolean;
  requiresBookerEmailVerification?: boolean;
  brandColor?: string;
  darkBrandColor?: string;
  theme?: string | null;
  appTheme?: string | null;
  completedOnboarding?: boolean;
  locale?: string;
  timeFormat?: number;
  metadata?: z.infer<typeof userMetadata>;
  travelSchedules?: {
    id?: number;
    timeZone: string;
    endDate?: Date;
    startDate: Date;
  }[];
  secondaryEmails?: {
    id: number;
    email: string;
    isDeleted: boolean;
  }[];
};

export const ZUpdateProfileInputSchema: z.ZodType<
  TUpdateProfileInputSchema,
  z.ZodTypeDef,
  TUpdateProfileInputSchemaInput
> = z.object({
  username: z.string().optional(),
  name: z.string().max(FULL_NAME_LENGTH_MAX_LIMIT).optional(),
  email: z.string().optional(),
  bio: z.string().optional(),
  avatarUrl: z.string().nullable().optional(),
  bannerUrl: safeBannerUrlSchema.optional(),
  reviewMode: reviewModeSchema.optional(),
  reviewScope: reviewScopeSchema.optional(),
  reviewNotify: z.boolean().optional(),
  timeZone: timeZoneSchema.optional(),
  weekStart: z.string().optional(),
  hideBranding: z.boolean().optional(),
  allowDynamicBooking: z.boolean().optional(),
  allowSEOIndexing: z.boolean().optional(),
  receiveMonthlyDigestEmail: z.boolean().optional(),
  requiresBookerEmailVerification: z.boolean().optional(),
  brandColor: z.string().optional(),
  darkBrandColor: z.string().optional(),
  theme: z.string().optional().nullable(),
  appTheme: z.string().optional().nullable(),
  completedOnboarding: z.boolean().optional(),
  locale: z.string().optional(),
  timeFormat: z.number().optional(),
  metadata: userMetadata.optional(),
  travelSchedules: z
    .array(
      z.object({
        id: z.number().optional(),
        timeZone: timeZoneSchema,
        endDate: z.date().optional(),
        startDate: z.date(),
      })
    )
    .optional(),
  secondaryEmails: z
    .array(
      z.object({
        id: z.number(),
        email: z.string(),
        isDeleted: z.boolean().default(false),
      })
    )
    .optional(),
});
