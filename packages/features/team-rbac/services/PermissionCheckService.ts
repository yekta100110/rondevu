import prisma, { type PrismaClient } from "@rondevu/prisma";
import { MembershipRole } from "@rondevu/prisma/enums";
import type { TeamPermissions } from "../lib/permissions";
import { TeamPermissionService } from "./TeamPermissionService";

export interface PermissionCheckArgs {
  userId: number;
  teamId: number;
  permission: string;
  fallbackRoles?: MembershipRole[];
}

export interface GetTeamIdsWithPermissionArgs {
  userId: number;
  permission: string;
  fallbackRoles?: MembershipRole[];
}

function evaluateTeamPermission(
  access: { membershipRole: MembershipRole; permissions: TeamPermissions },
  permission: string,
  fallbackRoles?: MembershipRole[]
): boolean {
  if (permission === "eventType.read") {
    return true;
  }

  if (
    permission.startsWith("eventType.") ||
    permission.startsWith("team.") ||
    permission.startsWith("workflow.")
  ) {
    if (access.permissions.canManageTeam) return true;
    return fallbackRoles ? fallbackRoles.includes(access.membershipRole) : false;
  }

  if (
    permission === "booking.readTeamBookings" ||
    permission === "booking.readOrgBookings" ||
    permission === "booking.read"
  ) {
    if (access.permissions.canViewAllBookings) return true;
    return fallbackRoles ? fallbackRoles.includes(access.membershipRole) : false;
  }

  if (permission.startsWith("booking.")) {
    if (access.permissions.canManageAllBookings) return true;
    return fallbackRoles ? fallbackRoles.includes(access.membershipRole) : false;
  }

  if (fallbackRoles && fallbackRoles.length > 0) {
    return fallbackRoles.includes(access.membershipRole);
  }

  return access.membershipRole === MembershipRole.OWNER || access.membershipRole === MembershipRole.ADMIN;
}

export class PermissionCheckService {
  private readonly teamPermissionService: TeamPermissionService;

  constructor(prismaClient: PrismaClient = prisma) {
    this.teamPermissionService = new TeamPermissionService(prismaClient);
  }

  async checkPermission(args: PermissionCheckArgs): Promise<boolean> {
    const access = await this.teamPermissionService.resolveTeamAccessForUser(args.userId, args.teamId);
    if (!access) {
      return false;
    }

    return evaluateTeamPermission(access, args.permission, args.fallbackRoles);
  }

  async hasPermission(args: PermissionCheckArgs): Promise<boolean> {
    return this.checkPermission(args);
  }

  async getTeamIdsWithPermission(args: GetTeamIdsWithPermissionArgs): Promise<number[]> {
    const allAccess = await this.teamPermissionService.resolveAllTeamAccessForUser(args.userId);
    return allAccess
      .filter((access) => evaluateTeamPermission(access, args.permission, args.fallbackRoles))
      .map((access) => access.teamId);
  }
}
