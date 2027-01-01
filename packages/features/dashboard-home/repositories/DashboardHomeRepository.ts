import type { DashboardScope } from "@rondevu/features/dashboard/types";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import type { PrismaClient } from "@rondevu/prisma";
import type { Prisma } from "@rondevu/prisma/client";
import { BookingStatus, MembershipRole } from "@rondevu/prisma/enums";
import {
  type CustomerLoyaltySettings,
  type CustomerNoteEntry,
  customerLoyaltySettingsSchema,
  customerNoteSchema,
  type DashboardRecurringExpense,
  dashboardLedgerEntrySchema,
  dashboardRecurringExpenseSchema,
} from "@rondevu/prisma/zod-utils";
import { z } from "zod";
import type { LedgerEntryDto } from "../types";

const INACTIVE_STATUSES = [BookingStatus.CANCELLED, BookingStatus.REJECTED];

const homeBookingSelect = {
  id: true,
  uid: true,
  title: true,
  description: true,
  startTime: true,
  endTime: true,
  status: true,
  userId: true,
  noShowHost: true,
  eventTypeId: true,
  metadata: true,
  user: { select: { id: true, name: true, username: true } },
  eventType: { select: { title: true, metadata: true } },
  attendees: {
    select: { id: true, name: true, email: true, phoneNumber: true, noShow: true },
    orderBy: { id: "asc" },
    take: 1,
  },
} satisfies Prisma.BookingSelect;

export type HomeBookingRow = Prisma.BookingGetPayload<{ select: typeof homeBookingSelect }>;

export interface NoShowAttendeeRow {
  bookingId: number;
  startTime: Date;
  name: string | null;
  email: string;
  phoneNumber: string | null;
}

function normalizeEmailKey(email?: string | null): string | null {
  if (!email) return null;
  const trimmed = email.trim().toLowerCase();
  if (!trimmed || isSmsCalEmail(trimmed)) return null;
  return trimmed;
}

function normalizePhoneKey10(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : null;
}

export function extractContactKeys(attendee: { email?: string | null; phoneNumber?: string | null }): {
  emailKey: string | null;
  phoneKey: string | null;
} {
  const emailKey = normalizeEmailKey(attendee.email);
  let phoneKey = normalizePhoneKey10(attendee.phoneNumber);
  if (!phoneKey && attendee.email && isSmsCalEmail(attendee.email)) {
    phoneKey = normalizePhoneKey10(attendee.email.split("@")[0]);
  }
  return { emailKey, phoneKey };
}

function scopeWhere(scope: DashboardScope): Prisma.BookingWhereInput {
  if (scope.eventTypeIds.length === 0) return { userId: scope.userId };
  return { OR: [{ userId: scope.userId }, { eventTypeId: { in: scope.eventTypeIds } }] };
}

const ledgerArraySchema = z.array(dashboardLedgerEntrySchema);
const recurringExpensesArraySchema = z.array(dashboardRecurringExpenseSchema);
const customerNotesArraySchema = z.array(customerNoteSchema);

function normalizeLoyaltySettings(raw: unknown): CustomerLoyaltySettings | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const parsed = customerLoyaltySettingsSchema.safeParse(record.loyaltySettings);
  return parsed.success ? parsed.data : null;
}

function normalizeCustomerNotes(raw: unknown): CustomerNoteEntry[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const record = raw as Record<string, unknown>;
  const parsed = customerNotesArraySchema.safeParse(record.customerNotes);
  return parsed.success ? parsed.data : [];
}

function normalizeLedgerEntries(raw: unknown): LedgerEntryDto[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const record = raw as Record<string, unknown>;
  const parsed = ledgerArraySchema.safeParse(record.dashboardLedger);
  if (!parsed.success) return [];
  return parsed.data.map((e) => ({
    id: e.id,
    kind: e.kind,
    status: e.status,
    amount: e.amount,
    title: e.title,
    category: e.category ?? null,
    note: e.note ?? null,
    dateKey: e.dateKey,
    occurredAt: e.occurredAt,
    settledAt: e.settledAt ?? null,
    settledDateKey: e.settledDateKey ?? null,
    bookingId: e.bookingId ?? null,
    bookingUid: e.bookingUid ?? null,
    clientName: e.clientName ?? null,
    clientPhone: e.clientPhone ?? null,
    recurringExpenseId: e.recurringExpenseId ?? null,
    recurringPeriodKey: e.recurringPeriodKey ?? null,
  }));
}

