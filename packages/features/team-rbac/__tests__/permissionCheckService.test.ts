import { MembershipRole } from "@rondevu/prisma/enums";
import { describe, expect, it, vi } from "vitest";
import { PermissionCheckService } from "../services/PermissionCheckService";

function createMockPrisma(
  memberships: Array<{
    teamId: number;
    role: MembershipRole;
    teamName?: string;
    metadata?: Record<string, unknown> | null;
  }>
) {
  return {
    membership: {
      findMany: vi.fn().mockResolvedValue(
        memberships.map((m) => ({
          teamId: m.teamId,
          role: m.role,
          team: {
            id: m.teamId,
            name: m.teamName ?? `Team ${m.teamId}`,
            metadata: m.metadata ?? null,
            eventTypes: [],
            members: [],
          },
        }))
      ),
    },
  } as unknown as ConstructorParameters<typeof PermissionCheckService>[0];
}

describe("PermissionCheckService", () => {
  it("denies non-members from creating or deleting event types on another team", async () => {
    const prisma = createMockPrisma([{ teamId: 10, role: MembershipRole.OWNER }]);
    const service = new PermissionCheckService(prisma);

    const canCreate = await service.checkPermission({
      userId: 1,
      teamId: 99,
      permission: "eventType.create",
      fallbackRoles: [MembershipRole.OWNER, MembershipRole.ADMIN],
    });
    const canDelete = await service.checkPermission({
      userId: 1,
      teamId: 99,
      permission: "eventType.delete",
      fallbackRoles: [MembershipRole.OWNER, MembershipRole.ADMIN],
    });

    expect(canCreate).toBe(false);
    expect(canDelete).toBe(false);
  });

  it("allows OWNER and ADMIN to manage team event types", async () => {
    const prisma = createMockPrisma([
      { teamId: 10, role: MembershipRole.OWNER },
      { teamId: 20, role: MembershipRole.ADMIN },
    ]);
    const service = new PermissionCheckService(prisma);

    expect(
      await service.checkPermission({
        userId: 1,
        teamId: 10,
        permission: "eventType.create",
        fallbackRoles: [MembershipRole.OWNER, MembershipRole.ADMIN],
      })
    ).toBe(true);

    expect(
      await service.checkPermission({
        userId: 1,
        teamId: 20,
        permission: "eventType.delete",
        fallbackRoles: [MembershipRole.OWNER, MembershipRole.ADMIN],
      })
    ).toBe(true);
  });

  it("allows regular MEMBER to read event types but denies create/delete", async () => {
    const prisma = createMockPrisma([{ teamId: 10, role: MembershipRole.MEMBER }]);
    const service = new PermissionCheckService(prisma);

    expect(
      await service.checkPermission({
        userId: 2,
        teamId: 10,
        permission: "eventType.read",
        fallbackRoles: [MembershipRole.OWNER, MembershipRole.ADMIN, MembershipRole.MEMBER],
      })
    ).toBe(true);

    expect(
      await service.checkPermission({
        userId: 2,
        teamId: 10,
        permission: "eventType.delete",
        fallbackRoles: [MembershipRole.OWNER, MembershipRole.ADMIN],
      })
    ).toBe(false);
  });

  it("returns only authorized team IDs for getTeamIdsWithPermission", async () => {
    const prisma = createMockPrisma([
      { teamId: 10, role: MembershipRole.OWNER },
      { teamId: 20, role: MembershipRole.MEMBER },
    ]);
    const service = new PermissionCheckService(prisma);

    const manageTeamIds = await service.getTeamIdsWithPermission({
      userId: 1,
      permission: "eventType.create",
      fallbackRoles: [MembershipRole.OWNER, MembershipRole.ADMIN],
    });

    expect(manageTeamIds).toEqual([10]);
  });
});
