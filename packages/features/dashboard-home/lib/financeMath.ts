import dayjs from "@rondevu/dayjs";
import { rateOneDecimal, relativeChange } from "@rondevu/features/dashboard/lib/dashboardMath";
import type { DashboardPeriod, HomeCashRowDto, HomeKpisDto, LedgerEntryDto } from "../types";

const KEY_FORMAT = "YYYY-MM-DD";

function mondayOf(d: dayjs.Dayjs): dayjs.Dayjs {
  return d.subtract((d.day() + 6) % 7, "day").startOf("day");
}

export interface HomePeriodWindow {
  period: DashboardPeriod;
  from: Date;
  to: Date;
  prevFrom: Date;
  prevTo: Date;
  todayDateKey: string;
  periodStartKey: string;
  periodEndKey: string;
  prevStartKey: string;
  prevEndKey: string;
  weekKeys: string[];
  monthGridKeys: { dateKey: string; dayOfMonth: number; inCurrentMonth: boolean }[];
  nowMinute: number;
}

export function resolveHomePeriodWindow(
  period: DashboardPeriod,
  now: Date,
  timeZone: string
): HomePeriodWindow {
  const local = dayjs(now).tz(timeZone);
  const today = local.startOf("day");
  const monday = mondayOf(today);
  const weekKeys = Array.from({ length: 7 }, (_, i) => monday.add(i, "day").format(KEY_FORMAT));

  const monthStart = today.startOf("month");
  const monthEnd = monthStart.add(1, "month");
  const gridStart = mondayOf(monthStart);
  const lastDayOfMonth = monthEnd.subtract(1, "day");
  const gridEnd = mondayOf(lastDayOfMonth).add(7, "day");
  const monthGridKeys: { dateKey: string; dayOfMonth: number; inCurrentMonth: boolean }[] = [];
  for (let cur = gridStart; cur.isBefore(gridEnd); cur = cur.add(1, "day")) {
    monthGridKeys.push({
      dateKey: cur.format(KEY_FORMAT),
      dayOfMonth: cur.date(),
      inCurrentMonth: cur.month() === monthStart.month(),
    });
  }

  let start: dayjs.Dayjs;
  let end: dayjs.Dayjs;
  let prevStart: dayjs.Dayjs;
  let prevEnd: dayjs.Dayjs;

  if (period === "today") {
    start = today;
    end = today.add(1, "day");
    prevStart = today.subtract(1, "day");
    prevEnd = today;
  } else if (period === "week") {
    start = monday;
    end = monday.add(7, "day");
    prevStart = monday.subtract(7, "day");
    prevEnd = monday;
  } else {
    start = monthStart;
    end = monthEnd;
    prevStart = monthStart.subtract(1, "month");
    prevEnd = monthStart;
  }

  return {
    period,
    from: start.toDate(),
    to: end.toDate(),
    prevFrom: prevStart.toDate(),
    prevTo: prevEnd.toDate(),
    todayDateKey: today.format(KEY_FORMAT),
    periodStartKey: start.format(KEY_FORMAT),
    periodEndKey: end.subtract(1, "day").format(KEY_FORMAT),
    prevStartKey: prevStart.format(KEY_FORMAT),
    prevEndKey: prevEnd.subtract(1, "day").format(KEY_FORMAT),
    weekKeys,
    monthGridKeys,
    nowMinute: local.hour() * 60 + local.minute(),
  };
}

export interface FinanceBookingInput {
  id: number;
  uid: string;
  dateKey: string;
  start: string;
  startMinute: number;
  status: string;
  displayStatus: "confirmed" | "pending" | "completed" | "no_show" | "cancelled";
  noShow: boolean;
  price: number | null;
  appliedCoupon?: { code: string; discountAmount: number } | null;
  clientName: string | null;
  service: string;
}

function isKeyInRange(key: string | null | undefined, startKey: string, endKey: string): boolean {
  if (!key) return false;
  return key >= startKey && key <= endKey;
}

/**
 * Pure finance engine for the unified Dashboard:
 * - Realized booking (not cancelled/rejected, not no-show, not currently open credit) adds to revenue & income.
 * - Marking a booking as "no-show" excludes it from revenue and increments noShowCount/noShowRate.
 * - Marking a booking as "credit" (veresiye) moves its amount to open receivables until settled.
 * - Settling a credit entry decreases open receivables and adds its amount to the settlement period's revenue/income.
 * - Manual income adds to income; manual expense (and settled debt) adds to expense; netCash = totalIncome - totalExpense.
 */
