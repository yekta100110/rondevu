import type { BookingDisplayStatus } from "@rondevu/features/dashboard/types";
import type { TeamPermissions, TeamStaffRole } from "@rondevu/features/team-rbac/lib/permissions";
import type { VoiceConfirmationStatsDto } from "@rondevu/features/voice-confirmation/types";

export type DashboardPeriod = "today" | "week" | "month";
export type DetailedStatsRange = "7d" | "30d" | "90d" | "1y" | "custom";

export type LedgerEntryKind = "income" | "expense" | "credit" | "debt";
export type LedgerEntryStatus = "open" | "settled";

export interface LedgerEntryDto {
  id: string;
  kind: LedgerEntryKind;
  status: LedgerEntryStatus;
  amount: number;
  title: string;
  category: string | null;
  note: string | null;
  dateKey: string;
  occurredAt: string;
  settledAt: string | null;
  settledDateKey: string | null;
  bookingId: number | null;
  bookingUid: string | null;
  clientName: string | null;
  clientPhone: string | null;
  recurringExpenseId?: string | null;
  recurringPeriodKey?: string | null;
}

export type RecurringExpenseFrequencyDto = "weekly" | "monthly" | "yearly";

export interface RecurringExpenseDto {
  id: string;
  title: string;
  amount: number;
  category: string | null;
  frequency: RecurringExpenseFrequencyDto;
  dayOfMonth: number | null;
  dayOfWeek: number | null;
  monthOfYear: number | null;
  startDateKey: string;
  active: boolean;
  note: string | null;
  lastPostedDateKey: string | null;
  createdAt: string;
  currentPeriodKey: string | null;
  currentDueDateKey: string | null;
  isDueNow: boolean;
  isPostedForCurrentPeriod: boolean;
  nextDueDateKey: string | null;
}

export interface AppliedCouponDto {
  couponId: string;
  code: string;
  discountType: "percent" | "amount";
  discountValue: number;
  originalAmount: number;
  discountAmount: number;
  netAmount: number;
}

export interface AppliedLoyaltyDto {
  discountType: "percent" | "amount";
  discountValue: number;
  originalAmount: number;
  discountAmount: number;
  netAmount: number;
  rewardTitle: string;
  targetVisits: number;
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
  /** Number of prior bookings in this workspace/business where this client was marked NO_SHOW. */
  historicalNoShowCount: number;
  creditStatus: "none" | "open" | "settled";
  creditEntryId: string | null;
  creditAmount: number | null;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  service: string;
  price: number | null;
  appliedCoupon?: AppliedCouponDto | null;
  appliedLoyalty?: AppliedLoyaltyDto | null;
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
  pendingCount: number;
  noShowCount: number;
  noShowRate: number | null;
  bookedMinutes: number;
  workingMinutes: number;
  occupancyPercent: number | null;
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
  workspaceMode: "personal" | "team";
  staffRole: TeamStaffRole | null;
  permissions: TeamPermissions;
}

export interface LedgerCategorySummaryDto {
  category: string;
  income: number;
  expense: number;
  openCredit: number;
  openDebt: number;
  count: number;
}

export interface LedgerListResultDto {
  entries: LedgerEntryDto[];
  totals: {
    income: number;
    expense: number;
    net: number;
    openCredit: number;
    openDebt: number;
  };
  summaryByCategory: LedgerCategorySummaryDto[];
  categories: string[];
}

export interface TopNoShowClientDto {
  clientKey: string;
  clientName: string | null;
  clientEmail: string | null;
  clientPhone: string | null;
  noShowCount: number;
  lastNoShowAt: string;
}

export interface StatsHeatmapDto {
  /** Active hour columns (e.g. [9, 10, ..., 20]). */
  hours: number[];
  /** 7 rows (0 = Monday .. 6 = Sunday), each row has counts matching `hours`. */
  grid: number[][];
  maxCount: number;
  peak: {
    dayIndex: number;
    hour: number;
    count: number;
  } | null;
}

