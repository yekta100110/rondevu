import type { DashboardRecurringExpense, RecurringExpenseFrequency } from "@rondevu/prisma/zod-utils";
import type { LedgerEntryDto } from "../types";

export interface DueOccurrence {
  periodKey: string;
  dueDateKey: string;
}

export interface RecurringExpenseView extends DashboardRecurringExpense {
  currentPeriodKey: string | null;
  currentDueDateKey: string | null;
  isDueNow: boolean;
  isPostedForCurrentPeriod: boolean;
  nextDueDateKey: string | null;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split("-").map(Number);
  return { year: y || 2026, month: m || 1, day: d || 1 };
}

function formatDateKey(year: number, month: number, day: number): string {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function clampDay(year: number, month: number, day: number): number {
  const max = daysInMonth(year, month);
  return Math.max(1, Math.min(day, max));
}

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return formatDateKey(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Returns 0 (Sun) .. 6 (Sat) for a YYYY-MM-DD key. */
function dayOfWeekForDateKey(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Returns the Monday (YYYY-MM-DD) of the week containing dateKey. */
function mondayOfWeek(dateKey: string): string {
  const dow = dayOfWeekForDateKey(dateKey);
  const offsetFromMonday = dow === 0 ? -6 : 1 - dow;
  return addDaysToDateKey(dateKey, offsetFromMonday);
}

export function getPeriodKey(frequency: RecurringExpenseFrequency, dateKey: string): string {
  const { year, month } = parseDateKey(dateKey);
  if (frequency === "monthly") return `${year}-${pad2(month)}`;
  if (frequency === "yearly") return `${year}`;
  return mondayOfWeek(dateKey);
}

/**
 * Computes whether a recurring expense has a due occurrence for the current period
 * (up to and including todayDateKey, and not before startDateKey).
 */
export function computeCurrentDueOccurrence(
  expense: DashboardRecurringExpense,
  todayDateKey: string
): DueOccurrence | null {
  if (!expense.active) return null;
  if (todayDateKey < expense.startDateKey) return null;

  const today = parseDateKey(todayDateKey);
  const start = parseDateKey(expense.startDateKey);

  if (expense.frequency === "monthly") {
    const targetDay = expense.dayOfMonth ?? start.day;
    const clampedDay = clampDay(today.year, today.month, targetDay);
    const dueDateKey = formatDateKey(today.year, today.month, clampedDay);
    if (dueDateKey <= todayDateKey && dueDateKey >= expense.startDateKey) {
      return {
        periodKey: `${today.year}-${pad2(today.month)}`,
        dueDateKey,
      };
    }
    return null;
  }

  if (expense.frequency === "yearly") {
    const targetMonth = expense.monthOfYear ?? start.month;
    const targetDay = expense.dayOfMonth ?? start.day;
    const clampedDay = clampDay(today.year, targetMonth, targetDay);
    const dueDateKey = formatDateKey(today.year, targetMonth, clampedDay);
    if (dueDateKey <= todayDateKey && dueDateKey >= expense.startDateKey) {
      return {
        periodKey: `${today.year}`,
        dueDateKey,
      };
    }
    return null;
  }

  // weekly
  const targetDow = expense.dayOfWeek ?? dayOfWeekForDateKey(expense.startDateKey);
  const weekMonday = mondayOfWeek(todayDateKey);
  const offsetFromMonday = targetDow === 0 ? 6 : targetDow - 1;
  const dueDateKey = addDaysToDateKey(weekMonday, offsetFromMonday);
  if (dueDateKey <= todayDateKey && dueDateKey >= expense.startDateKey) {
    return {
      periodKey: weekMonday,
      dueDateKey,
    };
  }
  return null;
}

export function computeNextDueDateKey(
  expense: DashboardRecurringExpense,
  todayDateKey: string
): string | null {
  if (!expense.active) return null;
  const baseKey = todayDateKey < expense.startDateKey ? expense.startDateKey : todayDateKey;
  const base = parseDateKey(baseKey);
  const start = parseDateKey(expense.startDateKey);

  if (expense.frequency === "monthly") {
    const targetDay = expense.dayOfMonth ?? start.day;
    const thisMonthKey = formatDateKey(base.year, base.month, clampDay(base.year, base.month, targetDay));
    if (thisMonthKey >= baseKey) return thisMonthKey;
    const nextMonth = base.month === 12 ? 1 : base.month + 1;
    const nextYear = base.month === 12 ? base.year + 1 : base.year;
    return formatDateKey(nextYear, nextMonth, clampDay(nextYear, nextMonth, targetDay));
  }

  if (expense.frequency === "yearly") {
    const targetMonth = expense.monthOfYear ?? start.month;
    const targetDay = expense.dayOfMonth ?? start.day;
    const thisYearKey = formatDateKey(base.year, targetMonth, clampDay(base.year, targetMonth, targetDay));
    if (thisYearKey >= baseKey) return thisYearKey;
    const nextYear = base.year + 1;
    return formatDateKey(nextYear, targetMonth, clampDay(nextYear, targetMonth, targetDay));
  }

  // weekly
  const targetDow = expense.dayOfWeek ?? dayOfWeekForDateKey(expense.startDateKey);
  const weekMonday = mondayOfWeek(baseKey);
  const offsetFromMonday = targetDow === 0 ? 6 : targetDow - 1;
  const thisWeekKey = addDaysToDateKey(weekMonday, offsetFromMonday);
  if (thisWeekKey >= baseKey) return thisWeekKey;
  return addDaysToDateKey(thisWeekKey, 7);
}

export function isPeriodAlreadyPosted(
  expenseId: string,
  periodKey: string,
  entries: Pick<LedgerEntryDto, "recurringExpenseId" | "recurringPeriodKey">[]
): boolean {
  return entries.some(
    (entry) => entry.recurringExpenseId === expenseId && entry.recurringPeriodKey === periodKey
  );
}

export function enrichRecurringExpenses(
  expenses: DashboardRecurringExpense[],
  entries: Pick<LedgerEntryDto, "recurringExpenseId" | "recurringPeriodKey">[],
  todayDateKey: string
): RecurringExpenseView[] {
  return expenses.map((expense) => {
    const due = computeCurrentDueOccurrence(expense, todayDateKey);
    const posted = due ? isPeriodAlreadyPosted(expense.id, due.periodKey, entries) : false;
    return {
      ...expense,
      currentPeriodKey: due?.periodKey ?? null,
      currentDueDateKey: due?.dueDateKey ?? null,
      isDueNow: Boolean(due && !posted),
      isPostedForCurrentPeriod: Boolean(due && posted),
      nextDueDateKey: computeNextDueDateKey(expense, todayDateKey),
    };
  });
}
