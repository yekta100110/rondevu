import { describe, expect, it, vi } from "vitest";
import type { DashboardHomeRepository, HomeBookingRow } from "../repositories/DashboardHomeRepository";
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
});