export function computeHomeFinance({
  bookings,
  prevBookings,
  ledgerEntries,
  periodStartKey,
  periodEndKey,
  prevStartKey,
  prevEndKey,
}: {
  bookings: FinanceBookingInput[];
  prevBookings: FinanceBookingInput[];
  ledgerEntries: LedgerEntryDto[];
  periodStartKey: string;
  periodEndKey: string;
  prevStartKey: string;
  prevEndKey: string;
}): {
  kpis: HomeKpisDto;
  cashRows: HomeCashRowDto[];
  creditByBookingId: Map<number, LedgerEntryDto>;
} {
  const creditByBookingId = new Map<number, LedgerEntryDto>();
  for (const entry of ledgerEntries) {
    if (entry.kind === "credit" && entry.bookingId !== null) {
      creditByBookingId.set(entry.bookingId, entry);
    }
  }

  let bookingCount = 0;
  let completedCount = 0;
  let pendingCount = 0;
  let noShowCount = 0;
  let bookingRevenue = 0;
  let periodOpenCredit = 0;

  const cashRows: HomeCashRowDto[] = [];

  for (const b of bookings) {
    if (b.displayStatus === "cancelled") continue;
    bookingCount += 1;
    if (b.displayStatus === "pending") pendingCount += 1;
    const linkedCredit = creditByBookingId.get(b.id) ?? null;

    const couponSuffix = b.appliedCoupon ? ` · ${b.appliedCoupon.code}` : "";
    const bookingSubtitle = `${b.clientName ? b.service : ""}${couponSuffix}`.trim() || null;

    if (b.noShow || b.displayStatus === "no_show") {
      noShowCount += 1;
      cashRows.push({
        id: `booking-${b.id}`,
        rowType: "booking",
        status: "no_show",
        dateKey: b.dateKey,
        occurredAt: b.start,
        startMinute: b.startMinute,
        title: b.clientName ?? b.service,
        subtitle: bookingSubtitle,
        amount: b.price ?? 0,
        bookingId: b.id,
        bookingUid: b.uid,
        ledgerEntryId: null,
      });
      continue;
    }

    if (b.displayStatus === "completed") {
      completedCount += 1;
    }

    if (linkedCredit && linkedCredit.status === "open") {
      // Open credit is tracked under receivables until collected.
      periodOpenCredit += linkedCredit.amount;
      cashRows.push({
        id: `credit-${linkedCredit.id}`,
        rowType: "credit",
        status: "open",
        dateKey: linkedCredit.dateKey,
        occurredAt: linkedCredit.occurredAt,
        startMinute: b.startMinute,
        title: b.clientName ?? linkedCredit.title,
        subtitle: b.service,
        amount: linkedCredit.amount,
        bookingId: b.id,
        bookingUid: b.uid,
        ledgerEntryId: linkedCredit.id,
      });
      continue;
    }

    if (linkedCredit && linkedCredit.status === "settled") {
      // Credit was collected; revenue is accounted via settled credit in its settlement period.
      cashRows.push({
        id: `credit-${linkedCredit.id}`,
        rowType: "credit",
        status: "settled",
        dateKey: linkedCredit.settledDateKey ?? linkedCredit.dateKey,
        occurredAt: linkedCredit.settledAt ?? linkedCredit.occurredAt,
        startMinute: b.startMinute,
        title: b.clientName ?? linkedCredit.title,
        subtitle: b.service,
        amount: linkedCredit.amount,
        bookingId: b.id,
        bookingUid: b.uid,
        ledgerEntryId: linkedCredit.id,
      });
      continue;
    }

    const amount = Math.max(0, b.price ?? 0);
    if (b.displayStatus !== "pending") {
      bookingRevenue += amount;
    }

    cashRows.push({
      id: `booking-${b.id}`,
      rowType: "booking",
      status: b.displayStatus === "pending" ? "pending" : "settled",
      dateKey: b.dateKey,
      occurredAt: b.start,
      startMinute: b.startMinute,
      title: b.clientName ?? b.service,
      subtitle: bookingSubtitle,
      amount,
      bookingId: b.id,
      bookingUid: b.uid,
      ledgerEntryId: null,
    });
  }

  let prevRevenue = 0;
  for (const b of prevBookings) {
    if (
      b.displayStatus === "cancelled" ||
      b.displayStatus === "pending" ||
      b.noShow ||
      b.displayStatus === "no_show"
    ) {
      continue;
    }
    const linkedCredit = creditByBookingId.get(b.id);
    if (linkedCredit) continue;
    prevRevenue += Math.max(0, b.price ?? 0);
  }

  let openCreditTotal = 0;
  let openCreditCount = 0;
  let openDebtTotal = 0;
  let openDebtCount = 0;
  let settledCreditInPeriod = 0;
  let settledCreditInPrevPeriod = 0;
  let manualIncomeInPeriod = 0;
  let manualExpenseInPeriod = 0;

  const periodBookingIds = new Set(bookings.map((b) => b.id));

  for (const entry of ledgerEntries) {
    if (entry.kind === "credit") {
      if (entry.status === "open") {
        openCreditTotal += entry.amount;
        openCreditCount += 1;
        // Include open credits from outside this period in the cash rows so receivables are always actionable.
        if (entry.bookingId === null || !periodBookingIds.has(entry.bookingId)) {
          if (entry.bookingId === null && isKeyInRange(entry.dateKey, periodStartKey, periodEndKey)) {
            periodOpenCredit += entry.amount;
          }
          cashRows.push({
            id: `ledger-${entry.id}`,
            rowType: "credit",
            status: "open",
            dateKey: entry.dateKey,
            occurredAt: entry.occurredAt,
            startMinute: null,
            title: entry.clientName ?? entry.title,
            subtitle:
              entry.note ?? (entry.clientName && entry.title !== entry.clientName ? entry.title : null),
            amount: entry.amount,
            bookingId: entry.bookingId,
            bookingUid: entry.bookingUid,
            ledgerEntryId: entry.id,
          });
        }
      } else {
        const effectiveKey = entry.settledDateKey ?? entry.dateKey;
        if (isKeyInRange(effectiveKey, periodStartKey, periodEndKey)) {
          settledCreditInPeriod += entry.amount;
          if (entry.bookingId === null || !periodBookingIds.has(entry.bookingId)) {
            cashRows.push({
              id: `ledger-${entry.id}`,
              rowType: "credit",
              status: "settled",
              dateKey: effectiveKey,
              occurredAt: entry.settledAt ?? entry.occurredAt,
              startMinute: null,
              title: entry.clientName ?? entry.title,
              subtitle: entry.note ?? null,
              amount: entry.amount,
              bookingId: entry.bookingId,
              bookingUid: entry.bookingUid,
              ledgerEntryId: entry.id,
            });
          }
        } else if (isKeyInRange(effectiveKey, prevStartKey, prevEndKey)) {
          settledCreditInPrevPeriod += entry.amount;
        }
      }
      continue;
    }

    if (entry.kind === "debt") {
      if (entry.status === "open") {
        openDebtTotal += entry.amount;
        openDebtCount += 1;
        cashRows.push({
          id: `ledger-${entry.id}`,
          rowType: "debt",
          status: "open",
          dateKey: entry.dateKey,
          occurredAt: entry.occurredAt,
          startMinute: null,
          title: entry.title,
          subtitle: entry.note ?? null,
          amount: entry.amount,
          bookingId: null,
          bookingUid: null,
          ledgerEntryId: entry.id,
        });
      } else {
        const effectiveKey = entry.settledDateKey ?? entry.dateKey;
        if (isKeyInRange(effectiveKey, periodStartKey, periodEndKey)) {
          manualExpenseInPeriod += entry.amount;
          cashRows.push({
            id: `ledger-${entry.id}`,
            rowType: "debt",
            status: "settled",
            dateKey: effectiveKey,
            occurredAt: entry.settledAt ?? entry.occurredAt,
            startMinute: null,
            title: entry.title,
            subtitle: entry.note ?? null,
            amount: entry.amount,
            bookingId: null,
            bookingUid: null,
            ledgerEntryId: entry.id,
          });
        }
      }
      continue;
    }

    if (entry.kind === "income") {
      if (isKeyInRange(entry.dateKey, periodStartKey, periodEndKey)) {
        manualIncomeInPeriod += entry.amount;
        cashRows.push({
          id: `ledger-${entry.id}`,
          rowType: "income",
          status: "settled",
          dateKey: entry.dateKey,
          occurredAt: entry.occurredAt,
          startMinute: null,
          title: entry.title,
          subtitle: entry.note ?? null,
          amount: entry.amount,
          bookingId: null,
          bookingUid: null,
          ledgerEntryId: entry.id,
        });
      }
      continue;
    }

    if (entry.kind === "expense") {
      if (isKeyInRange(entry.dateKey, periodStartKey, periodEndKey)) {
        manualExpenseInPeriod += entry.amount;
        cashRows.push({
          id: `ledger-${entry.id}`,
          rowType: "expense",
          status: "settled",
          dateKey: entry.dateKey,
          occurredAt: entry.occurredAt,
          startMinute: null,
          title: entry.title,
          subtitle: entry.note ?? null,
          amount: entry.amount,
          bookingId: null,
          bookingUid: null,
          ledgerEntryId: entry.id,
        });
      }
    }
  }

  const revenue = bookingRevenue + settledCreditInPeriod;
  const previousRevenue = prevRevenue + settledCreditInPrevPeriod;
  const totalIncome = revenue + manualIncomeInPeriod;
  const totalExpense = manualExpenseInPeriod;
  const netCash = totalIncome - totalExpense;

  // Sort cash rows: open credits/debts first, then newest occurredAt first.
  cashRows.sort((a, b) => {
    const aOpen = a.status === "open" ? 0 : 1;
    const bOpen = b.status === "open" ? 0 : 1;
    if (aOpen !== bOpen) return aOpen - bOpen;
    return b.occurredAt.localeCompare(a.occurredAt);
  });

  return {
    kpis: {
      revenue,
      previousRevenue,
      revenueDeltaPercent: relativeChange(revenue, previousRevenue),
      bookingCount,
      completedCount,
      pendingCount,
      noShowCount,
      noShowRate: rateOneDecimal(noShowCount, bookingCount),
      bookedMinutes: 0,
      workingMinutes: 0,
      occupancyPercent: null,
      totalIncome,
      totalExpense,
      netCash,
      openCreditTotal,
      openCreditCount,
      periodOpenCredit,
      openDebtTotal,
      openDebtCount,
    },
    cashRows,
    creditByBookingId,
  };
}
