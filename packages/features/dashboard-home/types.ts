import type { BookingDisplayStatus } from "@rondevu/features/dashboard/types";

export type DashboardPeriod = "today" | "week" | "month";

export type LedgerEntryKind = "income" | "expense" | "credit" | "debt";
export type LedgerEntryStatus = "open" | "settled";

export interface LedgerEntryDto {
  id: string;
  kind: LedgerEntryKind;
  status: LedgerEntryStatus;
  amount: number;
  title: string;
  note: string | null;
  dateKey: string;
  occurredAt: string;
  settledAt: string | null;
  settledDateKey: string | null;
  bookingId: number | null;
  bookingUid: string | null;
  clientName: string | null;
  clientPhone: string | null;
}

export interface HomeBookingDto {
  id: number;
  uid: string;
  start: string;
  end: string;
  /** Local YYYY-MM-DD in viewer's time zone. */
  dateKey: string;
  /** Minutes from local midnight in viewer's time zone. */
  startMinute: number;
  durationMinutes: number;
  status: string;
  displayStatus: BookingDisplayStatus;
  noShow: boolean;
  creditStatus: "none" | "open" | "settled";
  creditEntryId: string | null;
  creditAmount: number | null;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  service: string;
  price: number | null;
  visits: number;
  note: string | null;
  isOwn: boolean;
}

export interface HomeMonthCellDto {
  dateKey: string;
  dayOfMonth: number;
  inCurrentMonth: boolean;
  bookingCount: number;
  workingMinutes: number;
  bookedMinutes: number;
  occupancyPercent: number | null;
}

export interface HomeCashRowDto {
  id: string;
  rowType: "booking" | "income" | "expense" | "credit" | "debt";
  status: "settled" | "open" | "no_show" | "pending";
  dateKey: string;
  occurredAt: string;
  startMinute: number | null;
  title: string;
  subtitle: string | null;
  amount: number;
  bookingId: number | null;
  bookingUid: string | null;
  ledgerEntryId: string | null;
}

export interface HomeKpisDto {
  /** Realized/collected revenue in the selected period (excludes cancelled, no-show, and uncollected open credit). */
  revenue: number;
  previousRevenue: number;
  revenueDeltaPercent: number | null;
  bookingCount: number;
  completedCount: number;
  noShowCount: number;
  noShowRate: number | null;
  totalIncome: number;
  totalExpense: number;
  netCash: number;
  /** Total open receivables (veresiye/alacak) across all active open credit accounts. */
  openCreditTotal: number;
  openCreditCount: number;
  /** Period-scoped open credit created in the selected period (used for cash ratio bar). */
  periodOpenCredit: number;
  openDebtTotal: number;
  openDebtCount: number;
}

export interface DashboardHomeDto {
  period: DashboardPeriod;
  timeZone: string;
  username: string | null;
  hasAnyBooking: boolean;
  now: string;
  nowMinute: number;
  todayDateKey: string;
  periodStartKey: string;
  periodEndKey: string;
  /** Minutes from local midnight, rounded to whole hours. */
  window: { start: number; end: number };
  workingIntervals: { start: number; end: number }[];
  weekKeys: string[];
  monthCells: HomeMonthCellDto[];
  kpis: HomeKpisDto;
  bookings: HomeBookingDto[];
  ledgerEntries: LedgerEntryDto[];
  cashRows: HomeCashRowDto[];
}