function normalizeRecurringExpenses(raw: unknown): DashboardRecurringExpense[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const record = raw as Record<string, unknown>;
  const parsed = recurringExpensesArraySchema.safeParse(record.dashboardRecurringExpenses);
  if (!parsed.success) return [];
  return parsed.data;
}

export class DashboardHomeRepository {
  constructor(private readonly prismaClient: PrismaClient) {}

  getPrismaClient(): PrismaClient {
    return this.prismaClient;
  }

  async findOwnedTeamEventTypeIds(userId: number): Promise<number[]> {
    const memberships = await this.prismaClient.membership.findMany({
      where: { userId, accepted: true, role: MembershipRole.OWNER },
      select: {
        team: { select: { eventTypes: { select: { id: true } } } },
      },
    });
    const ids: number[] = [];
    for (const m of memberships) {
      for (const et of m.team.eventTypes) {
        ids.push(et.id);
      }
    }
    return ids;
  }

  async existsInScope(scope: DashboardScope): Promise<boolean> {
    const row = await this.prismaClient.booking.findFirst({
      where: scopeWhere(scope),
      select: { id: true },
    });
    return row !== null;
  }

  async findBookingsInRange({
    scope,
    from,
    to,
    take,
    includeInactive = false,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
    take: number;
    includeInactive?: boolean;
  }): Promise<HomeBookingRow[]> {
    return this.prismaClient.booking.findMany({
      where: {
        ...scopeWhere(scope),
        startTime: { gte: from, lt: to },
        ...(includeInactive ? {} : { status: { notIn: INACTIVE_STATUSES } }),
      },
      select: homeBookingSelect,
      orderBy: { startTime: "asc" },
      take,
    });
  }

  async findBookingsForCustomers({
    scope,
    take = 4000,
  }: {
    scope: DashboardScope;
    take?: number;
  }): Promise<HomeBookingRow[]> {
    return this.prismaClient.booking.findMany({
      where: scopeWhere(scope),
      select: homeBookingSelect,
      orderBy: { startTime: "desc" },
      take,
    });
  }

  async findBookingInScopeById(scope: DashboardScope, bookingId: number): Promise<HomeBookingRow | null> {
    return this.prismaClient.booking.findFirst({
      where: {
        id: bookingId,
        ...scopeWhere(scope),
      },
      select: homeBookingSelect,
    });
  }

