import { describe, expect, it } from "vitest";
import type { LedgerEntryDto } from "../types";
import { computeHomeFinance, type FinanceBookingInput, resolveHomePeriodWindow } from "./financeMath";

function makeBooking(overrides: Partial<FinanceBookingInput> = {}): FinanceBookingInput {
  return {
    id: 1,
    uid: "bk-1",
    dateKey: "2026-12-03",
    start: "2026-12-03T07:00:00.000Z",
    startMinute: 600,
    status: "ACCEPTED",
    displayStatus: "completed",
    noShow: false,
    price: 500,
    clientName: "Ahmet Yılmaz",
    service: "Saç Kesimi",
    ...overrides,
  };
}

function makeLedger(overrides: Partial<LedgerEntryDto> = {}): LedgerEntryDto {
  return {
    id: "led-1",
    kind: "credit",
    status: "open",
    amount: 500,
    title: "Ahmet Yılmaz",
    note: null,
    dateKey: "2026-12-03",
    occurredAt: "2026-12-03T07:00:00.000Z",
    settledAt: null,
    settledDateKey: null,
    bookingId: 1,
    bookingUid: "bk-1",
    clientName: "Ahmet Yılmaz",
    clientPhone: "+905551112233",
    ...overrides,
  };
}

describe("resolveHomePeriodWindow", () => {
  it("resolves today, week (Monday-first), and month windows in Europe/Istanbul", () => {
    const now = new Date("2026-12-03T10:00:00.000Z"); // Thursday 13:00 TRT
    const today = resolveHomePeriodWindow("today", now, "Europe/Istanbul");
    expect(today.todayDateKey).toBe("2026-12-03");
    expect(today.periodStartKey).toBe("2026-12-03");
    expect(today.periodEndKey).toBe("2026-12-03");
    expect(today.weekKeys).toHaveLength(7);
    expect(today.weekKeys[0]).toBe("2026-11-30");
    expect(today.weekKeys[6]).toBe("2026-12-06");

    const week = resolveHomePeriodWindow("week", now, "Europe/Istanbul");
    expect(week.periodStartKey).toBe("2026-11-30");
    expect(week.periodEndKey).toBe("2026-12-06");

    const month = resolveHomePeriodWindow("month", now, "Europe/Istanbul");
    expect(month.periodStartKey).toBe("2026-12-01");
    expect(month.periodEndKey).toBe("2026-12-31");
    expect(month.monthGridKeys.length % 7).toBe(0);
  });
});

describe("computeHomeFinance", () => {
  it("adds realized booking price to revenue and deducts automatically when marked as no-show", () => {
    const b1 = makeBooking({ id: 1, price: 600 });
    const b2 = makeBooking({ id: 2, uid: "bk-2", price: 400 });

    const beforeNoShow = computeHomeFinance({
      bookings: [b1, b2],
      prevBookings: [],
      ledgerEntries: [],
      periodStartKey: "2026-12-03",
      periodEndKey: "2026-12-03",
      prevStartKey: "2026-12-02",
      prevEndKey: "2026-12-02",
    });

    expect(beforeNoShow.kpis.revenue).toBe(1000);
    expect(beforeNoShow.kpis.noShowCount).toBe(0);
    expect(beforeNoShow.kpis.noShowRate).toBe(0);

    const afterNoShow = computeHomeFinance({
      bookings: [b1, { ...b2, noShow: true, displayStatus: "no_show" }],
      prevBookings: [],
      ledgerEntries: [],
      periodStartKey: "2026-12-03",
      periodEndKey: "2026-12-03",
      prevStartKey: "2026-12-02",
      prevEndKey: "2026-12-02",
    });

    expect(afterNoShow.kpis.revenue).toBe(600);
    expect(afterNoShow.kpis.noShowCount).toBe(1);
    expect(afterNoShow.kpis.noShowRate).toBe(50);
  });

  it("moves booking marked as credit (veresiye) to open receivables and restores revenue when settled", () => {
    const b1 = makeBooking({ id: 1, price: 450 });
    const b2 = makeBooking({ id: 2, uid: "bk-2", price: 300 });
    const openCredit = makeLedger({ id: "c-1", bookingId: 1, amount: 450, status: "open" });

    const withOpenCredit = computeHomeFinance({
      bookings: [b1, b2],
      prevBookings: [],
      ledgerEntries: [openCredit],
      periodStartKey: "2026-12-03",
      periodEndKey: "2026-12-03",
      prevStartKey: "2026-12-02",
      prevEndKey: "2026-12-02",
    });

    expect(withOpenCredit.kpis.revenue).toBe(300);
    expect(withOpenCredit.kpis.openCreditTotal).toBe(450);
    expect(withOpenCredit.kpis.openCreditCount).toBe(1);

    const settledCredit: LedgerEntryDto = {
      ...openCredit,
      status: "settled",
      settledAt: "2026-12-03T11:00:00.000Z",
      settledDateKey: "2026-12-03",
    };

    const afterCollect = computeHomeFinance({
      bookings: [b1, b2],
      prevBookings: [],
      ledgerEntries: [settledCredit],
      periodStartKey: "2026-12-03",
      periodEndKey: "2026-12-03",
      prevStartKey: "2026-12-02",
      prevEndKey: "2026-12-02",
    });

    expect(afterCollect.kpis.revenue).toBe(750);
    expect(afterCollect.kpis.openCreditTotal).toBe(0);
    expect(afterCollect.kpis.openCreditCount).toBe(0);
    expect(afterCollect.kpis.netCash).toBe(750);
  });

  it("computes net income/expense including manual income, expense, and settled debt", () => {
    const b1 = makeBooking({ id: 1, price: 1000 });
    const entries: LedgerEntryDto[] = [
      makeLedger({
        id: "inc-1",
        kind: "income",
        status: "settled",
        amount: 250,
        bookingId: null,
        title: "Ürün satışı",
      }),
      makeLedger({
        id: "exp-1",
        kind: "expense",
        status: "settled",
        amount: 400,
        bookingId: null,
        title: "Kira payı",
      }),
      makeLedger({
        id: "debt-1",
        kind: "debt",
        status: "open",
        amount: 300,
        bookingId: null,
        title: "Tedarikçi",
      }),
    ];

    const res = computeHomeFinance({
      bookings: [b1],
      prevBookings: [],
      ledgerEntries: entries,
      periodStartKey: "2026-12-03",
      periodEndKey: "2026-12-03",
      prevStartKey: "2026-12-02",
      prevEndKey: "2026-12-02",
    });

    expect(res.kpis.revenue).toBe(1000);
    expect(res.kpis.totalIncome).toBe(1250);
    expect(res.kpis.totalExpense).toBe(400);
    expect(res.kpis.netCash).toBe(850);
    expect(res.kpis.openDebtTotal).toBe(300);
    expect(res.kpis.openDebtCount).toBe(1);
  });
});
