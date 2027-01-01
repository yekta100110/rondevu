import crypto from "node:crypto";
import dayjs from "@rondevu/dayjs";
import { parseAppliedCouponFromMetadata } from "@rondevu/features/coupons/lib/couponMath";
import {
  CouponService,
  type DiscountCouponWithStats,
} from "@rondevu/features/coupons/services/CouponService";
import {
  type AvailabilityRule,
  bookingDisplayStatus,
  cappedPercent,
  priceFromMetadata,
  rateOneDecimal,
  workingIntervalsFor,
} from "@rondevu/features/dashboard/lib/dashboardMath";
import { localMinuteOfDay } from "@rondevu/features/dashboard/lib/viewUtils";
import type { DashboardScope } from "@rondevu/features/dashboard/types";
import {
  DEFAULT_ROLE_PERMISSIONS,
  FULL_TEAM_PERMISSIONS,
  type TeamPermissions,
  type TeamStaffRole,
} from "@rondevu/features/team-rbac/lib/permissions";
import {
  type ActiveWorkspaceAccess,
  TeamPermissionService,
} from "@rondevu/features/team-rbac/services/TeamPermissionService";
import { summarizeVoiceConfirmationCalls } from "@rondevu/features/voice-confirmation/services/VoiceConfirmationService";
import { contructEmailFromPhoneNumber } from "@rondevu/lib/contructEmailFromPhoneNumber";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import type { WorkspacePreference } from "@rondevu/lib/workspace";
import type { Prisma } from "@rondevu/prisma/client";
import { BookingStatus, PeriodType } from "@rondevu/prisma/enums";
import {
  type CustomerLoyaltySettings,
  type CustomerNoteEntry,
  type DashboardRecurringExpense,
  type DefaultBookingLimits,
  defaultBookingLimitsSchema,
  type RecurringExpenseFrequency,
} from "@rondevu/prisma/zod-utils";
import {
  buildCustomerCrmRecords,
  calculateLoyaltyDiscount,
  DEFAULT_LOYALTY_SETTINGS,
  isEventTypeEligibleForLoyalty,
  normalizeLoyaltySettings,
  parseAppliedLoyaltyFromMetadata,
  serializeAppliedLoyalty,
} from "../lib/customerCrmMath";
import { computeHomeFinance, resolveHomePeriodWindow } from "../lib/financeMath";
import {
  computeCurrentDueOccurrence,
  enrichRecurringExpenses,
  isPeriodAlreadyPosted,
} from "../lib/recurringExpenseMath";
import {
  type DashboardHomeRepository,
  extractContactKeys,
  type HomeBookingRow,
} from "../repositories/DashboardHomeRepository";
import type {
  AppliedLoyaltyDto,
  CustomerCrmListResultDto,
  CustomerLoyaltySettingsDto,
  DashboardHomeDto,
  DashboardPeriod,
  DetailedStatsDto,
  DetailedStatsRange,
  HomeBookingDto,
  HomeKpisDto,
  HomeMonthCellDto,
  LedgerCategorySummaryDto,
  LedgerEntryDto,
  LedgerEntryKind,
  LedgerEntryStatus,
  LedgerListResultDto,
  RecurringExpenseDto,
  StatsHeatmapDto,
  TopNoShowClientDto,
} from "../types";

export interface DashboardHomeViewer {
  id: number;
  timeZone: string;
  username: string | null;
  defaultScheduleId: number | null;
  workspacePref?: WorkspacePreference | null;
}

export interface DashboardHomePermissionResolver {
  resolveActiveWorkspaceAccess(
    userId: number,
    workspacePref?: WorkspacePreference | null
  ): Promise<ActiveWorkspaceAccess>;
}

const DEFAULT_WINDOW = { start: 9 * 60, end: 18 * 60 };
const PERIOD_BOOKING_LIMIT = 500;
const STATS_BOOKING_LIMIT = 2000;
const DEFAULT_CATEGORY_LABEL = "Genel";

function minuteOfDay(time: Date): number {
  return time.getUTCHours() * 60 + time.getUTCMinutes();
}

