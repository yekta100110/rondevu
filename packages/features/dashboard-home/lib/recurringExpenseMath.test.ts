import type { DashboardRecurringExpense } from "@rondevu/prisma/zod-utils";
import { describe, expect, it } from "vitest";
import {
  computeCurrentDueOccurrence,
  computeNextDueDateKey,
  enrichRecurringExpenses,
} from "./recurringExpenseMath";

function makeExpense(overrides: Partial<DashboardRecurringExpense> = {}): DashboardRecurringExpense {
  return {
    id: "rec-1",
    title: "Dükkan Kirası",
    amount: 25000,
    category: "Kira",
    frequency: "monthly",
    dayOfMonth: 5,
    dayOfWeek: null,
    monthOfYear: null,
    startDateKey: "2026-01-01",
    active: true,
    note: null,
    lastPostedDateKey: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("recurringExpenseMath", () => {
  it("marks monthly expense due on or after dayOfMonth and clamps Feb 31 to Feb 28", () => {
    const rent = makeExpense({ dayOfMonth: 5 });
    expect(computeCurrentDueOccurrence(rent, "2026-12-04")).toBeNull();
    expect(computeCurrentDueOccurrence(rent, "2026-12-05")).toEqual({
      periodKey: "2026-12",
      dueDateKey: "2026-12-05",
    });

    const endOfMonth = makeExpense({ dayOfMonth: 31 });
    expect(computeCurrentDueOccurrence(endOfMonth, "2026-02-28")).toEqual({
      periodKey: "2026-02",
      dueDateKey: "2026-02-28",
    });
  });

  it("handles weekly and yearly frequencies accurately", () => {
    const weekly = makeExpense({
      frequency: "weekly",
      dayOfWeek: 1, // Monday
      dayOfMonth: null,
      startDateKey: "2026-12-01",
    });
    // 2026-12-07 is Monday
    expect(computeCurrentDueOccurrence(weekly, "2026-12-07")).toEqual({
      periodKey: "2026-12-07",
      dueDateKey: "2026-12-07",
    });

    const yearly = makeExpense({
      frequency: "yearly",
      monthOfYear: 12,
      dayOfMonth: 1,
      startDateKey: "2026-01-01",
    });
    expect(computeCurrentDueOccurrence(yearly, "2026-12-07")).toEqual({
      periodKey: "2026",
      dueDateKey: "2026-12-01",
    });
  });

  it("prevents duplicate posting via recurringExpenseId + recurringPeriodKey", () => {
    const rent = makeExpense({ id: "rec-rent", dayOfMonth: 5 });
    const inactive = makeExpense({ id: "rec-off", active: false, dayOfMonth: 5 });

    const before = enrichRecurringExpenses([rent, inactive], [], "2026-12-07");
    expect(before[0].isDueNow).toBe(true);
    expect(before[0].isPostedForCurrentPeriod).toBe(false);
    expect(before[1].isDueNow).toBe(false);

    const after = enrichRecurringExpenses(
      [rent],
      [{ recurringExpenseId: "rec-rent", recurringPeriodKey: "2026-12" }],
      "2026-12-07"
    );
    expect(after[0].isDueNow).toBe(false);
    expect(after[0].isPostedForCurrentPeriod).toBe(true);
  });

  it("computes next due date for upcoming months", () => {
    const rent = makeExpense({ dayOfMonth: 5 });
    expect(computeNextDueDateKey(rent, "2026-12-07")).toBe("2027-01-05");
    expect(computeNextDueDateKey(rent, "2026-12-02")).toBe("2026-12-05");
  });
});