  async countActiveByAttendeeEmail({
    scope,
    emails,
    before,
  }: {
    scope: DashboardScope;
    emails: string[];
    before: Date;
  }): Promise<Map<string, number>> {
    if (emails.length === 0) return new Map();
    const rows = await this.prismaClient.attendee.groupBy({
      by: ["email"],
      where: {
        email: { in: emails },
        booking: { ...scopeWhere(scope), startTime: { lt: before }, status: { notIn: INACTIVE_STATUSES } },
      },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.email, r._count._all]));
  }

  /**
   * Batch-fetches historical NO_SHOW counts per booking in O(n + m) time using pre-indexed Maps
   * keyed by normalized email and last-10-digit phone number across the workspace scope.
   */
  async countHistoricalNoShowsForBookings({
    scope,
    bookings,
  }: {
    scope: DashboardScope;
    bookings: ReadonlyArray<{
      id: number;
      startTime: Date;
      attendees: ReadonlyArray<{ email: string; phoneNumber: string | null }>;
    }>;
  }): Promise<Map<number, number>> {
    const result = new Map<number, number>();
    if (bookings.length === 0) return result;

    const queryEmails = new Set<string>();
    const queryPhones = new Set<string>();

    for (const b of bookings) {
      for (const a of b.attendees) {
        if (a.email) {
          queryEmails.add(a.email.trim().toLowerCase());
        }
        const { phoneKey } = extractContactKeys(a);
        if (phoneKey) {
          queryPhones.add(phoneKey);
          queryPhones.add(`0${phoneKey}`);
          queryPhones.add(`+90${phoneKey}`);
          queryPhones.add(`90${phoneKey}`);
          queryEmails.add(`90${phoneKey}@sms.rondevu.org`);
        }
        if (a.phoneNumber?.trim()) {
          queryPhones.add(a.phoneNumber.trim());
        }
      }
    }

    const orConditions: Prisma.AttendeeWhereInput[] = [];
    if (queryEmails.size > 0) orConditions.push({ email: { in: Array.from(queryEmails) } });
    if (queryPhones.size > 0) orConditions.push({ phoneNumber: { in: Array.from(queryPhones) } });
    if (orConditions.length === 0) return result;

    const pastRows = await this.prismaClient.attendee.findMany({
      where: {
        OR: orConditions,
        booking: {
          ...scopeWhere(scope),
          status: { notIn: INACTIVE_STATUSES },
        },
        AND: [{ OR: [{ noShow: true }, { booking: { noShowHost: true } }] }],
      },
      select: {
        bookingId: true,
        email: true,
        phoneNumber: true,
        booking: { select: { startTime: true } },
      },
    });

    type PastEntry = { bookingId: number; startTimeMs: number };
    const byEmail = new Map<string, PastEntry[]>();
    const byPhone = new Map<string, PastEntry[]>();

    for (const row of pastRows) {
      if (!row.bookingId || !row.booking?.startTime) continue;
      const entry: PastEntry = { bookingId: row.bookingId, startTimeMs: row.booking.startTime.getTime() };
      const { emailKey, phoneKey } = extractContactKeys(row);
      if (emailKey) {
        const list = byEmail.get(emailKey) ?? [];
        list.push(entry);
        byEmail.set(emailKey, list);
      }
      if (phoneKey) {
        const list = byPhone.get(phoneKey) ?? [];
        list.push(entry);
        byPhone.set(phoneKey, list);
      }
    }

    for (const booking of bookings) {
      const bookingMs = booking.startTime.getTime();
      const matchedPastBookingIds = new Set<number>();

      for (const attendee of booking.attendees) {
        const { emailKey, phoneKey } = extractContactKeys(attendee);
        const visitList = (entries: PastEntry[] | undefined) => {
          if (!entries) return;
          for (const past of entries) {
            if (past.bookingId === booking.id) continue;
            if (past.startTimeMs >= bookingMs) continue;
            matchedPastBookingIds.add(past.bookingId);
          }
        };
        if (emailKey) visitList(byEmail.get(emailKey));
        if (phoneKey) visitList(byPhone.get(phoneKey));
      }

      result.set(booking.id, matchedPastBookingIds.size);
    }

    return result;
  }

  async findNoShowAttendeesInRange({
    scope,
    from,
    to,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
  }): Promise<NoShowAttendeeRow[]> {
    const rows = await this.prismaClient.attendee.findMany({
      where: {
        booking: {
          ...scopeWhere(scope),
          startTime: { gte: from, lt: to },
          status: { notIn: INACTIVE_STATUSES },
        },
        OR: [{ noShow: true }, { booking: { noShowHost: true } }],
      },
      select: {
        bookingId: true,
        name: true,
        email: true,
        phoneNumber: true,
        booking: { select: { startTime: true } },
      },
      orderBy: { id: "desc" },
      take: 1000,
    });

    const normalized: NoShowAttendeeRow[] = [];
    for (const row of rows) {
      if (!row.bookingId || !row.booking?.startTime) continue;
      normalized.push({
        bookingId: row.bookingId,
        startTime: row.booking.startTime,
        name: row.name,
        email: row.email,
        phoneNumber: row.phoneNumber,
      });
    }
    return normalized;
  }

  async findScheduleAvailability({ userId, scheduleId }: { userId: number; scheduleId: number | null }) {
    return this.prismaClient.schedule.findFirst({
      where: scheduleId ? { id: scheduleId, userId } : { userId },
      orderBy: { id: "asc" },
      select: {
        timeZone: true,
        availability: { select: { days: true, startTime: true, endTime: true, date: true } },
      },
    });
  }

  async updateBookingNoShow({
    bookingId,
    attendeeId,
    noShow,
  }: {
    bookingId: number;
    attendeeId: number | null;
    noShow: boolean;
  }): Promise<void> {
    if (attendeeId !== null) {
      await this.prismaClient.$transaction([
        this.prismaClient.attendee.update({
          where: { id: attendeeId },
          data: { noShow },
          select: { id: true },
        }),
        this.prismaClient.booking.update({
          where: { id: bookingId },
          data: { noShowHost: noShow ? undefined : false },
          select: { id: true },
        }),
      ]);
      return;
    }

    await this.prismaClient.booking.update({
      where: { id: bookingId },
      data: { noShowHost: noShow },
      select: { id: true },
    });
  }

  async getUserLedger(userId: number): Promise<LedgerEntryDto[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    return normalizeLedgerEntries(user?.metadata);
  }

  async saveUserLedger(userId: number, entries: LedgerEntryDto[]): Promise<LedgerEntryDto[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    const baseMeta =
      user?.metadata && typeof user.metadata === "object" && !Array.isArray(user.metadata)
        ? (user.metadata as Record<string, unknown>)
        : {};

    const nextMeta: Prisma.InputJsonObject = {
      ...baseMeta,
      dashboardLedger: entries.map((e) => ({ ...e })),
    };

    await this.prismaClient.user.update({
      where: { id: userId },
      data: { metadata: nextMeta },
      select: { id: true },
    });

    return entries;
  }

  async getRecurringExpenses(userId: number): Promise<DashboardRecurringExpense[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    return normalizeRecurringExpenses(user?.metadata);
  }

  async saveRecurringExpenses(
    userId: number,
    expenses: DashboardRecurringExpense[]
  ): Promise<DashboardRecurringExpense[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    const baseMeta =
      user?.metadata && typeof user.metadata === "object" && !Array.isArray(user.metadata)
        ? (user.metadata as Record<string, unknown>)
        : {};

    const nextMeta: Prisma.InputJsonObject = {
      ...baseMeta,
      dashboardRecurringExpenses: expenses.map((e) => ({ ...e })),
    };

    await this.prismaClient.user.update({
      where: { id: userId },
      data: { metadata: nextMeta },
      select: { id: true },
    });

    return expenses;
  }

  async getLoyaltySettings(userId: number): Promise<CustomerLoyaltySettings | null> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    return normalizeLoyaltySettings(user?.metadata);
  }

  async saveLoyaltySettings(
    userId: number,
    settings: CustomerLoyaltySettings
  ): Promise<CustomerLoyaltySettings> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    const baseMeta =
      user?.metadata && typeof user.metadata === "object" && !Array.isArray(user.metadata)
        ? (user.metadata as Record<string, unknown>)
        : {};

    const nextMeta: Prisma.InputJsonObject = {
      ...baseMeta,
      loyaltySettings: { ...settings },
    };

    await this.prismaClient.user.update({
      where: { id: userId },
      data: { metadata: nextMeta },
      select: { id: true },
    });

    return settings;
  }

  async getCustomerNotes(userId: number): Promise<CustomerNoteEntry[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    return normalizeCustomerNotes(user?.metadata);
  }

  async saveCustomerNotes(userId: number, notes: CustomerNoteEntry[]): Promise<CustomerNoteEntry[]> {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { metadata: true },
    });
    const baseMeta =
      user?.metadata && typeof user.metadata === "object" && !Array.isArray(user.metadata)
        ? (user.metadata as Record<string, unknown>)
        : {};

    const nextMeta: Prisma.InputJsonObject = {
      ...baseMeta,
      customerNotes: notes.map((n) => ({ ...n })),
    };

    await this.prismaClient.user.update({
      where: { id: userId },
      data: { metadata: nextMeta },
      select: { id: true },
    });

    return notes;
  }

  async findServicesForScope(scope: DashboardScope): Promise<
    Array<{
      id: number;
      title: string;
      length: number;
      metadata: unknown;
      userId: number | null;
      teamId: number | null;
    }>
  > {
    const where: Prisma.EventTypeWhereInput =
      scope.eventTypeIds.length > 0
        ? {
            OR: [{ id: { in: scope.eventTypeIds } }, { userId: scope.userId, teamId: null }],
            hidden: false,
          }
        : { userId: scope.userId, teamId: null, hidden: false };

    return this.prismaClient.eventType.findMany({
      where,
      select: {
        id: true,
        title: true,
        length: true,
        metadata: true,
        userId: true,
        teamId: true,
      },
      orderBy: [{ position: "desc" }, { id: "asc" }],
      take: 100,
    });
  }

  async findEventTypeForLoyalty(eventTypeId: number): Promise<{
    id: number;
    title: string;
    length: number;
    metadata: unknown;
    userId: number | null;
    teamId: number | null;
    ownerUserId: number | null;
    teamEventTypeIds: number[];
  } | null> {
    const et = await this.prismaClient.eventType.findUnique({
      where: { id: eventTypeId },
      select: {
        id: true,
        title: true,
        length: true,
        metadata: true,
        userId: true,
        teamId: true,
        team: {
          select: {
            members: {
              where: { accepted: true, role: { in: [MembershipRole.OWNER, MembershipRole.ADMIN] } },
              select: { userId: true, role: true },
              orderBy: { id: "asc" },
            },
            eventTypes: {
              select: { id: true },
            },
          },
        },
      },
    });
    if (!et) return null;

    let ownerUserId = et.userId;
    if (et.teamId && et.team) {
      const owner =
        et.team.members.find((m) => m.role === MembershipRole.OWNER) ?? et.team.members[0] ?? null;
      if (owner) ownerUserId = owner.userId;
    }

    return {
      id: et.id,
      title: et.title,
      length: et.length,
      metadata: et.metadata,
      userId: et.userId,
      teamId: et.teamId,
      ownerUserId,
      teamEventTypeIds: et.team ? et.team.eventTypes.map((e) => e.id) : [],
    };
  }

  async createManualBooking(input: {
    uid: string;
    userId: number;
    eventTypeId: number;
    title: string;
    description: string | null;
    startTime: Date;
    endTime: Date;
    attendeeName: string;
    attendeeEmail: string;
    attendeePhone: string | null;
    timeZone: string;
    metadata: Prisma.InputJsonObject;
  }): Promise<{ id: number; uid: string; startTime: Date; endTime: Date; title: string }> {
    return this.prismaClient.booking.create({
      data: {
        uid: input.uid,
        userId: input.userId,
        eventTypeId: input.eventTypeId,
        title: input.title,
        description: input.description,
        startTime: input.startTime,
        endTime: input.endTime,
        status: BookingStatus.ACCEPTED,
        smsReminderNumber: input.attendeePhone,
        metadata: input.metadata,
        responses: {
          name: input.attendeeName,
          email: input.attendeeEmail,
          ...(input.attendeePhone ? { attendeePhoneNumber: input.attendeePhone } : {}),
          ...(input.description ? { notes: input.description } : {}),
        },
        attendees: {
          create: {
            name: input.attendeeName,
            email: input.attendeeEmail,
            phoneNumber: input.attendeePhone,
            timeZone: input.timeZone,
            locale: "tr",
          },
        },
      },
      select: {
        id: true,
        uid: true,
        startTime: true,
        endTime: true,
        title: true,
      },
    });
  }

  async isTeamMember(teamId: number, userId: number): Promise<boolean> {
    const membership = await this.prismaClient.membership.findFirst({
      where: {
        teamId,
        userId,
        accepted: true,
      },
      select: { id: true },
    });
    return Boolean(membership);
  }

  async findVoiceConfirmationCallsInRange({
    scope,
    from,
    to,
  }: {
    scope: DashboardScope;
    from: Date;
    to: Date;
  }) {
    const bookingWhere =
      scope.eventTypeIds.length === 0
        ? { userId: scope.userId, startTime: { gte: from, lt: to } }
        : {
            OR: [{ userId: scope.userId }, { eventTypeId: { in: scope.eventTypeIds } }],
            startTime: { gte: from, lt: to },
          };

    return this.prismaClient.voiceConfirmationCall.findMany({
      where: { booking: bookingWhere },
      select: {
        bookingId: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
}
