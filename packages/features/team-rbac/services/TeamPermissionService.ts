import { ErrorWithCode } from "@rondevu/lib/errors";
import type { WorkspacePreference } from "@rondevu/lib/workspace";
import type { PrismaClient } from "@rondevu/prisma";
import { MembershipRole } from "@rondevu/prisma/enums";
import {
  type AssignableStaffRole,
  FULL_TEAM_PERMISSIONS,
  readTeamRbacMetadata,
  resolveTeamPermissions,
  sanitizePermissionOverrides,
  type TeamPermissionKey,
  type TeamPermissionOverrides,
  type TeamPermissions,
  type TeamStaffRole,
  toMembershipRole,
  writeTeamRbacMetadata,
} from "../lib/permissions";

export interface ResolvedTeamAccess {
  teamId: number;
  teamName: string;
  teamOwnerId: number | null;
  membershipRole: MembershipRole;
  staffRole: TeamStaffRole;
  permissions: TeamPermissions;
  permissionOverrides: TeamPermissionOverrides;
  eventTypeIds: number[];
}

export interface ActiveWorkspaceAccess {
  mode: "personal" | "team";
  team: ResolvedTeamAccess | null;
  permissions: TeamPermissions;
}

export class TeamPermissionService {
  constructor(private readonly prismaClient: PrismaClient) {}

  async resolveAllTeamAccessForUser(userId: number): Promise<ResolvedTeamAccess[]> {
    const memberships = await this.prismaClient.membership.findMany({
      where: {
        userId,
        accepted: true,
        team: { isOrganization: false },
      },
      orderBy: { id: "asc" },
      select: {
        teamId: true,
        role: true,
        team: {
          select: {
            id: true,
            name: true,
            metadata: true,
            eventTypes: { select: { id: true } },
            members: {
              where: { role: MembershipRole.OWNER, accepted: true },
              orderBy: { id: "asc" },
              take: 1,
              select: { userId: true },
            },
          },
        },
      },
    });

    return memberships.map((m) => {
      const rbac = readTeamRbacMetadata(m.team.metadata);
      const userKey = String(userId);
      const overrides = sanitizePermissionOverrides(rbac.staffPermissionOverrides[userKey]);
      const resolved = resolveTeamPermissions({
        membershipRole: m.role,
        staffRole: rbac.staffRoles[userKey],
        overrides,
      });
      return {
        teamId: m.team.id,
        teamName: m.team.name,
        teamOwnerId: m.team.members[0]?.userId ?? null,
        membershipRole: m.role,
        staffRole: resolved.role,
        permissions: resolved.permissions,
        permissionOverrides: overrides,
        eventTypeIds: m.team.eventTypes.map((et) => et.id),
      };
    });
  }

  async resolveTeamAccessForUser(userId: number, teamId: number): Promise<ResolvedTeamAccess | null> {
    const all = await this.resolveAllTeamAccessForUser(userId);
    return all.find((t) => t.teamId === teamId) ?? null;
  }

  async getTeamIdsWithPermission(userId: number, permission: TeamPermissionKey): Promise<number[]> {
    const all = await this.resolveAllTeamAccessForUser(userId);
    return all.filter((t) => t.permissions[permission]).map((t) => t.teamId);
  }

  async resolveActiveWorkspaceAccess(
    userId: number,
    workspacePref?: WorkspacePreference | null
  ): Promise<ActiveWorkspaceAccess> {
    if (workspacePref?.mode === "personal") {
      return {
        mode: "personal",
        team: null,
        permissions: { ...FULL_TEAM_PERMISSIONS },
      };
    }

    const all = await this.resolveAllTeamAccessForUser(userId);
    if (all.length === 0) {
      return {
        mode: "personal",
        team: null,
        permissions: { ...FULL_TEAM_PERMISSIONS },
      };
    }

    const active =
      workspacePref?.mode === "team"
        ? (all.find((t) => t.teamId === workspacePref.teamId) ?? all[0])
        : all[0];

    return {
      mode: "team",
      team: active,
      permissions: active.permissions,
    };
  }

  async assertTeamPermission(
    userId: number,
    teamId: number,
    permission: TeamPermissionKey
  ): Promise<ResolvedTeamAccess> {
    const access = await this.resolveTeamAccessForUser(userId, teamId);
    if (!access || !access.permissions[permission]) {
      throw ErrorWithCode.Factory.Forbidden("team_permission_forbidden");
    }
    return access;
  }

  async canManageOwnAvailability(
    userId: number,
    workspacePref?: WorkspacePreference | null
  ): Promise<boolean> {
    const access = await this.resolveActiveWorkspaceAccess(userId, workspacePref);
    return access.permissions.canManageOwnAvailability;
  }

