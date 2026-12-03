import type { Prisma } from "@rondevu/prisma/client";
import { z } from "zod";

export const TEAM_STAFF_ROLES = ["OWNER", "ADMIN", "ASSISTANT", "STAFF"] as const;
export type TeamStaffRole = (typeof TEAM_STAFF_ROLES)[number];

/** Assignable non-owner roles in team management. */
export const ASSIGNABLE_STAFF_ROLES = ["ADMIN", "ASSISTANT", "STAFF"] as const;
export type AssignableStaffRole = (typeof ASSIGNABLE_STAFF_ROLES)[number];

export const TEAM_PERMISSION_KEYS = [
  "canManageOwnAvailability",
  "canViewAllBookings",
  "canManageAllBookings",
  "canViewFinance",
  "canManageFinance",
  "canManageTeam",
  "canMarkNoShowOrDebt",
  "canViewTeamStats",
] as const;

export type TeamPermissionKey = (typeof TEAM_PERMISSION_KEYS)[number];
export type TeamPermissions = Record<TeamPermissionKey, boolean>;
export type TeamPermissionOverrides = Partial<TeamPermissions>;

export const teamStaffRoleSchema = z.enum(TEAM_STAFF_ROLES);
export const assignableStaffRoleSchema = z.enum(ASSIGNABLE_STAFF_ROLES);

export const teamPermissionOverridesSchema = z
  .object({
    canManageOwnAvailability: z.boolean().optional(),
    canViewAllBookings: z.boolean().optional(),
    canManageAllBookings: z.boolean().optional(),
    canViewFinance: z.boolean().optional(),
    canManageFinance: z.boolean().optional(),
    canManageTeam: z.boolean().optional(),
    canMarkNoShowOrDebt: z.boolean().optional(),
    canViewTeamStats: z.boolean().optional(),
  })
  .strict();

export const FULL_TEAM_PERMISSIONS: Readonly<TeamPermissions> = Object.freeze({
  canManageOwnAvailability: true,
  canViewAllBookings: true,
  canManageAllBookings: true,
  canViewFinance: true,
  canManageFinance: true,
  canManageTeam: true,
  canMarkNoShowOrDebt: true,
  canViewTeamStats: true,
});

export const DEFAULT_ROLE_PERMISSIONS: Readonly<Record<TeamStaffRole, Readonly<TeamPermissions>>> =
  Object.freeze({
    OWNER: FULL_TEAM_PERMISSIONS,
    ADMIN: FULL_TEAM_PERMISSIONS,
    ASSISTANT: Object.freeze({
      canManageOwnAvailability: true,
      canViewAllBookings: true,
      canManageAllBookings: true,
      canViewFinance: false,
      canManageFinance: false,
      canManageTeam: false,
      canMarkNoShowOrDebt: true,
      canViewTeamStats: true,
    }),
    STAFF: Object.freeze({
      canManageOwnAvailability: true,
      canViewAllBookings: false,
      canManageAllBookings: false,
      canViewFinance: false,
      canManageFinance: false,
      canManageTeam: false,
      canMarkNoShowOrDebt: false,
      canViewTeamStats: false,
    }),
  });

export function resolveStaffRole(
  membershipRole: "OWNER" | "ADMIN" | "MEMBER",
  metadataRole?: TeamStaffRole | null
): TeamStaffRole {
  if (membershipRole === "OWNER") return "OWNER";
  if (membershipRole === "ADMIN") return "ADMIN";
  if (metadataRole === "ASSISTANT") return "ASSISTANT";
  return "STAFF";
}

export function toMembershipRole(staffRole: AssignableStaffRole | "ADMIN" | "MEMBER"): "ADMIN" | "MEMBER" {
  return staffRole === "ADMIN" ? "ADMIN" : "MEMBER";
}

export function resolveTeamPermissions(input: {
  membershipRole: "OWNER" | "ADMIN" | "MEMBER";
  staffRole?: TeamStaffRole | null;
  overrides?: TeamPermissionOverrides | null;
}): { role: TeamStaffRole; permissions: TeamPermissions } {
  const role = resolveStaffRole(input.membershipRole, input.staffRole);
  if (role === "OWNER") {
    return { role, permissions: { ...FULL_TEAM_PERMISSIONS } };
  }

  const defaults = DEFAULT_ROLE_PERMISSIONS[role];
  const overrides = input.overrides ?? {};
  const permissions: TeamPermissions = {
    canManageOwnAvailability: overrides.canManageOwnAvailability ?? defaults.canManageOwnAvailability,
    canViewAllBookings: overrides.canViewAllBookings ?? defaults.canViewAllBookings,
    canManageAllBookings: overrides.canManageAllBookings ?? defaults.canManageAllBookings,
    canViewFinance: overrides.canViewFinance ?? defaults.canViewFinance,
    canManageFinance: overrides.canManageFinance ?? defaults.canManageFinance,
    canManageTeam: overrides.canManageTeam ?? defaults.canManageTeam,
    canMarkNoShowOrDebt: overrides.canMarkNoShowOrDebt ?? defaults.canMarkNoShowOrDebt,
    canViewTeamStats: overrides.canViewTeamStats ?? defaults.canViewTeamStats,
  };

  if (permissions.canManageFinance) {
    permissions.canViewFinance = true;
  }
  if (permissions.canManageAllBookings) {
    permissions.canViewAllBookings = true;
  }

  return { role, permissions };
}

export function sanitizePermissionOverrides(
  overrides: TeamPermissionOverrides | null | undefined
): TeamPermissionOverrides {
  if (!overrides) return {};
  const result: TeamPermissionOverrides = {};
  for (const key of TEAM_PERMISSION_KEYS) {
    const val = overrides[key];
    if (typeof val === "boolean") {
      result[key] = val;
    }
  }
  return result;
}

const TEAM_SETTINGS_KEY = "rondevuTeam";

const rbacMetadataSchema = z.object({
  staffRoles: z.record(z.string(), teamStaffRoleSchema).catch({}),
  staffPermissionOverrides: z.record(z.string(), teamPermissionOverridesSchema).catch({}),
});

export type TeamRbacMetadata = {
  staffRoles: Record<string, TeamStaffRole>;
  staffPermissionOverrides: Record<string, TeamPermissionOverrides>;
};

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function readTeamRbacMetadata(teamMetadata: unknown): TeamRbacMetadata {
  const container = asRecord(asRecord(teamMetadata)[TEAM_SETTINGS_KEY]);
  const parsed = rbacMetadataSchema.safeParse(container);
  return parsed.success ? parsed.data : { staffRoles: {}, staffPermissionOverrides: {} };
}

export function writeTeamRbacMetadata(
  teamMetadata: unknown,
  patch: Partial<TeamRbacMetadata>
): Prisma.InputJsonObject {
  const existingRoot = asRecord(teamMetadata) as Prisma.InputJsonObject;
  const existingTeamSection = asRecord(existingRoot[TEAM_SETTINGS_KEY]);
  const currentRbac = readTeamRbacMetadata(teamMetadata);
  const nextRbac: TeamRbacMetadata = {
    staffRoles: patch.staffRoles ?? currentRbac.staffRoles,
    staffPermissionOverrides: patch.staffPermissionOverrides ?? currentRbac.staffPermissionOverrides,
  };
  return {
    ...existingRoot,
    [TEAM_SETTINGS_KEY]: {
      ...existingTeamSection,
      staffRoles: nextRbac.staffRoles,
      staffPermissionOverrides: nextRbac.staffPermissionOverrides,
    } as Prisma.InputJsonObject,
  };
}
