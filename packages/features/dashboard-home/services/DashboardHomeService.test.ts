import { DEFAULT_ROLE_PERMISSIONS } from "@rondevu/features/team-rbac/lib/permissions";
import type { PrismaClient } from "@rondevu/prisma";
import { describe, expect, it, vi } from "vitest";
import { DashboardHomeRepository, type HomeBookingRow } from "../repositories/DashboardHomeRepository";
import type { LedgerEntryDto } from "../types";
import { DashboardHomeService } from "./DashboardHomeService";

function createFakeRepo() {
  let ledger: LedgerEntryDto[] = [];
  const bookings = new Map<number, HomeBookingRow>();

  const makeRow = (id: number, overrides: Partial<HomeBookingRow> = {}): HomeBookingRow => ({
    id,
    uid: `bk-${id}`,
    title: "Saç Kesimi",
    description: null,
    startTime: new Date("2026-12-03T07:00:00.000Z"),
    endTime: new Date("2026-12-03T07:30:00.000Z"),
    status: "ACCEPTED",
    userId: 10,
    noShowHost: false,
    eventTypeId: 100,
    user: { id: 10, name: "Berber Ali", username: "berber" },
    eventType: {
      title: "Saç Kesimi",
      metadata: { displayPrice: { amount: 500, currency: "TRY" } },
    },
    attendees: [
      {
        id: 1000 + id,
        name: "Ahmet Yılmaz",
        email: "ahmet@example.com",
        phoneNumber: "+905551112233",
        noShow: false,
      },
    ],
    ...overrides,
  });

  bookings.set(1, makeRow(1));

  const repo = {
    findOwnedTeamEventTypeIds: vi.fn(async () => []),
    existsInScope: vi.fn(async () => bookings.size > 0),
    findBookingsInRange: vi.fn(async () => Array.from(bookings.values())),
    findBookingInScopeById: vi.fn(async (_scope, id: number) => bookings.get(id) ?? null),
    countActiveByAttendeeEmail: vi.fn(async () => new Map([["ahmet@example.com", 2]])),
    countHistoricalNoShowsForBookings: vi.fn(async () => new Map([[1, 3]])),
    findNoShowAttendeesInRange: vi.fn(async () => [
      {
        bookingId: 1,
        startTime: new Date("2026-12-03T07:00:00.000Z"),
        name: "Ahmet Yılmaz",
        email: "ahmet@example.com",
        phoneNumber: "+905551112233",
      },
    ]),
    findScheduleAvailability: vi.fn(async () => null),
    updateBookingNoShow: vi.fn(async ({ bookingId, noShow }: { bookingId: number; noShow: boolean }) => {
      const row = bookings.get(bookingId);
      if (row) {
        row.noShowHost = noShow ? row.noShowHost : false;
        if (row.attendees[0]) row.attendees[0].noShow = noShow;
      }
    }),
    getUserLedger: vi.fn(async () => [...ledger]),
    saveUserLedger: vi.fn(async (_userId: number, entries: LedgerEntryDto[]) => {
      ledger = [...entries];
      return ledger;
    }),
  } as unknown as DashboardHomeRepository;

  return { repo, bookings, getLedger: () => ledger };
}

const viewer = {
  id: 10,
  timeZone: "Europe/Istanbul",
  username: "berber",
  defaultScheduleId: null,
};