function dateKeyOfUtc(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

function localDateKey(date: Date, timeZone: string): string {
  return dayjs(date).tz(timeZone).format("YYYY-MM-DD");
}

function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

function normalizeCategory(category?: string | null): string | null {
  const trimmed = category?.trim();
  return trimmed && trimmed.length > 0 ? trimmed.slice(0, 60) : null;
}

function timelineWindow(
  working: { start: number; end: number }[],
  bookings: HomeBookingDto[]
): { start: number; end: number } {
  const starts = working.map((w) => w.start);
  const ends = working.map((w) => w.end);
  for (const b of bookings) {
    starts.push(b.startMinute);
    ends.push(Math.min(24 * 60, b.startMinute + b.durationMinutes));
  }
  if (starts.length === 0) return DEFAULT_WINDOW;
  const start = Math.floor(Math.min(...starts) / 60) * 60;
  const end = Math.ceil(Math.max(...ends) / 60) * 60;
  return end > start ? { start, end } : DEFAULT_WINDOW;
}

function redactFinanceKpis(kpis: HomeKpisDto): HomeKpisDto {
  return {
    ...kpis,
    revenue: 0,
    previousRevenue: 0,
    revenueDeltaPercent: null,
    totalIncome: 0,
    totalExpense: 0,
    netCash: 0,
    openCreditTotal: 0,
    openCreditCount: 0,
    periodOpenCredit: 0,
    openDebtTotal: 0,
    openDebtCount: 0,
  };
}

function summarizeLedgerByCategory(entries: LedgerEntryDto[]): LedgerCategorySummaryDto[] {
  const map = new Map<string, LedgerCategorySummaryDto>();
  for (const entry of entries) {
    const key = entry.category?.trim() || DEFAULT_CATEGORY_LABEL;
    const cur = map.get(key) ?? {
      category: key,
      income: 0,
      expense: 0,
      openCredit: 0,
      openDebt: 0,
      count: 0,
    };
    cur.count += 1;
    if (entry.kind === "income") {
      cur.income = roundMoney(cur.income + entry.amount);
    } else if (entry.kind === "expense") {
      cur.expense = roundMoney(cur.expense + entry.amount);
    } else if (entry.kind === "credit") {
      if (entry.status === "open") cur.openCredit = roundMoney(cur.openCredit + entry.amount);
      else cur.income = roundMoney(cur.income + entry.amount);
    } else if (entry.kind === "debt") {
      if (entry.status === "open") cur.openDebt = roundMoney(cur.openDebt + entry.amount);
      else cur.expense = roundMoney(cur.expense + entry.amount);
    }
    map.set(key, cur);
  }
  return Array.from(map.values()).sort(
    (a, b) =>
      b.income + b.expense + b.openCredit + b.openDebt - (a.income + a.expense + a.openCredit + a.openDebt)
  );
}

interface ResolvedViewerContext {
  workspaceMode: "personal" | "team";
  teamId?: number | null;
  staffRole: TeamStaffRole | null;
  permissions: TeamPermissions;
  scope: DashboardScope;
  ledgerOwnerId: number;
}

export class DashboardHomeService {
  private readonly permissionResolver?: DashboardHomePermissionResolver;

  constructor(
    private readonly repo: DashboardHomeRepository,
    permissionResolver?: DashboardHomePermissionResolver
  ) {
    const prismaClient = typeof repo.getPrismaClient === "function" ? repo.getPrismaClient() : undefined;
    this.permissionResolver =
      permissionResolver ?? (prismaClient ? new TeamPermissionService(prismaClient) : undefined);
  }

  private async resolveContext(viewer: DashboardHomeViewer): Promise<ResolvedViewerContext> {
    if (this.permissionResolver) {
      const access = await this.permissionResolver.resolveActiveWorkspaceAccess(
        viewer.id,
        viewer.workspacePref
      );
      if (access.mode === "team" && access.team) {
        const scope: DashboardScope = access.permissions.canViewAllBookings
          ? { userId: viewer.id, eventTypeIds: access.team.eventTypeIds }
          : { userId: viewer.id, eventTypeIds: [] };
        return {
          workspaceMode: "team",
          teamId: access.team.teamId,
          staffRole: access.team.staffRole,
          permissions: access.permissions,
          scope,
          ledgerOwnerId: access.team.teamOwnerId ?? viewer.id,
        };
      }
      return {
        workspaceMode: "personal",
        staffRole: null,
        permissions: { ...FULL_TEAM_PERMISSIONS },
        scope: { userId: viewer.id, eventTypeIds: [] },
        ledgerOwnerId: viewer.id,
      };
    }

    // Fail closed if team workspace is requested without an RBAC resolver.
    if (viewer.workspacePref?.mode === "team") {
      return {
        workspaceMode: "team",
        staffRole: "STAFF",
        permissions: { ...DEFAULT_ROLE_PERMISSIONS.STAFF },
        scope: { userId: viewer.id, eventTypeIds: [] },
        ledgerOwnerId: viewer.id,
      };
    }

    return {
      workspaceMode: "personal",
      staffRole: null,
      permissions: { ...FULL_TEAM_PERMISSIONS },
      scope: { userId: viewer.id, eventTypeIds: [] },
      ledgerOwnerId: viewer.id,
    };
  }

  private async loadAvailabilityRules(viewer: DashboardHomeViewer): Promise<AvailabilityRule[]> {
    const schedule = await this.repo.findScheduleAvailability({
      userId: viewer.id,
      scheduleId: viewer.defaultScheduleId,
    });
    if (!schedule) return [];
    return schedule.availability.map((a) => ({
      days: a.days,
      startMinute: minuteOfDay(a.startTime),
      endMinute: minuteOfDay(a.endTime),
      dateKey: dateKeyOfUtc(a.date),
    }));
  }

  private toHomeBookingDto(
    row: HomeBookingRow,
    ctx: {
      now: Date;
      viewerId: number;
      visits: Map<string, number>;
      historicalNoShows: Map<number, number>;
      timeZone: string;
      creditByBookingId: Map<number, LedgerEntryDto>;
      canViewFinance: boolean;
    }
  ): HomeBookingDto {
    const attendee = row.attendees[0];
    const noShow = row.noShowHost === true || attendee?.noShow === true;
    const credit = ctx.canViewFinance ? (ctx.creditByBookingId.get(row.id) ?? null) : null;
    const creditStatus: HomeBookingDto["creditStatus"] = credit
      ? credit.status === "open"
        ? "open"
        : "settled"
      : "none";

    return {
      id: row.id,
      uid: row.uid,
      start: row.startTime.toISOString(),
      end: row.endTime.toISOString(),
      dateKey: localDateKey(row.startTime, ctx.timeZone),
      startMinute: localMinuteOfDay(row.startTime, ctx.timeZone),
      durationMinutes: Math.max(0, Math.round((row.endTime.getTime() - row.startTime.getTime()) / 60000)),
      status: row.status,
      displayStatus: bookingDisplayStatus({ status: row.status, endTime: row.endTime, noShow }, ctx.now),
      noShow,
      historicalNoShowCount: ctx.historicalNoShows.get(row.id) ?? 0,
      creditStatus,
      creditEntryId: credit?.id ?? null,
      creditAmount: credit?.amount ?? null,
      clientName: attendee?.name ?? null,
      clientEmail: attendee?.email && !isSmsCalEmail(attendee.email) ? attendee.email : null,
      clientPhone: attendee?.phoneNumber ?? null,
      service: row.eventType?.title ?? row.title,
      price: (() => {
        if (!ctx.canViewFinance) return null;
        const coupon = parseAppliedCouponFromMetadata(row.metadata);
        if (coupon) return coupon.netAmount;
        const loyalty = parseAppliedLoyaltyFromMetadata(row.metadata);
        if (loyalty) return loyalty.netAmount;
        return row.eventType ? priceFromMetadata(row.eventType.metadata, ctx.now) : null;
      })(),
      appliedCoupon: ctx.canViewFinance ? parseAppliedCouponFromMetadata(row.metadata) : null,
      appliedLoyalty: ctx.canViewFinance ? parseAppliedLoyaltyFromMetadata(row.metadata) : null,
      visits: attendee ? (ctx.visits.get(attendee.email) ?? 1) : 1,
      note: row.description,
      isOwn: row.userId === ctx.viewerId,
    };
  }

  async getHome(
    viewer: DashboardHomeViewer,
    period: DashboardPeriod,
    now: Date = new Date()
  ): Promise<DashboardHomeDto> {
    const tz = viewer.timeZone;
    const win = resolveHomePeriodWindow(period, now, tz);
    const ctx = await this.resolveContext(viewer);
    const { scope, permissions, ledgerOwnerId } = ctx;

    const [rules, periodRows, prevRows, ledgerEntries, hasAnyBooking] = await Promise.all([
      this.loadAvailabilityRules(viewer),
      this.repo.findBookingsInRange({ scope, from: win.from, to: win.to, take: PERIOD_BOOKING_LIMIT }),
      this.repo.findBookingsInRange({
        scope,
        from: win.prevFrom,
        to: win.prevTo,
        take: PERIOD_BOOKING_LIMIT,
      }),
      permissions.canViewFinance ? this.repo.getUserLedger(ledgerOwnerId) : Promise.resolve([]),
      this.repo.existsInScope(scope),
    ]);

    const emails = Array.from(new Set(periodRows.flatMap((r) => r.attendees.map((a) => a.email))));
    const [visits, historicalNoShows] = await Promise.all([
      this.repo.countActiveByAttendeeEmail({ scope, emails, before: win.to }),
      typeof this.repo.countHistoricalNoShowsForBookings === "function"
        ? this.repo.countHistoricalNoShowsForBookings({ scope, bookings: periodRows })
        : Promise.resolve(new Map<number, number>()),
    ]);

    const emptyCreditMap = new Map<number, LedgerEntryDto>();
    const rawBookings = periodRows.map((r) =>
      this.toHomeBookingDto(r, {
        now,
        viewerId: viewer.id,
        visits,
        historicalNoShows,
        timeZone: tz,
        creditByBookingId: emptyCreditMap,
        canViewFinance: permissions.canViewFinance,
      })
    );
    const rawPrevBookings = prevRows.map((r) =>
      this.toHomeBookingDto(r, {
        now,
        viewerId: viewer.id,
        visits: new Map(),
        historicalNoShows: new Map(),
        timeZone: tz,
        creditByBookingId: emptyCreditMap,
        canViewFinance: permissions.canViewFinance,
      })
    );

    const finance = computeHomeFinance({
      bookings: rawBookings,
      prevBookings: rawPrevBookings,
      ledgerEntries,
      periodStartKey: win.periodStartKey,
      periodEndKey: win.periodEndKey,
      prevStartKey: win.prevStartKey,
      prevEndKey: win.prevEndKey,
    });

    const bookings: HomeBookingDto[] = rawBookings.map((b) => {
      if (!permissions.canViewFinance) {
        return {
          ...b,
          price: null,
          creditStatus: "none",
          creditEntryId: null,
          creditAmount: null,
        };
      }
      const credit = finance.creditByBookingId.get(b.id) ?? null;
      return {
        ...b,
        creditStatus: credit ? (credit.status === "open" ? "open" : "settled") : "none",
        creditEntryId: credit?.id ?? null,
        creditAmount: credit?.amount ?? null,
      };
    });

    const workingIntervals = workingIntervalsFor(rules, win.todayDateKey);
    const weekWorkingIntervals =
      period === "week" ? win.weekKeys.flatMap((k) => workingIntervalsFor(rules, k)) : workingIntervals;

    const bookingsByDate = new Map<string, { count: number; minutes: number }>();
    for (const b of bookings) {
      if (b.displayStatus === "cancelled") continue;
      const cur = bookingsByDate.get(b.dateKey) ?? { count: 0, minutes: 0 };
      cur.count += 1;
      cur.minutes += b.durationMinutes;
      bookingsByDate.set(b.dateKey, cur);
    }

    const monthCells: HomeMonthCellDto[] = win.monthGridKeys.map((cell) => {
      const dayStats = bookingsByDate.get(cell.dateKey) ?? { count: 0, minutes: 0 };
      const workingMinutes = workingIntervalsFor(rules, cell.dateKey).reduce(
        (acc, interval) => acc + (interval.end - interval.start),
        0
      );
      return {
        dateKey: cell.dateKey,
        dayOfMonth: cell.dayOfMonth,
        inCurrentMonth: cell.inCurrentMonth,
        bookingCount: dayStats.count,
        workingMinutes,
        bookedMinutes: dayStats.minutes,
        occupancyPercent: cappedPercent(dayStats.minutes, workingMinutes),
      };
    });

    const periodDateKeys =
      period === "today"
        ? [win.todayDateKey]
        : period === "week"
          ? win.weekKeys
          : monthCells.filter((c) => c.inCurrentMonth).map((c) => c.dateKey);

    let periodWorkingMinutes = 0;
    let periodBookedMinutes = 0;
    for (const dk of periodDateKeys) {
      periodWorkingMinutes += workingIntervalsFor(rules, dk).reduce(
        (acc, interval) => acc + (interval.end - interval.start),
        0
      );
      periodBookedMinutes += bookingsByDate.get(dk)?.minutes ?? 0;
    }

    const rawKpis: HomeKpisDto = {
      ...finance.kpis,
      bookedMinutes: periodBookedMinutes,
      workingMinutes: periodWorkingMinutes,
      occupancyPercent: cappedPercent(periodBookedMinutes, periodWorkingMinutes),
    };

    return {
      period,
      timeZone: tz,
      username: viewer.username,
      hasAnyBooking: hasAnyBooking || (permissions.canViewFinance && ledgerEntries.length > 0),
      now: now.toISOString(),
      nowMinute: win.nowMinute,
      todayDateKey: win.todayDateKey,
      periodStartKey: win.periodStartKey,
      periodEndKey: win.periodEndKey,
      window: timelineWindow(weekWorkingIntervals, bookings),
      workingIntervals,
      weekKeys: win.weekKeys,
      monthCells,
      kpis: permissions.canViewFinance ? rawKpis : redactFinanceKpis(rawKpis),
      bookings,
      ledgerEntries: permissions.canViewFinance ? ledgerEntries : [],
      cashRows: permissions.canViewFinance ? finance.cashRows : [],
      workspaceMode: ctx.workspaceMode,
      staffRole: ctx.staffRole,
      permissions,
    };
  }

  async markBookingNoShow(
    viewer: DashboardHomeViewer,
    input: { bookingId: number; noShow: boolean }
  ): Promise<{ bookingId: number; noShow: boolean; removedCreditEntryId: string | null }> {
    const ctx = await this.resolveContext(viewer);
    if (
      ctx.workspaceMode === "team" &&
      !ctx.permissions.canMarkNoShowOrDebt &&
      !ctx.permissions.canManageAllBookings
    ) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "no_show_permission_forbidden");
    }

    const booking = await this.repo.findBookingInScopeById(ctx.scope, input.bookingId);
    if (!booking) {
      throw new ErrorWithCode(ErrorCode.BookingNotFound, "Randevu bulunamadı.");
    }
    if (booking.status !== BookingStatus.ACCEPTED) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Yalnızca onaylanmış randevular katılmadı olarak işaretlenebilir."
      );
    }
    if (booking.startTime.getTime() > Date.now()) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Henüz başlamamış randevular katılmadı olarak işaretlenemez."
      );
    }

    const attendeeId = booking.attendees[0]?.id ?? null;
    await this.repo.updateBookingNoShow({
      bookingId: booking.id,
      attendeeId,
      noShow: input.noShow,
    });

    let removedCreditEntryId: string | null = null;
    if (input.noShow) {
      const ledger = await this.repo.getUserLedger(ctx.ledgerOwnerId);
      const openCredit = ledger.find(
        (e) => e.kind === "credit" && e.status === "open" && e.bookingId === booking.id
      );
      if (openCredit) {
        removedCreditEntryId = openCredit.id;
        await this.repo.saveUserLedger(
          ctx.ledgerOwnerId,
          ledger.filter((e) => e.id !== openCredit.id)
        );
      }
    }

    return { bookingId: booking.id, noShow: input.noShow, removedCreditEntryId };
  }

  async markBookingCredit(
    viewer: DashboardHomeViewer,
    input: { bookingId: number; amount?: number; note?: string; category?: string }
  ): Promise<LedgerEntryDto> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance && !ctx.permissions.canMarkNoShowOrDebt) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const booking = await this.repo.findBookingInScopeById(ctx.scope, input.bookingId);
    if (!booking) {
      throw new ErrorWithCode(ErrorCode.BookingNotFound, "Randevu bulunamadı.");
    }
    if (booking.status !== BookingStatus.ACCEPTED) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Yalnızca onaylanmış randevular için alacak kaydı oluşturulabilir."
      );
    }
    if (booking.startTime.getTime() > Date.now()) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "Henüz başlamamış randevular için alacak kaydı oluşturulamaz."
      );
    }

    const now = new Date();
    const appliedCoupon = parseAppliedCouponFromMetadata(booking.metadata);
    const appliedLoyalty = parseAppliedLoyaltyFromMetadata(booking.metadata);
    const fallbackPrice =
      appliedCoupon?.netAmount ??
      appliedLoyalty?.netAmount ??
      (booking.eventType ? priceFromMetadata(booking.eventType.metadata, now) : null);
    const resolvedAmount = input.amount !== undefined ? input.amount : (fallbackPrice ?? 0);
    if (!Number.isFinite(resolvedAmount) || resolvedAmount <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Alacak tutarı 0'dan büyük olmalıdır.");
    }

    const attendee = booking.attendees[0] ?? null;
    if (booking.noShowHost || attendee?.noShow) {
      await this.repo.updateBookingNoShow({
        bookingId: booking.id,
        attendeeId: attendee?.id ?? null,
        noShow: false,
      });
    }

    const ledger = await this.repo.getUserLedger(ctx.ledgerOwnerId);
    const existingIdx = ledger.findIndex((e) => e.kind === "credit" && e.bookingId === booking.id);
    const entry: LedgerEntryDto = {
      id: existingIdx >= 0 ? ledger[existingIdx].id : crypto.randomUUID(),
      kind: "credit",
      status: "open",
      amount: roundMoney(resolvedAmount),
      title: attendee?.name ?? booking.eventType?.title ?? booking.title,
      category: normalizeCategory(input.category) ?? "Alacak",
      note: input.note?.trim() || booking.eventType?.title || booking.title,
      dateKey: localDateKey(booking.startTime, viewer.timeZone),
      occurredAt: booking.startTime.toISOString(),
      settledAt: null,
      settledDateKey: null,
      bookingId: booking.id,
      bookingUid: booking.uid,
      clientName: attendee?.name ?? null,
      clientPhone: attendee?.phoneNumber ?? null,
    };

    const nextLedger =
      existingIdx >= 0 ? ledger.map((item, idx) => (idx === existingIdx ? entry : item)) : [entry, ...ledger];

    await this.repo.saveUserLedger(ctx.ledgerOwnerId, nextLedger);
    return entry;
  }

  async removeBookingCredit(
    viewer: DashboardHomeViewer,
    input: { bookingId: number }
  ): Promise<{ removed: boolean }> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance && !ctx.permissions.canMarkNoShowOrDebt) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const ledger = await this.repo.getUserLedger(ctx.ledgerOwnerId);
    const nextLedger = ledger.filter((e) => !(e.kind === "credit" && e.bookingId === input.bookingId));
    if (nextLedger.length === ledger.length) return { removed: false };
    await this.repo.saveUserLedger(ctx.ledgerOwnerId, nextLedger);
    return { removed: true };
  }

  async listLedger(
    viewer: DashboardHomeViewer,
    filter?: {
      kind?: LedgerEntryKind;
      status?: LedgerEntryStatus;
      category?: string;
      fromDateKey?: string;
      toDateKey?: string;
    }
  ): Promise<LedgerListResultDto> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canViewFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const allEntries = await this.repo.getUserLedger(ctx.ledgerOwnerId);
    const categorySet = new Set<string>();
    for (const e of allEntries) {
      if (e.category?.trim()) categorySet.add(e.category.trim());
    }

    const filtered = allEntries.filter((entry) => {
      if (filter?.kind && entry.kind !== filter.kind) return false;
      if (filter?.status && entry.status !== filter.status) return false;
      if (filter?.category) {
        const entryCat = (entry.category?.trim() || DEFAULT_CATEGORY_LABEL).toLowerCase();
        if (entryCat !== filter.category.trim().toLowerCase()) return false;
      }
      if (filter?.fromDateKey && entry.dateKey < filter.fromDateKey) return false;
      if (filter?.toDateKey && entry.dateKey > filter.toDateKey) return false;
      return true;
    });

    let income = 0;
    let expense = 0;
    let openCredit = 0;
    let openDebt = 0;
    for (const entry of filtered) {
      if (entry.kind === "income") income += entry.amount;
      else if (entry.kind === "expense") expense += entry.amount;
      else if (entry.kind === "credit") {
        if (entry.status === "open") openCredit += entry.amount;
        else income += entry.amount;
      } else if (entry.kind === "debt") {
        if (entry.status === "open") openDebt += entry.amount;
        else expense += entry.amount;
      }
    }

    return {
      entries: filtered,
      totals: {
        income: roundMoney(income),
        expense: roundMoney(expense),
        net: roundMoney(income - expense),
        openCredit: roundMoney(openCredit),
        openDebt: roundMoney(openDebt),
      },
      summaryByCategory: summarizeLedgerByCategory(filtered),
      categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b, "tr")),
    };
  }

  async addLedgerEntry(
    viewer: DashboardHomeViewer,
    input: {
      kind: LedgerEntryKind;
      amount: number;
      title: string;
      category?: string | null;
      note?: string;
      dateKey?: string;
    }
  ): Promise<LedgerEntryDto> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Tutar 0'dan büyük olmalıdır.");
    }
    const now = new Date();
    const dateKey = input.dateKey ?? localDateKey(now, viewer.timeZone);
    const isReceivableOrDebt = input.kind === "credit" || input.kind === "debt";
    const entry: LedgerEntryDto = {
      id: crypto.randomUUID(),
      kind: input.kind,
      status: isReceivableOrDebt ? "open" : "settled",
      amount: roundMoney(input.amount),
      title: input.title.trim(),
      category: normalizeCategory(input.category),
      note: input.note?.trim() || null,
      dateKey,
      occurredAt: now.toISOString(),
      settledAt: isReceivableOrDebt ? null : now.toISOString(),
      settledDateKey: isReceivableOrDebt ? null : dateKey,
      bookingId: null,
      bookingUid: null,
      clientName: input.kind === "credit" ? input.title.trim() : null,
      clientPhone: null,
    };

    const ledger = await this.repo.getUserLedger(ctx.ledgerOwnerId);
    await this.repo.saveUserLedger(ctx.ledgerOwnerId, [entry, ...ledger]);
    return entry;
  }

  async updateLedgerEntry(
    viewer: DashboardHomeViewer,
    input: {
      entryId: string;
      title?: string;
      amount?: number;
      category?: string | null;
      note?: string | null;
      dateKey?: string;
    }
  ): Promise<LedgerEntryDto> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const ledger = await this.repo.getUserLedger(ctx.ledgerOwnerId);
    const target = ledger.find((e) => e.id === input.entryId);
    if (!target) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Kayıt bulunamadı.");
    }
    if (input.amount !== undefined && (!Number.isFinite(input.amount) || input.amount <= 0)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Tutar 0'dan büyük olmalıdır.");
    }

    const updated: LedgerEntryDto = {
      ...target,
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.amount !== undefined ? { amount: roundMoney(input.amount) } : {}),
      ...(input.category !== undefined ? { category: normalizeCategory(input.category) } : {}),
      ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
      ...(input.dateKey !== undefined ? { dateKey: input.dateKey } : {}),
    };

    await this.repo.saveUserLedger(
      ctx.ledgerOwnerId,
      ledger.map((e) => (e.id === input.entryId ? updated : e))
    );
    return updated;
  }

  async settleLedgerEntry(
    viewer: DashboardHomeViewer,
    input: { entryId: string; settled: boolean }
  ): Promise<LedgerEntryDto> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const ledger = await this.repo.getUserLedger(ctx.ledgerOwnerId);
    const target = ledger.find((e) => e.id === input.entryId);
    if (!target) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Kayıt bulunamadı.");
    }

    const now = new Date();
    const updated: LedgerEntryDto = {
      ...target,
      status: input.settled ? "settled" : "open",
      settledAt: input.settled ? now.toISOString() : null,
      settledDateKey: input.settled ? localDateKey(now, viewer.timeZone) : null,
    };

    await this.repo.saveUserLedger(
      ctx.ledgerOwnerId,
      ledger.map((e) => (e.id === input.entryId ? updated : e))
    );
    return updated;
  }

  async deleteLedgerEntry(
    viewer: DashboardHomeViewer,
    input: { entryId: string }
  ): Promise<{ deleted: boolean }> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const ledger = await this.repo.getUserLedger(ctx.ledgerOwnerId);
    const nextLedger = ledger.filter((e) => e.id !== input.entryId);
    if (nextLedger.length === ledger.length) return { deleted: false };
    await this.repo.saveUserLedger(ctx.ledgerOwnerId, nextLedger);
    return { deleted: true };
  }

  async getDetailedStats(
    viewer: DashboardHomeViewer,
    input: {
      range: DetailedStatsRange;
      fromDateKey?: string;
      toDateKey?: string;
    },
    now: Date = new Date()
  ): Promise<DetailedStatsDto> {
    const tz = viewer.timeZone;
    const ctx = await this.resolveContext(viewer);
    const { scope, permissions, ledgerOwnerId } = ctx;

    const localNow = dayjs(now).tz(tz).startOf("day");
    let startDay: dayjs.Dayjs;
    let endDayExclusive: dayjs.Dayjs;

    if (input.range === "custom" && input.fromDateKey && input.toDateKey) {
      startDay = dayjs.tz(input.fromDateKey, tz).startOf("day");
      endDayExclusive = dayjs.tz(input.toDateKey, tz).startOf("day").add(1, "day");
      if (!startDay.isValid() || !endDayExclusive.isValid() || !endDayExclusive.isAfter(startDay)) {
        throw new ErrorWithCode(ErrorCode.BadRequest, "Geçersiz tarih aralığı.");
      }
    } else {
      const days = input.range === "7d" ? 7 : input.range === "30d" ? 30 : input.range === "90d" ? 90 : 365;
      endDayExclusive = localNow.add(1, "day");
      startDay = endDayExclusive.subtract(days, "day");
    }

    const fromDateKey = startDay.format("YYYY-MM-DD");
    const toDateKey = endDayExclusive.subtract(1, "day").format("YYYY-MM-DD");
    const from = startDay.toDate();
    const to = endDayExclusive.toDate();

    const [bookingRows, ledgerEntries, noShowRows, voiceCallRows] = await Promise.all([
      this.repo.findBookingsInRange({
        scope,
        from,
        to,
        take: STATS_BOOKING_LIMIT,
        includeInactive: true,
      }),
      permissions.canViewFinance ? this.repo.getUserLedger(ledgerOwnerId) : Promise.resolve([]),
      typeof this.repo.findNoShowAttendeesInRange === "function"
        ? this.repo.findNoShowAttendeesInRange({ scope, from, to })
        : Promise.resolve([]),
      typeof this.repo.findVoiceConfirmationCallsInRange === "function"
        ? this.repo.findVoiceConfirmationCallsInRange({ scope, from, to })
        : Promise.resolve([]),
    ]);

    const creditByBookingId = new Map<number, LedgerEntryDto>();
    for (const entry of ledgerEntries) {
      if (entry.kind === "credit" && entry.bookingId !== null) {
        creditByBookingId.set(entry.bookingId, entry);
      }
    }

    let totalBookings = 0;
    let completedBookings = 0;
    let cancelledBookings = 0;
    let noShowBookings = 0;
    let bookingRevenue = 0;
    let completedRevenue = 0;
    let confirmedRevenue = 0;
    let paidRevenueBookings = 0;

    // 7 days (0=Mon .. 6=Sun) x 24 hours bucket matrix for heatmap
    const hourBuckets: number[][] = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
    let minActiveHour = 9;
    let maxActiveHour = 20;

    const trendByDate = new Map<
      string,
      { bookings: number; completed: number; cancelled: number; noShow: number; revenue: number }
    >();
    const serviceMap = new Map<string, { bookings: number; noShow: number; revenue: number }>();
    const staffMap = new Map<
      number,
      { userId: number; name: string; bookings: number; completed: number; noShow: number; revenue: number }
    >();

    for (const row of bookingRows) {
      const attendee = row.attendees[0];
      const noShow = row.noShowHost === true || attendee?.noShow === true;
      const displayStatus = bookingDisplayStatus({ status: row.status, endTime: row.endTime, noShow }, now);
      const dateKey = localDateKey(row.startTime, tz);

      if (displayStatus === "cancelled") {
        cancelledBookings += 1;
        const dayEntry = trendByDate.get(dateKey) ?? {
          bookings: 0,
          completed: 0,
          cancelled: 0,
          noShow: 0,
          revenue: 0,
        };
        dayEntry.cancelled += 1;
        trendByDate.set(dateKey, dayEntry);
        continue;
      }

      totalBookings += 1;
      const localStart = dayjs(row.startTime).tz(tz);
      const dayIndex = (localStart.day() + 6) % 7; // Mon=0 .. Sun=6
      const hour = localStart.hour();
      if (dayIndex >= 0 && dayIndex < 7 && hour >= 0 && hour < 24) {
        hourBuckets[dayIndex][hour] += 1;
        if (hour < minActiveHour) minActiveHour = hour;
        if (hour > maxActiveHour) maxActiveHour = hour;
      }

      const appliedCoupon = parseAppliedCouponFromMetadata(row.metadata);
      const appliedLoyalty = parseAppliedLoyaltyFromMetadata(row.metadata);
      const price =
        appliedCoupon?.netAmount ??
        appliedLoyalty?.netAmount ??
        (row.eventType ? (priceFromMetadata(row.eventType.metadata, now) ?? 0) : 0);
      const linkedCredit = creditByBookingId.get(row.id);
      const realizedAmount =
        !noShow && displayStatus !== "pending" && (!linkedCredit || linkedCredit.status !== "open")
          ? Math.max(0, price)
          : 0;

      if (noShow) noShowBookings += 1;
      else if (displayStatus === "completed") completedBookings += 1;
      if (permissions.canViewFinance) {
        bookingRevenue += realizedAmount;
        if (realizedAmount > 0) {
          paidRevenueBookings += 1;
          if (displayStatus === "completed") completedRevenue += realizedAmount;
          else if (displayStatus === "confirmed") confirmedRevenue += realizedAmount;
        }
      }

      const dayEntry = trendByDate.get(dateKey) ?? {
        bookings: 0,
        completed: 0,
        cancelled: 0,
        noShow: 0,
        revenue: 0,
      };
      dayEntry.bookings += 1;
      if (noShow) dayEntry.noShow += 1;
      else if (displayStatus === "completed") dayEntry.completed += 1;
      if (permissions.canViewFinance) dayEntry.revenue += realizedAmount;
      trendByDate.set(dateKey, dayEntry);

      const serviceTitle = row.eventType?.title ?? row.title;
      const svc = serviceMap.get(serviceTitle) ?? { bookings: 0, noShow: 0, revenue: 0 };
      svc.bookings += 1;
      if (noShow) svc.noShow += 1;
      if (permissions.canViewFinance) svc.revenue += realizedAmount;
      serviceMap.set(serviceTitle, svc);

      if (permissions.canViewTeamStats && row.userId !== null) {
        const hostName = row.user?.name || row.user?.username || `#${row.userId}`;
        const st = staffMap.get(row.userId) ?? {
          userId: row.userId,
          name: hostName,
          bookings: 0,
          completed: 0,
          noShow: 0,
          revenue: 0,
        };
        st.bookings += 1;
        if (noShow) st.noShow += 1;
        else if (displayStatus === "completed") st.completed += 1;
        if (permissions.canViewFinance) st.revenue += realizedAmount;
        staffMap.set(row.userId, st);
      }
    }

    const periodLedger = permissions.canViewFinance
      ? ledgerEntries.filter((e) => e.dateKey >= fromDateKey && e.dateKey <= toDateKey)
      : [];

    let manualIncome = 0;
    let totalExpense = 0;
    let openCreditTotal = 0;
    let openDebtTotal = 0;
    if (permissions.canViewFinance) {
      for (const e of periodLedger) {
        if (e.kind === "income") manualIncome += e.amount;
        else if (e.kind === "expense") totalExpense += e.amount;
        else if (e.kind === "debt" && e.status === "settled") totalExpense += e.amount;
      }
      for (const e of ledgerEntries) {
        if (e.kind === "credit" && e.status === "open") openCreditTotal += e.amount;
        if (e.kind === "debt" && e.status === "open") openDebtTotal += e.amount;
      }
    }

    const totalIncome = roundMoney(bookingRevenue + manualIncome);
    const netCash = roundMoney(totalIncome - totalExpense);

    // Aggregate top no-show clients in O(m) using Map keyed by canonical phone/email
    const clientNoShowMap = new Map<
      string,
      {
        clientName: string | null;
        clientEmail: string | null;
        clientPhone: string | null;
        bookingIds: Set<number>;
        lastNoShowAt: Date;
      }
    >();
    for (const row of noShowRows) {
      const { emailKey, phoneKey } = extractContactKeys(row);
      const clientKey = phoneKey
        ? `p:${phoneKey}`
        : emailKey
          ? `e:${emailKey}`
          : `e:${row.email.toLowerCase()}`;
      const existing = clientNoShowMap.get(clientKey);
      if (existing) {
        existing.bookingIds.add(row.bookingId);
        if (row.startTime > existing.lastNoShowAt) existing.lastNoShowAt = row.startTime;
        if (!existing.clientName && row.name) existing.clientName = row.name;
        if (!existing.clientPhone && row.phoneNumber) existing.clientPhone = row.phoneNumber;
      } else {
        clientNoShowMap.set(clientKey, {
          clientName: row.name,
          clientEmail: emailKey,
          clientPhone: row.phoneNumber,
          bookingIds: new Set([row.bookingId]),
          lastNoShowAt: row.startTime,
        });
      }
    }

    const topNoShowClients: TopNoShowClientDto[] = Array.from(clientNoShowMap.entries())
      .map(([clientKey, v]) => ({
        clientKey,
        clientName: v.clientName,
        clientEmail: v.clientEmail,
        clientPhone: v.clientPhone,
        noShowCount: v.bookingIds.size,
        lastNoShowAt: v.lastNoShowAt.toISOString(),
      }))
      .sort((a, b) => b.noShowCount - a.noShowCount || b.lastNoShowAt.localeCompare(a.lastNoShowAt))
      .slice(0, 20);

    const startHour = Math.max(0, Math.min(9, minActiveHour));
    const endHour = Math.min(23, Math.max(20, maxActiveHour));
    const hours: number[] = [];
    for (let h = startHour; h <= endHour; h++) {
      hours.push(h);
    }

    let maxCount = 0;
    let peak: StatsHeatmapDto["peak"] = null;
    const grid = hourBuckets.map((dayRow, dayIndex) =>
      hours.map((h) => {
        const count = dayRow[h] ?? 0;
        if (count > maxCount) {
          maxCount = count;
          peak = { dayIndex, hour: h, count };
        }
        return count;
      })
    );

    const totalWithCancelled = totalBookings + cancelledBookings;

    return {
      range: input.range,
      fromDateKey,
      toDateKey,
      timeZone: tz,
      workspaceMode: ctx.workspaceMode,
      permissions,
      kpis: {
        totalBookings,
        completedBookings,
        cancelledBookings,
        noShowBookings,
        noShowRate: rateOneDecimal(noShowBookings, noShowBookings + completedBookings),
        cancelRate: rateOneDecimal(cancelledBookings, totalWithCancelled),
        lossRate: rateOneDecimal(cancelledBookings + noShowBookings, totalWithCancelled),
        revenue: permissions.canViewFinance ? roundMoney(bookingRevenue) : null,
        totalIncome: permissions.canViewFinance ? totalIncome : null,
        totalExpense: permissions.canViewFinance ? roundMoney(totalExpense) : null,
        netCash: permissions.canViewFinance ? netCash : null,
        openCreditTotal: permissions.canViewFinance ? roundMoney(openCreditTotal) : null,
        openDebtTotal: permissions.canViewFinance ? roundMoney(openDebtTotal) : null,
      },
      dailyTrend: Array.from(trendByDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([dateKey, v]) => ({
          dateKey,
          bookings: v.bookings,
          completed: v.completed,
          cancelled: v.cancelled,
          noShow: v.noShow,
          revenue: permissions.canViewFinance ? roundMoney(v.revenue) : null,
        })),
      heatmap: {
        hours,
        grid,
        maxCount,
        peak,
      },
      services: Array.from(serviceMap.entries())
        .map(([title, v]) => ({
          title,
          bookings: v.bookings,
          noShow: v.noShow,
          revenue: permissions.canViewFinance ? roundMoney(v.revenue) : null,
        }))
        .sort((a, b) => b.bookings - a.bookings),
      staff: permissions.canViewTeamStats
        ? Array.from(staffMap.values())
            .map((s) => ({
              userId: s.userId,
              name: s.name,
              bookings: s.bookings,
              completed: s.completed,
              noShow: s.noShow,
              revenue: permissions.canViewFinance ? roundMoney(s.revenue) : null,
            }))
            .sort((a, b) => b.bookings - a.bookings)
        : null,
      ledgerByCategory: permissions.canViewFinance ? summarizeLedgerByCategory(periodLedger) : [],
      topNoShowClients,
      revenueSummary: permissions.canViewFinance
        ? {
            total: roundMoney(bookingRevenue),
            completedRevenue: roundMoney(completedRevenue),
            confirmedRevenue: roundMoney(confirmedRevenue),
            averageBookingValue:
              paidRevenueBookings > 0 ? roundMoney(bookingRevenue / paidRevenueBookings) : 0,
          }
        : null,
      voiceConfirmation: summarizeVoiceConfirmationCalls(voiceCallRows),
    };
  }

  async listRecurringExpenses(viewer: DashboardHomeViewer): Promise<{
    expenses: RecurringExpenseDto[];
    dueCount: number;
    monthlyEstimate: number;
  }> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canViewFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const todayDateKey = localDateKey(new Date(), viewer.timeZone || "UTC");
    const [rawExpenses, ledgerEntries] = await Promise.all([
      this.repo.getRecurringExpenses(ctx.ledgerOwnerId),
      this.repo.getUserLedger(ctx.ledgerOwnerId),
    ]);

    const enriched = enrichRecurringExpenses(rawExpenses, ledgerEntries, todayDateKey);
    const expenses: RecurringExpenseDto[] = enriched.map((e) => ({
      id: e.id,
      title: e.title,
      amount: e.amount,
      category: e.category ?? null,
      frequency: e.frequency,
      dayOfMonth: e.dayOfMonth ?? null,
      dayOfWeek: e.dayOfWeek ?? null,
      monthOfYear: e.monthOfYear ?? null,
      startDateKey: e.startDateKey,
      active: e.active,
      note: e.note ?? null,
      lastPostedDateKey: e.lastPostedDateKey ?? null,
      createdAt: e.createdAt,
      currentPeriodKey: e.currentPeriodKey,
      currentDueDateKey: e.currentDueDateKey,
      isDueNow: e.isDueNow,
      isPostedForCurrentPeriod: e.isPostedForCurrentPeriod,
      nextDueDateKey: e.nextDueDateKey,
    }));

    const dueCount = expenses.filter((e) => e.isDueNow).length;
    const monthlyEstimate = roundMoney(
      expenses
        .filter((e) => e.active)
        .reduce((acc, e) => {
          if (e.frequency === "monthly") return acc + e.amount;
          if (e.frequency === "weekly") return acc + e.amount * 4.33;
          return acc + e.amount / 12;
        }, 0)
    );

    return { expenses, dueCount, monthlyEstimate };
  }

  async createRecurringExpense(
    viewer: DashboardHomeViewer,
    input: {
      title: string;
      amount: number;
      category?: string | null;
      frequency: RecurringExpenseFrequency;
      dayOfMonth?: number | null;
      dayOfWeek?: number | null;
      monthOfYear?: number | null;
      startDateKey?: string;
      note?: string | null;
    }
  ): Promise<DashboardRecurringExpense> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Tutar 0'dan büyük olmalıdır.");
    }

    const now = new Date();
    const startDateKey = input.startDateKey ?? localDateKey(now, viewer.timeZone || "UTC");
    const entry: DashboardRecurringExpense = {
      id: crypto.randomUUID(),
      title: input.title.trim(),
      amount: roundMoney(input.amount),
      category: normalizeCategory(input.category) ?? "Sabit Gider",
      frequency: input.frequency,
      dayOfMonth:
        input.frequency === "weekly" ? null : (input.dayOfMonth ?? Number(startDateKey.slice(8, 10))),
      dayOfWeek: input.frequency === "weekly" ? (input.dayOfWeek ?? 1) : null,
      monthOfYear:
        input.frequency === "yearly" ? (input.monthOfYear ?? Number(startDateKey.slice(5, 7))) : null,
      startDateKey,
      active: true,
      note: input.note?.trim() || null,
      lastPostedDateKey: null,
      createdAt: now.toISOString(),
    };

    const existing = await this.repo.getRecurringExpenses(ctx.ledgerOwnerId);
    await this.repo.saveRecurringExpenses(ctx.ledgerOwnerId, [entry, ...existing]);
    return entry;
  }

  async updateRecurringExpense(
    viewer: DashboardHomeViewer,
    input: {
      expenseId: string;
      title?: string;
      amount?: number;
      category?: string | null;
      frequency?: RecurringExpenseFrequency;
      dayOfMonth?: number | null;
      dayOfWeek?: number | null;
      monthOfYear?: number | null;
      startDateKey?: string;
      note?: string | null;
      active?: boolean;
    }
  ): Promise<DashboardRecurringExpense> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const existing = await this.repo.getRecurringExpenses(ctx.ledgerOwnerId);
    const idx = existing.findIndex((e) => e.id === input.expenseId);
    if (idx === -1) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Tekrarlayan gider bulunamadı.");
    }
    if (input.amount !== undefined && (!Number.isFinite(input.amount) || input.amount <= 0)) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Tutar 0'dan büyük olmalıdır.");
    }

    const current = existing[idx];
    const nextFreq = input.frequency ?? current.frequency;
    const updated: DashboardRecurringExpense = {
      ...current,
      title: input.title !== undefined ? input.title.trim() : current.title,
      amount: input.amount !== undefined ? roundMoney(input.amount) : current.amount,
      category: input.category !== undefined ? normalizeCategory(input.category) : current.category,
      frequency: nextFreq,
      dayOfMonth:
        nextFreq === "weekly" ? null : input.dayOfMonth !== undefined ? input.dayOfMonth : current.dayOfMonth,
      dayOfWeek:
        nextFreq === "weekly"
          ? input.dayOfWeek !== undefined
            ? input.dayOfWeek
            : (current.dayOfWeek ?? 1)
          : null,
      monthOfYear:
        nextFreq === "yearly"
          ? input.monthOfYear !== undefined
            ? input.monthOfYear
            : current.monthOfYear
          : null,
      startDateKey: input.startDateKey ?? current.startDateKey,
      note: input.note !== undefined ? input.note?.trim() || null : current.note,
      active: input.active !== undefined ? input.active : current.active,
    };

    const next = [...existing];
    next[idx] = updated;
    await this.repo.saveRecurringExpenses(ctx.ledgerOwnerId, next);
    return updated;
  }

  async deleteRecurringExpense(viewer: DashboardHomeViewer, expenseId: string): Promise<{ deleted: true }> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const existing = await this.repo.getRecurringExpenses(ctx.ledgerOwnerId);
    const next = existing.filter((e) => e.id !== expenseId);
    if (next.length === existing.length) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Tekrarlayan gider bulunamadı.");
    }
    await this.repo.saveRecurringExpenses(ctx.ledgerOwnerId, next);
    return { deleted: true };
  }

  async postDueRecurringExpenses(
    viewer: DashboardHomeViewer,
    input?: { expenseId?: string; forceCurrentPeriod?: boolean }
  ): Promise<{ postedCount: number; entries: LedgerEntryDto[] }> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }

    const now = new Date();
    const todayDateKey = localDateKey(now, viewer.timeZone || "UTC");
    const [expenses, ledgerEntries] = await Promise.all([
      this.repo.getRecurringExpenses(ctx.ledgerOwnerId),
      this.repo.getUserLedger(ctx.ledgerOwnerId),
    ]);

    const targets = input?.expenseId
      ? expenses.filter((e) => e.id === input.expenseId)
      : expenses.filter((e) => e.active);

    const created: LedgerEntryDto[] = [];
    const updatedExpenses = [...expenses];

    for (const expense of targets) {
      if (!expense.active && !input?.expenseId) continue;
      const due = computeCurrentDueOccurrence(expense, todayDateKey);
      const periodKey =
        due?.periodKey ??
        (input?.forceCurrentPeriod
          ? expense.frequency === "monthly"
            ? todayDateKey.slice(0, 7)
            : expense.frequency === "yearly"
              ? todayDateKey.slice(0, 4)
              : todayDateKey
          : null);
      const dueDateKey = due?.dueDateKey ?? (input?.forceCurrentPeriod ? todayDateKey : null);
      if (!periodKey || !dueDateKey) continue;

      if (isPeriodAlreadyPosted(expense.id, periodKey, [...created, ...ledgerEntries])) {
        continue;
      }

      const newEntry: LedgerEntryDto = {
        id: crypto.randomUUID(),
        kind: "expense",
        status: "settled",
        amount: roundMoney(expense.amount),
        title: expense.title,
        category: normalizeCategory(expense.category) ?? "Sabit Gider",
        note: expense.note ?? null,
        dateKey: dueDateKey,
        occurredAt: now.toISOString(),
        settledAt: now.toISOString(),
        settledDateKey: dueDateKey,
        bookingId: null,
        bookingUid: null,
        clientName: null,
        clientPhone: null,
        recurringExpenseId: expense.id,
        recurringPeriodKey: periodKey,
      };
      created.push(newEntry);

      const expIdx = updatedExpenses.findIndex((e) => e.id === expense.id);
      if (expIdx !== -1) {
        updatedExpenses[expIdx] = {
          ...updatedExpenses[expIdx],
          lastPostedDateKey: dueDateKey,
        };
      }
    }

    if (created.length > 0) {
      await Promise.all([
        this.repo.saveUserLedger(ctx.ledgerOwnerId, [...created, ...ledgerEntries]),
        this.repo.saveRecurringExpenses(ctx.ledgerOwnerId, updatedExpenses),
      ]);
    }

    return { postedCount: created.length, entries: created };
  }

  async listCoupons(viewer: DashboardHomeViewer): Promise<DiscountCouponWithStats[]> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canViewFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }
    const couponService = new CouponService(this.repo.getPrismaClient());
    return couponService.listCoupons(ctx.ledgerOwnerId);
  }

  async createCoupon(
    viewer: DashboardHomeViewer,
    input: {
      code: string;
      discountType: "percent" | "amount";
      discountValue: number;
      active?: boolean;
      expiresAt?: string | null;
      allowRepeatPerCustomer?: boolean;
      maxTotalUses?: number | null;
    }
  ) {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }
    const couponService = new CouponService(this.repo.getPrismaClient());
    return couponService.createCoupon(ctx.ledgerOwnerId, input);
  }

  async updateCoupon(
    viewer: DashboardHomeViewer,
    input: {
      couponId: string;
      code?: string;
      discountType?: "percent" | "amount";
      discountValue?: number;
      active?: boolean;
      expiresAt?: string | null;
      allowRepeatPerCustomer?: boolean;
      maxTotalUses?: number | null;
    }
  ) {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }
    const couponService = new CouponService(this.repo.getPrismaClient());
    return couponService.updateCoupon(ctx.ledgerOwnerId, input);
  }

  async deleteCoupon(viewer: DashboardHomeViewer, couponId: string) {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "finance_permission_forbidden");
    }
    const couponService = new CouponService(this.repo.getPrismaClient());
    return couponService.deleteCoupon(ctx.ledgerOwnerId, couponId);
  }

  async getBookingLimits(viewer: DashboardHomeViewer): Promise<{
    minimumBookingNoticeHours: number;
    maxAdvanceDays: number | null;
    serviceCount: number;
  }> {
    const ctx = await this.resolveContext(viewer);
    const prisma = this.repo.getPrismaClient();
    const [ownerUser, services] = await Promise.all([
      prisma.user.findUnique({
        where: { id: ctx.ledgerOwnerId },
        select: { metadata: true },
      }),
      prisma.eventType.findMany({
        where: {
          OR: [
            { userId: viewer.id },
            ...(ctx.scope.eventTypeIds.length > 0 ? [{ id: { in: ctx.scope.eventTypeIds } }] : []),
          ],
        },
        select: {
          id: true,
          minimumBookingNotice: true,
          periodType: true,
          periodDays: true,
        },
        orderBy: { id: "asc" },
      }),
    ]);

    const rawMeta =
      ownerUser?.metadata && typeof ownerUser.metadata === "object" && !Array.isArray(ownerUser.metadata)
        ? (ownerUser.metadata as Record<string, unknown>)
        : {};
    const parsedDefault = defaultBookingLimitsSchema.safeParse(rawMeta.defaultBookingLimits);

    if (parsedDefault.success) {
      return {
        minimumBookingNoticeHours: parsedDefault.data.minimumBookingNoticeHours,
        maxAdvanceDays: parsedDefault.data.maxAdvanceDays,
        serviceCount: services.length,
      };
    }

    const first = services[0];
    const noticeHours = first ? Math.round((first.minimumBookingNotice ?? 0) / 60) : 2;
    const maxDays =
      first && first.periodType === PeriodType.ROLLING && first.periodDays ? first.periodDays : 30;

    return {
      minimumBookingNoticeHours: Math.max(0, Math.min(720, noticeHours)),
      maxAdvanceDays: maxDays,
      serviceCount: services.length,
    };
  }

  async updateBookingLimits(
    viewer: DashboardHomeViewer,
    input: {
      minimumBookingNoticeHours: number;
      maxAdvanceDays: number | null;
      applyToAllServices?: boolean;
    }
  ): Promise<{
    minimumBookingNoticeHours: number;
    maxAdvanceDays: number | null;
    updatedServiceCount: number;
  }> {
    const ctx = await this.resolveContext(viewer);
    if (ctx.workspaceMode === "team" && !ctx.permissions.canManageTeam) {
      throw new ErrorWithCode(
        ErrorCode.Forbidden,
        "Randevu kurallarını yalnızca işletme yöneticileri güncelleyebilir."
      );
    }
    const prisma = this.repo.getPrismaClient();

    const hours = Math.max(0, Math.min(720, Math.round(input.minimumBookingNoticeHours)));
    const maxDays =
      input.maxAdvanceDays !== null ? Math.max(1, Math.min(365, Math.round(input.maxAdvanceDays))) : null;

    const ownerUser = await prisma.user.findUnique({
      where: { id: ctx.ledgerOwnerId },
      select: { metadata: true },
    });
    const baseMeta =
      ownerUser?.metadata && typeof ownerUser.metadata === "object" && !Array.isArray(ownerUser.metadata)
        ? (ownerUser.metadata as Record<string, unknown>)
        : {};

    const nextLimits: DefaultBookingLimits = {
      minimumBookingNoticeHours: hours,
      maxAdvanceDays: maxDays,
    };

    await prisma.user.update({
      where: { id: ctx.ledgerOwnerId },
      data: {
        metadata: {
          ...baseMeta,
          defaultBookingLimits: nextLimits,
        },
      },
      select: { id: true },
    });

    let updatedServiceCount = 0;
    if (input.applyToAllServices !== false) {
      const updateResult = await prisma.eventType.updateMany({
        where: {
          OR: [
            { userId: viewer.id },
            ...(ctx.scope.eventTypeIds.length > 0 ? [{ id: { in: ctx.scope.eventTypeIds } }] : []),
          ],
        },
        data: {
          minimumBookingNotice: hours * 60,
          periodType: maxDays !== null ? PeriodType.ROLLING : PeriodType.UNLIMITED,
          periodDays: maxDays,
        },
      });
      updatedServiceCount = updateResult.count;
    }

    return {
      minimumBookingNoticeHours: hours,
      maxAdvanceDays: maxDays,
      updatedServiceCount,
    };
  }

  async listCustomers(viewer: DashboardHomeViewer): Promise<CustomerCrmListResultDto> {
    const ctx = await this.resolveContext(viewer);
    const { scope, ledgerOwnerId, permissions } = ctx;
    const tz = viewer.timeZone || "Europe/Istanbul";
    const now = new Date();

    const [bookingRows, ledgerEntries, savedLoyalty, savedNotes, scopeServices] = await Promise.all([
      this.repo.findBookingsForCustomers({ scope, take: 4000 }),
      permissions.canViewFinance ? this.repo.getUserLedger(ledgerOwnerId) : Promise.resolve([]),
      this.repo.getLoyaltySettings(ledgerOwnerId),
      this.repo.getCustomerNotes(ledgerOwnerId),
      this.repo.findServicesForScope(scope),
    ]);

    const loyaltySettings = normalizeLoyaltySettings(savedLoyalty ?? DEFAULT_LOYALTY_SETTINGS);
    const availableServices = scopeServices.map((s) => ({
      id: s.id,
      title: s.title,
      price: priceFromMetadata(s.metadata, now),
    }));

    const customers = buildCustomerCrmRecords({
      bookings: bookingRows,
      ledgerEntries,
      notes: savedNotes,
      loyaltySettings,
      now,
      formatDateKey: (d) => localDateKey(d, tz),
      canViewFinance: permissions.canViewFinance,
    });

    let regularCount = 0;
    let openCreditCustomerCount = 0;
    let noShowCustomerCount = 0;
    let rewardReadyCount = 0;
    let mergedCustomerCount = 0;

    for (const c of customers) {
      if (c.completedBookings >= 2) regularCount += 1;
      if ((c.openCreditTotal ?? 0) > 0) openCreditCustomerCount += 1;
      if (c.noShowCount > 0) noShowCustomerCount += 1;
      if (c.loyalty.isRewardReady) rewardReadyCount += 1;
      if (c.hasMergedIdentities) mergedCustomerCount += 1;
    }

    return {
      customers,
      loyaltySettings,
      availableServices,
      summary: {
        totalCustomers: customers.length,
        regularCount,
        openCreditCustomerCount,
        noShowCustomerCount,
        rewardReadyCount,
        mergedCustomerCount,
      },
      workspaceMode: ctx.workspaceMode,
      permissions,
    };
  }

  async updateLoyaltySettings(
    viewer: DashboardHomeViewer,
    input: {
      enabled: boolean;
      targetVisits: number;
      rewardTitle: string;
      discountType?: "percent" | "amount";
      discountValue?: number | null;
      discountPercent?: number | null;
      eventTypeIds?: number[];
    }
  ): Promise<CustomerLoyaltySettingsDto> {
    const ctx = await this.resolveContext(viewer);
    if (!ctx.permissions.canManageFinance && ctx.workspaceMode === "team") {
      throw new ErrorWithCode(ErrorCode.Forbidden, "loyalty_permission_forbidden");
    }

    const cleanedTitle = input.rewardTitle.trim();
    if (!cleanedTitle) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Ödül açıklaması boş olamaz.");
    }

    const normalized = normalizeLoyaltySettings({
      enabled: input.enabled,
      targetVisits: input.targetVisits,
      rewardTitle: cleanedTitle,
      discountType: input.discountType ?? "percent",
      discountValue:
        input.discountValue !== undefined ? input.discountValue : (input.discountPercent ?? null),
      discountPercent:
        (input.discountType ?? "percent") === "percent"
          ? (input.discountValue ?? input.discountPercent ?? null)
          : null,
      eventTypeIds: input.eventTypeIds ?? [],
    });

    const toSave: CustomerLoyaltySettings = {
      enabled: normalized.enabled,
      targetVisits: normalized.targetVisits,
      rewardTitle: normalized.rewardTitle,
      discountType: normalized.discountType,
      discountValue: normalized.discountValue,
      discountPercent: normalized.discountPercent,
      eventTypeIds: normalized.eventTypeIds,
    };

    await this.repo.saveLoyaltySettings(ctx.ledgerOwnerId, toSave);
    return normalized;
  }

  async saveCustomerNote(
    viewer: DashboardHomeViewer,
    input: {
      customerKey: string;
      contactKeys?: string[];
      note: string;
    }
  ): Promise<{ customerKey: string; note: string; updatedAt: string }> {
    const ctx = await this.resolveContext(viewer);
    if (
      ctx.workspaceMode === "team" &&
      !ctx.permissions.canManageAllBookings &&
      !ctx.permissions.canManageTeam
    ) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Müşteri notlarını güncelleme yetkiniz yok.");
    }
    const key = input.customerKey.trim().slice(0, 200);
    if (!key) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Geçersiz müşteri anahtarı.");
    }

    const cleanedNote = input.note.trim().slice(0, 1000);
    const normalizedContactKeys = Array.from(
      new Set([key, ...(input.contactKeys ?? []).map((k) => k.trim()).filter(Boolean)])
    ).slice(0, 24);
    const contactKeySet = new Set(normalizedContactKeys);

    const existingNotes = await this.repo.getCustomerNotes(ctx.ledgerOwnerId);
    const filtered = existingNotes.filter((entry) => {
      if (entry.customerKey === key || contactKeySet.has(entry.customerKey)) return false;
      for (const ck of entry.contactKeys ?? []) {
        if (contactKeySet.has(ck)) return false;
      }
      return true;
    });

    const updatedAt = new Date().toISOString();
    const nextNotes: CustomerNoteEntry[] = cleanedNote
      ? [
          {
            customerKey: key,
            contactKeys: normalizedContactKeys,
            note: cleanedNote,
            updatedAt,
          },
          ...filtered,
        ].slice(0, 2000)
      : filtered;

    await this.repo.saveCustomerNotes(ctx.ledgerOwnerId, nextNotes);
    return { customerKey: key, note: cleanedNote, updatedAt };
  }

  async resolveLoyaltyDiscountForEventType(input: {
    eventTypeId: number;
    attendeeEmail?: string | null;
    attendeePhone?: string | null;
  }): Promise<AppliedLoyaltyDto | null> {
    const et = await this.repo.findEventTypeForLoyalty(input.eventTypeId);
    if (!et || !et.ownerUserId) return null;

    const savedLoyalty = await this.repo.getLoyaltySettings(et.ownerUserId);
    const settings = normalizeLoyaltySettings(savedLoyalty);
    if (!settings.enabled || !settings.discountValue) return null;
    if (!isEventTypeEligibleForLoyalty(et.id, settings)) return null;

    const now = new Date();
    const originalPrice = priceFromMetadata(et.metadata, now);
    if (!originalPrice || originalPrice <= 0) return null;

    const contact = extractContactKeys({
      email: input.attendeeEmail,
      phoneNumber: input.attendeePhone,
    });
    if (!contact.emailKey && !contact.phoneKey) return null;

    const scope: DashboardScope = {
      userId: et.ownerUserId,
      eventTypeIds: et.teamEventTypeIds,
    };
    const bookings = await this.repo.findBookingsForCustomers({ scope, take: 4000 });
    const customers = buildCustomerCrmRecords({
      bookings,
      ledgerEntries: [],
      notes: [],
      loyaltySettings: settings,
      now,
      formatDateKey: (d) => localDateKey(d, "Europe/Istanbul"),
      canViewFinance: false,
    });

    const targetKeys = new Set<string>();
    if (contact.phoneKey) targetKeys.add(`p:${contact.phoneKey}`);
    if (contact.emailKey) targetKeys.add(`e:${contact.emailKey}`);

    const matched = customers.find((c) => c.contactKeys.some((ck) => targetKeys.has(ck)));
    if (!matched || !matched.loyalty.isRewardReady) return null;

    return calculateLoyaltyDiscount(originalPrice, settings);
  }

  async listManualBookingOptions(viewer: DashboardHomeViewer): Promise<{
    services: Array<{ id: number; title: string; length: number; price: number | null }>;
    customers: Array<{
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
      isLoyaltyRewardReady: boolean;
    }>;
    loyaltySettings: CustomerLoyaltySettingsDto;
    timeZone: string;
  }> {
    const ctx = await this.resolveContext(viewer);
    const tz = viewer.timeZone || "Europe/Istanbul";
    const now = new Date();

    const [scopeServices, bookingRows, savedLoyalty] = await Promise.all([
      this.repo.findServicesForScope(ctx.scope),
      this.repo.findBookingsForCustomers({ scope: ctx.scope, take: 1500 }),
      this.repo.getLoyaltySettings(ctx.ledgerOwnerId),
    ]);

    const loyaltySettings = normalizeLoyaltySettings(savedLoyalty ?? DEFAULT_LOYALTY_SETTINGS);
    const crmCustomers = buildCustomerCrmRecords({
      bookings: bookingRows,
      ledgerEntries: [],
      notes: [],
      loyaltySettings,
      now,
      formatDateKey: (d) => localDateKey(d, tz),
      canViewFinance: false,
    });

    return {
      services: scopeServices.map((s) => ({
        id: s.id,
        title: s.title,
        length: s.length,
        price: priceFromMetadata(s.metadata, now),
      })),
      customers: crmCustomers.slice(0, 120).map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.primaryPhone,
        email: c.primaryEmail,
        isLoyaltyRewardReady: c.loyalty.isRewardReady,
      })),
      loyaltySettings,
      timeZone: tz,
    };
  }

  async createManualBooking(
    viewer: DashboardHomeViewer,
    input: {
      eventTypeId: number;
      dateKey: string;
      startTimeHHMM: string;
      customerName: string;
      customerPhone?: string | null;
      customerEmail?: string | null;
      note?: string | null;
      applyLoyaltyDiscount?: boolean;
      staffUserId?: number | null;
    }
  ): Promise<{ id: number; uid: string; appliedLoyalty: AppliedLoyaltyDto | null }> {
    const ctx = await this.resolveContext(viewer);
    const tz = viewer.timeZone || "Europe/Istanbul";

    const services = await this.repo.findServicesForScope(ctx.scope);
    const service = services.find((s) => s.id === input.eventTypeId);
    if (!service) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Seçilen hizmet bulunamadı.");
    }

    const cleanedName = input.customerName.trim();
    if (!cleanedName) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Müşteri adı zorunludur.");
    }

    const rawPhone = input.customerPhone?.trim() || null;
    const normalizedPhone = rawPhone ? (normalizePhoneNumber(rawPhone, "twilio") ?? rawPhone) : null;
    const rawEmail = input.customerEmail?.trim().toLowerCase() || null;
    const cleanEmail = rawEmail && !isSmsCalEmail(rawEmail) ? rawEmail : null;

    if (!normalizedPhone && !cleanEmail) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Telefon numarası veya e-posta adresi gereklidir.");
    }

    const attendeeEmail = cleanEmail ?? contructEmailFromPhoneNumber(normalizedPhone!);

    const localStart = dayjs.tz(`${input.dateKey} ${input.startTimeHHMM}`, "YYYY-MM-DD HH:mm", tz);
    if (!localStart.isValid()) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Geçersiz tarih veya saat.");
    }
    const startDate = localStart.toDate();
    const durationMin = Math.max(5, service.length || 30);
    const endDate = new Date(startDate.getTime() + durationMin * 60_000);

    let appliedLoyalty: AppliedLoyaltyDto | null = null;
    if (input.applyLoyaltyDiscount !== false) {
      appliedLoyalty = await this.resolveLoyaltyDiscountForEventType({
        eventTypeId: service.id,
        attendeeEmail,
        attendeePhone: normalizedPhone,
      });
    }

    const metadata: Prisma.InputJsonObject = {
      manualBooking: true,
      ...(appliedLoyalty
        ? { appliedLoyalty: serializeAppliedLoyalty(appliedLoyalty) as Prisma.InputJsonValue }
        : {}),
    };

    const uid = `m_${crypto.randomBytes(9).toString("base64url")}`;
    let hostUserId = service.userId ?? viewer.id;
    if (input.staffUserId && input.staffUserId !== viewer.id) {
      if (
        ctx.workspaceMode !== "team" ||
        !ctx.teamId ||
        (!ctx.permissions.canManageAllBookings && !ctx.permissions.canManageTeam)
      ) {
        throw new ErrorWithCode(ErrorCode.Forbidden, "Bu personel adına randevu oluşturma yetkiniz yok.");
      }
      const isMember =
        typeof this.repo.isTeamMember === "function"
          ? await this.repo.isTeamMember(ctx.teamId, input.staffUserId)
          : false;
      if (!isMember) {
        throw new ErrorWithCode(ErrorCode.BadRequest, "Seçilen personel bu ekibin üyesi değil.");
      }
      hostUserId = input.staffUserId;
    } else if (input.staffUserId === viewer.id) {
      hostUserId = viewer.id;
    }
    const created = await this.repo.createManualBooking({
      uid,
      userId: hostUserId,
      eventTypeId: service.id,
      title: `${service.title} - ${cleanedName}`,
      description: input.note?.trim() || null,
      startTime: startDate,
      endTime: endDate,
      attendeeName: cleanedName,
      attendeeEmail,
      attendeePhone: normalizedPhone,
      timeZone: tz,
      metadata,
    });

    return {
      id: created.id,
      uid: created.uid,
      appliedLoyalty,
    };
  }
}
