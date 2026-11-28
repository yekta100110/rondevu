import { beforeEach, describe, expect, it, vi } from "vitest";

import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";

import { isManagedStaffEmail, isManagedStaffUser, listManagedStaffEmails } from "../lib/managedStaff";
import { resolveManagedStaffRecipients } from "../lib/resolveManagedStaffRecipients";
import { readTeamSettings, writeTeamSettings } from "../lib/teamSettings";
import { fromAvailabilityRows, toAvailabilityRows } from "../lib/workingHours";
import type { TeamRepository } from "../repositories/TeamRepository";
import type { TeamEffects } from "../services/TeamService";
import { TeamService } from "../services/TeamService";

vi.mock("@rondevu/prisma", () => ({ default: {}, prisma: {} }));

const TEAM_A = 10;
const TEAM_B = 20;
const OWNER = 1;
const ADMIN = 2;
const MEMBER = 3;
const STRANGER = 99;
const MANAGED = 50;
const MANAGED_EMAIL = "staff-x@staff.rondevu.invalid";

type Role = "OWNER" | "ADMIN" | "MEMBER";
const memberships: Record<string, { id: number; role: Role; accepted: boolean }> = {
  [`${TEAM_A}:${OWNER}`]: { id: 1, role: "OWNER", accepted: true },
  [`${TEAM_A}:${ADMIN}`]: { id: 2, role: "ADMIN", accepted: true },
  [`${TEAM_A}:${MEMBER}`]: { id: 3, role: "MEMBER", accepted: true },
  [`${TEAM_A}:${MANAGED}`]: { id: 5, role: "MEMBER", accepted: true },
  [`${TEAM_B}:${STRANGER}`]: { id: 9, role: "OWNER", accepted: true },
};

function member(userId: number, role: Role, email: string, membershipId: number, accepted = true) {
  return {
    id: membershipId,
    role,
    accepted,
    user: {
      id: userId,
      name: `user-${userId}`,
      email,
      avatarUrl: null,
      timeZone: "Europe/Istanbul",
      defaultScheduleId: userId === MANAGED ? 500 : null,
      invitedTo: null,
      password: email.endsWith(".invalid") ? null : { userId },
    },
  };
}

function createRepo() {
  return {
    findMembership: vi.fn(async ({ teamId, userId }: { teamId: number; userId: number }) => {
      return memberships[`${teamId}:${userId}`] ?? null;
    }),
    findAdministeredTeamIds: vi.fn(async () => [{ teamId: TEAM_A, role: "OWNER" }]),
    findPendingInvites: vi.fn(async () => []),
    countOwnedTeams: vi.fn(async () => 0),
    isSlugTaken: vi.fn(async () => false),
    createWithOwner: vi.fn(async () => ({ id: TEAM_A, slug: "salon" })),
    findById: vi.fn(async (id: number) => ({
      id,
      name: "Salon",
      slug: "salon",
      bio: null,
      logoUrl: null,
      brandColor: null,
      metadata: { other: 1 },
      timeZone: "Europe/Istanbul",
    })),
    update: vi.fn(async () => ({ id: TEAM_A, slug: "salon" })),
    listMembers: vi.fn(async (teamId: number) =>
      teamId === TEAM_A
        ? [
            member(OWNER, "OWNER", "owner@x.com", 1),
            member(ADMIN, "ADMIN", "admin@x.com", 2),
            member(MEMBER, "MEMBER", "member@x.com", 3),
            member(MANAGED, "MEMBER", MANAGED_EMAIL, 5),
          ]
        : [member(STRANGER, "OWNER", "stranger@x.com", 9)]
    ),
    listServices: vi.fn(async () => [
      { id: 100, title: "Kesim", slug: "kesim", length: 30, hidden: false, metadata: {}, hosts: [{ userId: MANAGED }] },
    ]),
    countBookingsByUser: vi.fn(async () => new Map([[MANAGED, 2]])),
    countBookingsForUser: vi.fn(async () => 0),
    findUserById: vi.fn(async (id: number) => ({
      id,
      name: "Owner",
      email: "owner@x.com",
      locale: "tr",
      timeZone: "Europe/Istanbul",
      brandColor: "#123456",
      darkBrandColor: null,
      defaultScheduleId: null,
    })),
    findUserByEmail: vi.fn(async () => null),
    findScheduleAvailability: vi.fn(async () => [
      { days: [1, 2], startTime: new Date(Date.UTC(1970, 0, 1, 9)), endTime: new Date(Date.UTC(1970, 0, 1, 17)), date: null },
    ]),
    createManagedStaff: vi.fn(async () => ({ id: 77 })),
    updateUser: vi.fn(async () => ({ id: 1 })),
    replaceDefaultScheduleAvailability: vi.fn(async () => 500),
    updateMembershipRole: vi.fn(async () => ({ id: 1 })),
    acceptMembership: vi.fn(async () => ({ id: 1 })),
    removeMember: vi.fn(async () => []),
    deleteUser: vi.fn(async () => ({ id: 1 })),
    findTeamEventTypeIds: vi.fn(async ({ teamId, ids }: { teamId: number; ids: number[] }) =>
      teamId === TEAM_A ? ids.filter((id) => id === 100 || id === 101) : []
    ),
    setHostsForUser: vi.fn(async () => []),
    isEventTypeSlugTaken: vi.fn(async () => false),
    createService: vi.fn(async () => ({ id: 101, slug: "boya" })),
    createInvitedUser: vi.fn(async () => ({ id: 88 })),
    createMembership: vi.fn(async () => ({ id: 1 })),
    convertManagedToInvited: vi.fn(async () => ({ id: MANAGED })),
    createInviteToken: vi.fn(async () => ({ id: 1 })),
  };
}