  async getTeamMembersRbacMap(teamId: number): Promise<
    Map<
      number,
      {
        staffRole: TeamStaffRole;
        permissions: TeamPermissions;
        permissionOverrides: TeamPermissionOverrides;
      }
    >
  > {
    const team = await this.prismaClient.team.findUnique({
      where: { id: teamId },
      select: {
        metadata: true,
        members: {
          select: { userId: true, role: true },
        },
      },
    });
    const map = new Map<
      number,
      {
        staffRole: TeamStaffRole;
        permissions: TeamPermissions;
        permissionOverrides: TeamPermissionOverrides;
      }
    >();
    if (!team) return map;

    const rbac = readTeamRbacMetadata(team.metadata);
    for (const member of team.members) {
      const key = String(member.userId);
      const overrides = sanitizePermissionOverrides(rbac.staffPermissionOverrides[key]);
      const resolved = resolveTeamPermissions({
        membershipRole: member.role,
        staffRole: rbac.staffRoles[key],
        overrides,
      });
      map.set(member.userId, {
        staffRole: resolved.role,
        permissions: resolved.permissions,
        permissionOverrides: overrides,
      });
    }
    return map;
  }

  async setMemberRoleAndPermissions(
    actorId: number,
    input: {
      teamId: number;
      staffId: number;
      staffRole?: AssignableStaffRole;
      permissionOverrides?: TeamPermissionOverrides | null;
    }
  ): Promise<{
    staffId: number;
    staffRole: TeamStaffRole;
    permissions: TeamPermissions;
    permissionOverrides: TeamPermissionOverrides;
  }> {
    const actorAccess = await this.assertTeamPermission(actorId, input.teamId, "canManageTeam");

    const team = await this.prismaClient.team.findUnique({
      where: { id: input.teamId },
      select: {
        id: true,
        metadata: true,
        members: {
          where: { userId: input.staffId },
          take: 1,
          select: { id: true, userId: true, role: true },
        },
      },
    });
    if (!team) throw ErrorWithCode.Factory.NotFound("team_not_found");

    const target = team.members[0];
    if (!target) throw ErrorWithCode.Factory.NotFound("team_staff_not_found");
    if (target.role === MembershipRole.OWNER) {
      throw ErrorWithCode.Factory.Forbidden("team_role_forbidden");
    }

    // Only OWNER can promote to or demote from ADMIN.
    if (
      input.staffRole !== undefined &&
      (input.staffRole === "ADMIN" || target.role === MembershipRole.ADMIN) &&
      actorAccess.membershipRole !== MembershipRole.OWNER
    ) {
      throw ErrorWithCode.Factory.Forbidden("team_role_forbidden");
    }

    const rbac = readTeamRbacMetadata(team.metadata);
    const key = String(input.staffId);
    const nextStaffRoles = { ...rbac.staffRoles };
    const nextOverridesMap = { ...rbac.staffPermissionOverrides };

    let nextMembershipRole = target.role;
    if (input.staffRole !== undefined) {
      nextMembershipRole = toMembershipRole(input.staffRole);
      if (input.staffRole === "ASSISTANT") {
        nextStaffRoles[key] = "ASSISTANT";
      } else if (input.staffRole === "ADMIN") {
        nextStaffRoles[key] = "ADMIN";
      } else {
        nextStaffRoles[key] = "STAFF";
      }
      if (nextMembershipRole !== target.role) {
        await this.prismaClient.membership.update({
          where: { userId_teamId: { userId: input.staffId, teamId: input.teamId } },
          data: { role: nextMembershipRole },
          select: { id: true },
        });
      }
    }

    if (input.permissionOverrides !== undefined) {
      if (input.permissionOverrides === null) {
        delete nextOverridesMap[key];
      } else {
        const sanitized = sanitizePermissionOverrides(input.permissionOverrides);
        if (Object.keys(sanitized).length === 0) {
          delete nextOverridesMap[key];
        } else {
          nextOverridesMap[key] = sanitized;
        }
      }
    }

    const nextMetadata = writeTeamRbacMetadata(team.metadata, {
      staffRoles: nextStaffRoles,
      staffPermissionOverrides: nextOverridesMap,
    });
    await this.prismaClient.team.update({
      where: { id: input.teamId },
      data: { metadata: nextMetadata },
      select: { id: true },
    });

    const finalOverrides = sanitizePermissionOverrides(nextOverridesMap[key]);
    const resolved = resolveTeamPermissions({
      membershipRole: nextMembershipRole,
      staffRole: nextStaffRoles[key],
      overrides: finalOverrides,
    });

    return {
      staffId: input.staffId,
      staffRole: resolved.role,
      permissions: resolved.permissions,
      permissionOverrides: finalOverrides,
    };
  }
}
