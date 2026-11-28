import type { Prisma } from "@rondevu/prisma/client";
import { z } from "zod";

export const BOOKING_ORDERS = ["staff", "service"] as const;
export type BookingOrder = (typeof BOOKING_ORDERS)[number];

/**
 * Team.metadata is shared with legacy readers that parse it through `teamMetadataSchema` (which strips
 * unknown keys), so rOndevu's own team settings live under one namespaced key and are read leniently.
 */
export const TEAM_SETTINGS_KEY = "rondevuTeam";

const teamSettingsSchema = z.object({
  bookingOrder: z.enum(BOOKING_ORDERS).catch("service"),
  staffTitles: z.record(z.string(), z.string().max(80)).catch({}),
});

export type TeamSettings = z.infer<typeof teamSettingsSchema>;

const DEFAULT_SETTINGS: TeamSettings = { bookingOrder: "service", staffTitles: {} };

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function readTeamSettings(metadata: unknown): TeamSettings {
  const raw = asRecord(metadata)[TEAM_SETTINGS_KEY];
  if (!raw) return { ...DEFAULT_SETTINGS, staffTitles: {} };
  const parsed = teamSettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...asRecord(raw) });
  return parsed.success ? parsed.data : { ...DEFAULT_SETTINGS, staffTitles: {} };
}

/** Returns a new metadata object; every other key on Team.metadata is preserved. */
export function writeTeamSettings(metadata: unknown, patch: Partial<TeamSettings>): Prisma.InputJsonObject {
  const current = readTeamSettings(metadata);
  // Team.metadata came from the database, so every existing value is already JSON.
  const existing = asRecord(metadata) as Prisma.InputJsonObject;
  const next: TeamSettings = { ...current, ...patch };
  return { ...existing, [TEAM_SETTINGS_KEY]: { bookingOrder: next.bookingOrder, staffTitles: next.staffTitles } };
}