let repo: ReturnType<typeof createRepo>;
let effects: { [K in keyof TeamEffects]: ReturnType<typeof vi.fn> };
let service: TeamService;

beforeEach(() => {
  repo = createRepo();
  effects = {
    uploadAvatar: vi.fn(async () => "/api/avatar/a.png"),
    uploadLogo: vi.fn(async () => "/api/avatar/l.png"),
    sendInvite: vi.fn(async () => undefined),
  };
  service = new TeamService(
    { teamRepository: repo as unknown as TeamRepository },
    effects as unknown as TeamEffects
  );
});

async function expectForbidden(promise: Promise<unknown>) {
  await expect(promise).rejects.toBeInstanceOf(ErrorWithCode);
  await expect(promise).rejects.toMatchObject({ message: expect.stringMatching(/forbidden/) });
}

describe("TeamService authorization", () => {
  const writes: [string, (s: TeamService, actor: number) => Promise<unknown>][] = [
    ["update", (s, a) => s.update(a, { teamId: TEAM_A, name: "x" })],
    ["addManagedStaff", (s, a) => s.addManagedStaff(a, { teamId: TEAM_A, name: "Ayşe" })],
    ["updateStaff", (s, a) => s.updateStaff(a, { teamId: TEAM_A, staffId: MANAGED, name: "y" })],
    ["removeStaff", (s, a) => s.removeStaff(a, { teamId: TEAM_A, staffId: MANAGED })],
    ["inviteMember", (s, a) => s.inviteMember(a, { teamId: TEAM_A, email: "new@x.com" })],
    ["convertStaffToInvite", (s, a) => s.convertStaffToInvite(a, { teamId: TEAM_A, staffId: MANAGED, email: "n@x.com" })],
    ["setStaffServices", (s, a) => s.setStaffServices(a, { teamId: TEAM_A, staffId: MANAGED, eventTypeIds: [100] })],
    ["createService", (s, a) => s.createService(a, { teamId: TEAM_A, title: "Boya", length: 60, staffIds: [] })],
  ];

  it.each(writes)("%s is refused for a plain member", async (_name, call) => {
    await expectForbidden(call(service, MEMBER));
  });

  it.each(writes)("%s is refused for a user of another team", async (_name, call) => {
    await expectForbidden(call(service, STRANGER));
  });

  it("admins can manage staff", async () => {
    await expect(service.addManagedStaff(ADMIN, { teamId: TEAM_A, name: "Ayşe" })).resolves.toEqual({ id: 77 });
  });

  it("only the owner may change roles", async () => {
    await expectForbidden(service.updateStaff(ADMIN, { teamId: TEAM_A, staffId: MEMBER, role: "ADMIN" }));
    await service.updateStaff(OWNER, { teamId: TEAM_A, staffId: MEMBER, role: "ADMIN" });
    expect(repo.updateMembershipRole).toHaveBeenCalledWith({ teamId: TEAM_A, userId: MEMBER, role: "ADMIN" });
  });

  it("getOverview refuses an explicit team the viewer does not administer", async () => {
    await expectForbidden(service.getOverview(OWNER, TEAM_B));
  });

  it("getOverview returns null when the viewer has no team", async () => {
    repo.findAdministeredTeamIds.mockResolvedValueOnce([]);
    await expect(service.getOverview(MEMBER)).resolves.toBeNull();
  });
});

