import { describe, expect, it } from "vitest";
import {
  DEFAULT_ROLE_PERMISSIONS,
  readTeamRbacMetadata,
  resolveStaffRole,
  resolveTeamPermissions,
  writeTeamRbacMetadata,
} from "../lib/permissions";

describe("team-rbac permissions", () => {
  it("resolves OWNER with full permissions even if overrides try to restrict", () => {
    const res = resolveTeamPermissions({
      membershipRole: "OWNER",
      staffRole: "STAFF",
      overrides: { canViewFinance: false, canManageTeam: false },
    });
    expect(res.role).toBe("OWNER");
    expect(res.permissions.canViewFinance).toBe(true);
    expect(res.permissions.canManageTeam).toBe(true);
    expect(res.permissions.canManageOwnAvailability).toBe(true);
  });

  it("resolves STAFF defaults with strict data privacy (no finance, no team stats, no all-bookings)", () => {
    const res = resolveTeamPermissions({ membershipRole: "MEMBER" });
    expect(res.role).toBe("STAFF");
    expect(res.permissions).toEqual(DEFAULT_ROLE_PERMISSIONS.STAFF);
    expect(res.permissions.canViewFinance).toBe(false);
    expect(res.permissions.canManageFinance).toBe(false);
    expect(res.permissions.canViewAllBookings).toBe(false);
    expect(res.permissions.canViewTeamStats).toBe(false);
    expect(res.permissions.canMarkNoShowOrDebt).toBe(false);
    expect(res.permissions.canManageTeam).toBe(false);
    expect(res.permissions.canManageOwnAvailability).toBe(true);
  });

  it("resolves ASSISTANT defaults with operational booking/no-show access but finance hidden by default", () => {
    const res = resolveTeamPermissions({
      membershipRole: "MEMBER",
      staffRole: "ASSISTANT",
    });
    expect(res.role).toBe("ASSISTANT");
    expect(res.permissions.canViewAllBookings).toBe(true);
    expect(res.permissions.canManageAllBookings).toBe(true);
    expect(res.permissions.canMarkNoShowOrDebt).toBe(true);
    expect(res.permissions.canViewTeamStats).toBe(true);
    expect(res.permissions.canViewFinance).toBe(false);
    expect(res.permissions.canManageFinance).toBe(false);
    expect(res.permissions.canManageTeam).toBe(false);
  });

  it("applies per-user granular overrides and preserves invariants", () => {
    const staffNoAvail = resolveTeamPermissions({
      membershipRole: "MEMBER",
      overrides: { canManageOwnAvailability: false },
    });
    expect(staffNoAvail.permissions.canManageOwnAvailability).toBe(false);

    const assistantWithFinanceManage = resolveTeamPermissions({
      membershipRole: "MEMBER",
      staffRole: "ASSISTANT",
      overrides: { canManageFinance: true },
    });
    expect(assistantWithFinanceManage.permissions.canManageFinance).toBe(true);
    expect(assistantWithFinanceManage.permissions.canViewFinance).toBe(true);
  });

  it("preserves existing Team.metadata keys when reading and writing RBAC metadata", () => {
    const original = {
      someLegacyKey: "keep-me",
      rondevuTeam: {
        bookingOrder: "staff",
        staffTitles: { "12": "Uzman" },
      },
    };
    const updated = writeTeamRbacMetadata(original, {
      staffRoles: { "12": "ASSISTANT" },
      staffPermissionOverrides: { "12": { canViewFinance: true } },
    });
    expect((updated as Record<string, unknown>).someLegacyKey).toBe("keep-me");
    const teamSection = (updated as Record<string, Record<string, unknown>>).rondevuTeam;
    expect(teamSection.bookingOrder).toBe("staff");
    expect(teamSection.staffTitles).toEqual({ "12": "Uzman" });

    const parsed = readTeamRbacMetadata(updated);
    expect(parsed.staffRoles["12"]).toBe("ASSISTANT");
    expect(parsed.staffPermissionOverrides["12"]).toEqual({ canViewFinance: true });
    expect(resolveStaffRole("MEMBER", parsed.staffRoles["12"])).toBe("ASSISTANT");
  });
});