export interface DetailedStatsDto {
  range: DetailedStatsRange;
  fromDateKey: string;
  toDateKey: string;
  timeZone: string;
  workspaceMode: "personal" | "team";
  permissions: TeamPermissions;
  kpis: {
    totalBookings: number;
    completedBookings: number;
    cancelledBookings: number;
    noShowBookings: number;
    noShowRate: number | null;
    cancelRate: number | null;
    lossRate: number | null;
    revenue: number | null;
    totalIncome: number | null;
    totalExpense: number | null;
    netCash: number | null;
    openCreditTotal: number | null;
    openDebtTotal: number | null;
  };
  dailyTrend: {
    dateKey: string;
    bookings: number;
    completed: number;
    cancelled: number;
    noShow: number;
    revenue: number | null;
  }[];
  heatmap: StatsHeatmapDto;
  services: {
    title: string;
    bookings: number;
    noShow: number;
    revenue: number | null;
  }[];
  staff:
    | {
        userId: number;
        name: string;
        bookings: number;
        completed: number;
        noShow: number;
        revenue: number | null;
      }[]
    | null;
  ledgerByCategory: LedgerCategorySummaryDto[];
  topNoShowClients: TopNoShowClientDto[];
  revenueSummary: {
    total: number;
    completedRevenue: number;
    confirmedRevenue: number;
    averageBookingValue: number;
  } | null;
  voiceConfirmation: VoiceConfirmationStatsDto;
}

export interface CustomerCrmContactDto {
  value: string;
  normalizedKey: string;
  isPrimary: boolean;
  bookingCount: number;
}

export interface CustomerCrmBookingDto {
  id: number;
  uid: string;
  dateKey: string;
  start: string;
  service: string;
  displayStatus: BookingDisplayStatus;
  price: number | null;
  noShow: boolean;
  creditStatus: "none" | "open" | "settled";
  creditAmount: number | null;
  note: string | null;
}

export interface CustomerLoyaltySettingsDto {
  enabled: boolean;
  targetVisits: number;
  rewardTitle: string;
  discountType: "percent" | "amount";
  discountValue: number | null;
  discountPercent: number | null;
  eventTypeIds: number[];
}

export interface CustomerLoyaltyProgressDto {
  enabled: boolean;
  completedCount: number;
  targetVisits: number;
  cycleProgress: number;
  remainingVisits: number;
  rewardsEarned: number;
  availableRewards: number;
  isRewardReady: boolean;
  rewardTitle: string;
  discountType: "percent" | "amount";
  discountValue: number | null;
  discountPercent: number | null;
  eventTypeIds: number[];
  tier: "new" | "regular" | "loyal";
}

export interface LoyaltyServiceOptionDto {
  id: number;
  title: string;
  price: number | null;
}

export interface CustomerCrmDto {
  id: string;
  contactKeys: string[];
  name: string;
  primaryPhone: string | null;
  primaryEmail: string | null;
  phones: CustomerCrmContactDto[];
  emails: CustomerCrmContactDto[];
  extraContactsCount: number;
  hasMergedIdentities: boolean;
  totalBookings: number;
  completedBookings: number;
  upcomingBookings: number;
  cancelledBookings: number;
  noShowCount: number;
  totalSpend: number | null;
  openCreditTotal: number | null;
  openCreditCount: number;
  settledCreditTotal: number | null;
  lastBookingAt: string | null;
  lastBookingDateKey: string | null;
  firstBookingAt: string | null;
  loyalty: CustomerLoyaltyProgressDto;
  note: string;
  noteUpdatedAt: string | null;
  recentBookings: CustomerCrmBookingDto[];
}

export interface CustomerCrmListResultDto {
  customers: CustomerCrmDto[];
  loyaltySettings: CustomerLoyaltySettingsDto;
  availableServices: LoyaltyServiceOptionDto[];
  summary: {
    totalCustomers: number;
    regularCount: number;
    openCreditCustomerCount: number;
    noShowCustomerCount: number;
    rewardReadyCount: number;
    mergedCustomerCount: number;
  };
  workspaceMode: "personal" | "team";
  permissions: TeamPermissions;
}