describe("DashboardHomeService", () => {
  it("marks booking as credit (veresiye), then clears open credit automatically if marked no-show", async () => {
    const { repo, getLedger } = createFakeRepo();
    const service = new DashboardHomeService(repo);

    // 1. Mark booking #1 as credit (veresiye)
    const credit = await service.markBookingCredit(viewer, { bookingId: 1 });
    expect(credit.kind).toBe("credit");
    expect(credit.status).toBe("open");
    expect(credit.amount).toBe(500);
    expect(getLedger()).toHaveLength(1);

    // 2. Marking the same booking as credit again is idempotent (updates existing record, no duplicate)
    const creditAgain = await service.markBookingCredit(viewer, { bookingId: 1, amount: 550 });
    expect(creditAgain.id).toBe(credit.id);
    expect(creditAgain.amount).toBe(550);
    expect(getLedger()).toHaveLength(1);

    // 3. Marking booking #1 as no-show clears the open credit and updates attendee noShow
    const noShowRes = await service.markBookingNoShow(viewer, { bookingId: 1, noShow: true });
    expect(noShowRes.noShow).toBe(true);
    expect(noShowRes.removedCreditEntryId).toBe(credit.id);
    expect(getLedger()).toHaveLength(0);
  });

  it("adds manual income/expense and settles open credit cleanly", async () => {
    const { repo, getLedger } = createFakeRepo();
    const service = new DashboardHomeService(repo);

    const credit = await service.markBookingCredit(viewer, { bookingId: 1, amount: 450 });
    const settled = await service.settleLedgerEntry(viewer, { entryId: credit.id, settled: true });
    expect(settled.status).toBe("settled");
    expect(settled.settledDateKey).toBeTruthy();

    const expense = await service.addLedgerEntry(viewer, {
      kind: "expense",
      amount: 200,
      title: "Elektrik",
    });
    expect(expense.status).toBe("settled");
    expect(getLedger()).toHaveLength(2);

    const del = await service.deleteLedgerEntry(viewer, { entryId: expense.id });
    expect(del.deleted).toBe(true);
    expect(getLedger()).toHaveLength(1);
  });

  it("enforces strict data privacy for STAFF: hides finance/ledger/prices and scopes only to own bookings", async () => {
    const { repo } = createFakeRepo();
    const staffResolver = {
      resolveActiveWorkspaceAccess: vi.fn(async () => ({
        mode: "team" as const,
        team: {
          teamId: 50,
          teamName: "Örnek Klinik",
          teamOwnerId: 1,
          membershipRole: "MEMBER" as const,
          staffRole: "STAFF" as const,
          permissions: { ...DEFAULT_ROLE_PERMISSIONS.STAFF },
          permissionOverrides: {},
          eventTypeIds: [100, 101],
        },
        permissions: { ...DEFAULT_ROLE_PERMISSIONS.STAFF },
      })),
    };

    const service = new DashboardHomeService(repo, staffResolver);
    const home = await service.getHome(viewer, "today", new Date("2026-12-03T08:00:00.000Z"));

    // Must not query owner's ledger or team eventTypeIds
    expect(home.workspaceMode).toBe("team");
    expect(home.staffRole).toBe("STAFF");
    expect(home.permissions.canViewFinance).toBe(false);
    expect(repo.getUserLedger).not.toHaveBeenCalled();
    expect(repo.findBookingsInRange).toHaveBeenCalledWith(
      expect.objectContaining({ scope: { userId: viewer.id, eventTypeIds: [] } })
    );
    expect(home.ledgerEntries).toEqual([]);
    expect(home.cashRows).toEqual([]);
    expect(home.kpis.revenue).toBe(0);
    expect(home.kpis.netCash).toBe(0);
    expect(home.bookings[0].price).toBeNull();
    expect(home.bookings[0].historicalNoShowCount).toBe(3);

    await expect(service.listLedger(viewer)).rejects.toThrow("finance_permission_forbidden");
    await expect(
      service.addLedgerEntry(viewer, { kind: "expense", amount: 100, title: "Test" })
    ).rejects.toThrow("finance_permission_forbidden");
    await expect(service.markBookingNoShow(viewer, { bookingId: 1, noShow: true })).rejects.toThrow(
      "no_show_permission_forbidden"
    );
  });

  it("allows ASSISTANT to view team bookings and mark no-show while still hiding finance unless granted", async () => {
    const { repo } = createFakeRepo();
    const assistantResolver = {
      resolveActiveWorkspaceAccess: vi.fn(async () => ({
        mode: "team" as const,
        team: {
          teamId: 50,
          teamName: "Örnek Klinik",
          teamOwnerId: 1,
          membershipRole: "MEMBER" as const,
          staffRole: "ASSISTANT" as const,
          permissions: { ...DEFAULT_ROLE_PERMISSIONS.ASSISTANT },
          permissionOverrides: {},
          eventTypeIds: [100, 101],
        },
        permissions: { ...DEFAULT_ROLE_PERMISSIONS.ASSISTANT },
      })),
    };

    const service = new DashboardHomeService(repo, assistantResolver);
    const home = await service.getHome(viewer, "today", new Date("2026-12-03T08:00:00.000Z"));

    expect(repo.findBookingsInRange).toHaveBeenCalledWith(
      expect.objectContaining({ scope: { userId: viewer.id, eventTypeIds: [100, 101] } })
    );
    expect(home.kpis.revenue).toBe(0);
    expect(home.ledgerEntries).toEqual([]);

    const noShowRes = await service.markBookingNoShow(viewer, { bookingId: 1, noShow: true });
    expect(noShowRes.noShow).toBe(true);
    await expect(service.listLedger(viewer)).rejects.toThrow("finance_permission_forbidden");
  });

  it("filters ledger by category/kind/date and returns detailed stats with category summary and top no-show clients", async () => {
    const { repo } = createFakeRepo();
    const service = new DashboardHomeService(repo);

    await service.addLedgerEntry(viewer, {
      kind: "expense",
      amount: 1200,
      title: "Kira",
      category: "Kira",
      dateKey: "2026-12-01",
    });
    await service.addLedgerEntry(viewer, {
      kind: "income",
      amount: 800,
      title: "Ürün Satışı",
      category: "Ürün",
      dateKey: "2026-12-02",
    });

    const filtered = await service.listLedger(viewer, { category: "Kira", kind: "expense" });
    expect(filtered.entries).toHaveLength(1);
    expect(filtered.totals.expense).toBe(1200);
    expect(filtered.summaryByCategory).toHaveLength(1);
    expect(filtered.summaryByCategory[0].category).toBe("Kira");

    const stats = await service.getDetailedStats(
      viewer,
      { range: "30d" },
      new Date("2026-12-03T08:00:00.000Z")
    );
    expect(stats.kpis.totalBookings).toBe(1);
    expect(stats.kpis.revenue).toBe(500);
    expect(stats.kpis.totalExpense).toBe(1200);
    expect(stats.ledgerByCategory.length).toBeGreaterThanOrEqual(2);
    expect(stats.topNoShowClients).toHaveLength(1);
    expect(stats.topNoShowClients[0].noShowCount).toBe(1);
  });

  it("resolves STAFF role and hides finance via Prisma-backed TeamPermissionService even when permissionResolver is omitted", async () => {
    const fakePrisma = {
      membership: {
        findMany: vi.fn(async () => [
          {
            teamId: 10,
            role: "OWNER",
            team: {
              id: 10,
              name: "Kendi İşletmem",
              metadata: null,
              eventTypes: [{ id: 200 }],
              members: [{ userId: 10 }],
            },
          },
          {
            teamId: 50,
            role: "MEMBER",
            team: {
              id: 50,
              name: "Örnek Klinik",
              metadata: { rondevuTeam: { staffRoles: { "10": "STAFF" }, staffPermissionOverrides: {} } },
              eventTypes: [{ id: 100 }, { id: 101 }],
              members: [{ userId: 1 }],
            },
          },
        ]),
      },
      schedule: { findFirst: vi.fn(async () => null) },
      booking: {
        findMany: vi.fn(async () => []),
        findFirst: vi.fn(async () => null),
      },
      attendee: {
        groupBy: vi.fn(async () => []),
        findMany: vi.fn(async () => []),
      },
      user: {
        findUnique: vi.fn(async () => ({ metadata: {} })),
      },
    } as unknown as PrismaClient;

    const repo = new DashboardHomeRepository(fakePrisma);
    const service = new DashboardHomeService(repo);

    const home = await service.getHome(
      { ...viewer, workspacePref: { mode: "team", teamId: 50 } },
      "today",
      new Date("2026-12-03T08:00:00.000Z")
    );

    expect(home.workspaceMode).toBe("team");
    expect(home.staffRole).toBe("STAFF");
    expect(home.permissions.canViewFinance).toBe(false);
    expect(home.permissions.canManageFinance).toBe(false);
    expect(home.permissions.canViewAllBookings).toBe(false);
    expect(fakePrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("fails closed to STAFF with canViewFinance=false when team mode is requested without any permissionResolver", async () => {
    const { repo } = createFakeRepo();
    const service = new DashboardHomeService(repo);

    const home = await service.getHome(
      { ...viewer, workspacePref: { mode: "team", teamId: 50 } },
      "today",
      new Date("2026-12-03T08:00:00.000Z")
    );

    expect(home.workspaceMode).toBe("team");
    expect(home.staffRole).toBe("STAFF");
    expect(home.permissions.canViewFinance).toBe(false);
    expect(home.ledgerEntries).toEqual([]);
    expect(repo.getUserLedger).not.toHaveBeenCalled();
  });
});