describe("TeamService isolation", () => {
  it("cannot attach another team's service to staff", async () => {
    await expectForbidden(
      service.setStaffServices(OWNER, { teamId: TEAM_A, staffId: MANAGED, eventTypeIds: [100, 999] })
    );
    expect(repo.setHostsForUser).not.toHaveBeenCalled();
  });

  it("cannot edit a user who is not on the team", async () => {
    await expect(service.updateStaff(OWNER, { teamId: TEAM_A, staffId: STRANGER, name: "x" })).rejects.toMatchObject({
      message: "team_staff_not_found",
    });
  });

  it("cannot host a service with someone outside the team", async () => {
    await expectForbidden(service.createService(OWNER, { teamId: TEAM_A, title: "Boya", length: 60, staffIds: [STRANGER] }));
    expect(repo.createService).not.toHaveBeenCalled();
  });

  it("does not let an admin rewrite the profile of staff with their own account", async () => {
    await expect(service.updateStaff(OWNER, { teamId: TEAM_A, staffId: MEMBER, name: "x" })).rejects.toMatchObject({
      message: "team_staff_not_managed",
    });
  });
});

describe("TeamService behaviour", () => {
  it("creates managed staff with a placeholder address and the owner's hours", async () => {
    await service.addManagedStaff(OWNER, { teamId: TEAM_A, name: " Ayşe ", eventTypeIds: [100] });
    const call = repo.createManagedStaff.mock.calls[0][0];
    expect(isManagedStaffEmail(call.email)).toBe(true);
    expect(call.name).toBe("Ayşe");
    expect(call.availability).toHaveLength(1);
    expect(repo.setHostsForUser).toHaveBeenCalled();
  });

  it("deletes managed staff without bookings but only detaches staff with history", async () => {
    await service.removeStaff(OWNER, { teamId: TEAM_A, staffId: MANAGED });
    expect(repo.deleteUser).toHaveBeenCalledWith(MANAGED);

    repo.countBookingsForUser.mockResolvedValueOnce(4);
    await service.removeStaff(OWNER, { teamId: TEAM_A, staffId: MANAGED });
    expect(repo.removeMember).toHaveBeenCalledWith({ teamId: TEAM_A, userId: MANAGED });
  });

  it("never removes the owner", async () => {
    await expect(service.removeStaff(ADMIN, { teamId: TEAM_A, staffId: OWNER })).rejects.toMatchObject({
      message: "team_cannot_remove_owner",
    });
  });

  it("sends a signup token for new addresses and a panel link for existing accounts", async () => {
    await service.inviteMember(OWNER, { teamId: TEAM_A, email: "New@X.com" });
    expect(repo.createInvitedUser).toHaveBeenCalledWith({ email: "new@x.com", name: null, teamId: TEAM_A });
    expect(effects.sendInvite.mock.calls[0][0].joinLink).toMatch(/\/signup\?token=[0-9a-f]{64}&callbackUrl=ekip$/);

    repo.findUserByEmail.mockResolvedValueOnce({ id: 60, invitedTo: null, password: { userId: 60 } });
    await service.inviteMember(OWNER, { teamId: TEAM_A, email: "has@x.com" });
    expect(repo.createMembership).toHaveBeenCalledWith({ teamId: TEAM_A, userId: 60, role: "MEMBER" });
    expect(effects.sendInvite.mock.calls[1][0].joinLink).toMatch(/\/ekip$/);
  });

  it("refuses to invite the reserved placeholder domain", async () => {
    await expect(
      service.inviteMember(OWNER, { teamId: TEAM_A, email: "a@staff.rondevu.invalid" })
    ).rejects.toMatchObject({ message: "team_email_invalid" });
  });

  it("converts managed staff to an invite on the same user row", async () => {
    await service.convertStaffToInvite(OWNER, { teamId: TEAM_A, staffId: MANAGED, email: "ayse@x.com" });
    expect(repo.convertManagedToInvited).toHaveBeenCalledWith({ userId: MANAGED, email: "ayse@x.com", teamId: TEAM_A });
    expect(repo.removeMember).not.toHaveBeenCalled();
  });

  it("refuses conversion when the address already has an account", async () => {
    repo.findUserByEmail.mockResolvedValueOnce({ id: 61, invitedTo: null, password: { userId: 61 } });
    await expect(
      service.convertStaffToInvite(OWNER, { teamId: TEAM_A, staffId: MANAGED, email: "taken@x.com" })
    ).rejects.toMatchObject({ message: "team_email_in_use" });
  });

  it("acceptInvite only accepts the caller's own membership", async () => {
    await expect(service.acceptInvite(STRANGER, { teamId: TEAM_A })).rejects.toMatchObject({
      message: "team_invite_not_found",
    });
  });

  it("stores the booking order without dropping other metadata keys", async () => {
    await service.update(OWNER, { teamId: TEAM_A, bookingOrder: "staff" });
    const data = repo.update.mock.calls[0][1];
    expect(data.metadata).toMatchObject({ other: 1, rondevuTeam: { bookingOrder: "staff" } });
  });

  it("rejects a slug owned by another team", async () => {
    repo.isSlugTaken.mockResolvedValueOnce(true);
    await expect(service.update(OWNER, { teamId: TEAM_A, slug: "dolu" })).rejects.toMatchObject({
      message: "team_slug_taken",
    });
  });

  it("allows one owned team per user", async () => {
    repo.countOwnedTeams.mockResolvedValueOnce(1);
    await expect(service.create(OWNER, { name: "İkinci", slug: "ikinci" })).rejects.toMatchObject({
      message: "team_already_exists",
    });
  });

  it("creates services as round robin with a TRY display price", async () => {
    await service.createService(OWNER, { teamId: TEAM_A, title: "Saç Boyası", length: 60, price: 900, staffIds: [MANAGED] });
    expect(repo.createService).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: "sac-boyasi",
        metadata: { displayPrice: { amount: 900, currency: "TRY" } },
        hosts: [{ userId: MANAGED, memberId: 5 }],
      })
    );
  });

  it("builds an overview with kinds, counts and services", async () => {
    const overview = await service.getOverview(OWNER);
    const managed = overview?.staff.find((s) => s.id === MANAGED);
    expect(managed).toMatchObject({ kind: "managed", email: null, todayCount: 2, serviceIds: [100] });
    expect(managed?.workingHours).toEqual([{ days: [1, 2], startTime: "09:00", endTime: "17:00" }]);
    expect(overview?.staff.find((s) => s.id === OWNER)?.kind).toBe("owner");
    expect(overview?.team.publicPath).toBe("/team/salon");
  });
});

describe("team helpers", () => {
  it("detects placeholder addresses inside recipient lists", () => {
    expect(isManagedStaffEmail(`Ayşe <${MANAGED_EMAIL}>`)).toBe(true);
    expect(isManagedStaffEmail("ayse@staff.rondevu.invalid.example.com")).toBe(false);
    expect(listManagedStaffEmails(`a@x.com, Ayşe <${MANAGED_EMAIL}>`)).toEqual([MANAGED_EMAIL]);
  });

  it("round-trips working hours", () => {
    const hours = [{ days: [1, 3], startTime: "08:30", endTime: "12:15" }];
    expect(fromAvailabilityRows(toAvailabilityRows(hours))).toEqual(hours);
  });

  it("reads defaults from empty metadata and keeps foreign keys on write", () => {
    expect(readTeamSettings(null)).toEqual({ bookingOrder: "service", staffTitles: {} });
    expect(writeTeamSettings({ a: 1 }, { bookingOrder: "staff" })).toEqual({
      a: 1,
      rondevuTeam: { bookingOrder: "staff", staffTitles: {} },
    });
  });
});
