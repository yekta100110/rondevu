import type { BookingFieldLike } from "@rondevu/lib/isPhoneConfirmationEvent";
import { isPhoneConfirmationEvent } from "@rondevu/lib/isPhoneConfirmationEvent";
import type { Prisma } from "@rondevu/prisma/client";
import { z } from "zod";

export const TEAM_BOOKING_CONFIG_KEY = "rondevuTeamBooking";

export type ConfirmationChannel = "phone" | "email";

const teamBookingConfigSchema = z.object({
  allowAnyStaff: z.boolean().catch(true),
});

export type TeamBookingConfig = z.infer<typeof teamBookingConfigSchema>;

const DEFAULT_TEAM_BOOKING_CONFIG: TeamBookingConfig = {
  allowAnyStaff: true,
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function readTeamBookingConfig(metadata: unknown): TeamBookingConfig {
  const root = asRecord(metadata);
  const raw = root[TEAM_BOOKING_CONFIG_KEY];
  if (raw) {
    const parsed = teamBookingConfigSchema.safeParse({
      ...DEFAULT_TEAM_BOOKING_CONFIG,
      ...asRecord(raw),
    });
    if (parsed.success) return parsed.data;
  }

  // Fallback for legacy/shared metadata if allowAnyStaff was stored under rondevuTeam
  const legacyRaw = asRecord(root.rondevuTeam);
  if (typeof legacyRaw.allowAnyStaff === "boolean") {
    return { allowAnyStaff: legacyRaw.allowAnyStaff };
  }

  return { ...DEFAULT_TEAM_BOOKING_CONFIG };
}

/**
 * Preserves every existing key on Team.metadata (including `rondevuTeam`) while
 * writing `rondevuTeamBooking` under its own namespace so sibling writers never clobber it.
 */
export function writeTeamBookingConfig(
  metadata: unknown,
  patch: Partial<TeamBookingConfig>
): Prisma.InputJsonObject {
  const current = readTeamBookingConfig(metadata);
  const existing = asRecord(metadata) as Prisma.InputJsonObject;
  const next: TeamBookingConfig = { ...current, ...patch };
  return {
    ...existing,
    [TEAM_BOOKING_CONFIG_KEY]: {
      allowAnyStaff: next.allowAnyStaff,
    },
  };
}

/**
 * Resolves whether a service uses "phone" or "email" as its primary confirmation channel.
 * Prioritizes explicit `metadata.confirmationOption` set in event type settings,
 * then falls back to `isPhoneConfirmationEvent` inspection of bookingFields.
 */
export function resolveServiceConfirmationChannel(
  bookingFields: unknown,
  metadata: unknown
): ConfirmationChannel {
  const meta = asRecord(metadata);
  const explicit =
    (typeof meta.confirmationOption === "string" ? meta.confirmationOption : undefined) ||
    (typeof meta.verificationOption === "string" ? meta.verificationOption : undefined) ||
    (typeof meta.confirmationType === "string" ? meta.confirmationType : undefined);

  if (explicit === "phone" || meta.requiresPhoneVerification === true) {
    return "phone";
  }
  if (explicit === "email") {
    return "email";
  }

  const fields = Array.isArray(bookingFields) ? (bookingFields as BookingFieldLike[]) : null;
  return isPhoneConfirmationEvent(fields, meta) ? "phone" : "email";
}
