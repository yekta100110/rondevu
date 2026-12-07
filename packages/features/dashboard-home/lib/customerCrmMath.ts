import { parseAppliedCouponFromMetadata } from "@rondevu/features/coupons/lib/couponMath";
import { bookingDisplayStatus, priceFromMetadata } from "@rondevu/features/dashboard/lib/dashboardMath";
import type { BookingDisplayStatus } from "@rondevu/features/dashboard/types";
import isSmsCalEmail from "@rondevu/lib/isSmsCalEmail";
import type { BookingStatus } from "@rondevu/prisma/enums";
import type { CustomerLoyaltySettings, CustomerNoteEntry } from "@rondevu/prisma/zod-utils";
import type {
  AppliedLoyaltyDto,
  CustomerCrmBookingDto,
  CustomerCrmContactDto,
  CustomerCrmDto,
  CustomerLoyaltyProgressDto,
  CustomerLoyaltySettingsDto,
  LedgerEntryDto,
} from "../types";

export const DEFAULT_LOYALTY_SETTINGS: CustomerLoyaltySettingsDto = {
  enabled: false,
  targetVisits: 5,
  rewardTitle: "5. randevuda %20 indirim",
  discountType: "percent",
  discountValue: 20,
  discountPercent: 20,
  eventTypeIds: [],
};

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function normalizeLoyaltySettings(
  raw?: Partial<CustomerLoyaltySettings> | null
): CustomerLoyaltySettingsDto {
  if (!raw) return { ...DEFAULT_LOYALTY_SETTINGS, eventTypeIds: [] };
  const discountType: "percent" | "amount" = raw.discountType === "amount" ? "amount" : "percent";
  const rawValue =
    raw.discountValue !== undefined && raw.discountValue !== null
      ? raw.discountValue
      : raw.discountPercent !== undefined && raw.discountPercent !== null
        ? raw.discountPercent
        : null;
  const discountValue =
    rawValue !== null && Number.isFinite(rawValue) && rawValue > 0
      ? discountType === "percent"
        ? Math.max(1, Math.min(100, Math.round(rawValue)))
        : roundMoney(rawValue)
      : null;

  const eventTypeIds = Array.isArray(raw.eventTypeIds)
    ? Array.from(new Set(raw.eventTypeIds.filter((id) => Number.isInteger(id) && id > 0)))
    : [];

  return {
    enabled: Boolean(raw.enabled),
    targetVisits: Math.max(
      2,
      Math.min(50, Math.round(raw.targetVisits ?? DEFAULT_LOYALTY_SETTINGS.targetVisits))
    ),
    rewardTitle: (raw.rewardTitle?.trim() || DEFAULT_LOYALTY_SETTINGS.rewardTitle).slice(0, 120),
    discountType,
    discountValue,
    discountPercent: discountType === "percent" ? discountValue : null,
    eventTypeIds,
  };
}

export function isEventTypeEligibleForLoyalty(
  eventTypeId: number | null | undefined,
  settings: Pick<CustomerLoyaltySettingsDto, "eventTypeIds">
): boolean {
  if (!settings.eventTypeIds || settings.eventTypeIds.length === 0) return true;
  if (!eventTypeId) return false;
  return settings.eventTypeIds.includes(eventTypeId);
}

export function calculateLoyaltyDiscount(
  originalAmount: number,
  settings: CustomerLoyaltySettingsDto
): AppliedLoyaltyDto | null {
  if (!settings.enabled || !settings.discountValue || settings.discountValue <= 0) return null;
  const safeOriginal = Math.max(0, roundMoney(originalAmount));
  if (safeOriginal <= 0) return null;

  const discountAmount =
    settings.discountType === "percent"
      ? roundMoney((safeOriginal * Math.max(1, Math.min(100, settings.discountValue))) / 100)
      : roundMoney(Math.min(safeOriginal, Math.max(0, settings.discountValue)));

  if (discountAmount <= 0) return null;

  return {
    discountType: settings.discountType,
    discountValue: settings.discountValue,
    originalAmount: safeOriginal,
    discountAmount,
    netAmount: roundMoney(Math.max(0, safeOriginal - discountAmount)),
    rewardTitle: settings.rewardTitle,
    targetVisits: settings.targetVisits,
  };
}

export function parseAppliedLoyaltyFromMetadata(metadata: unknown): AppliedLoyaltyDto | null {
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  let raw = (metadata as Record<string, unknown>).appliedLoyalty;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const discountType =
    r.discountType === "amount" ? "amount" : r.discountType === "percent" ? "percent" : null;
  if (!discountType) return null;
  const discountValue = typeof r.discountValue === "number" ? r.discountValue : NaN;
  const originalAmount = typeof r.originalAmount === "number" ? r.originalAmount : NaN;
  const discountAmount = typeof r.discountAmount === "number" ? r.discountAmount : NaN;
  const netAmount = typeof r.netAmount === "number" ? r.netAmount : NaN;
  const targetVisits = typeof r.targetVisits === "number" ? r.targetVisits : 5;
  const rewardTitle = typeof r.rewardTitle === "string" ? r.rewardTitle : "";
  if (
    !Number.isFinite(discountValue) ||
    !Number.isFinite(originalAmount) ||
    !Number.isFinite(discountAmount) ||
    !Number.isFinite(netAmount)
  ) {
    return null;
  }
  return {
    discountType,
    discountValue,
    originalAmount,
    discountAmount,
    netAmount,
    rewardTitle,
    targetVisits,
  };
}

export function serializeAppliedLoyalty(applied: AppliedLoyaltyDto): Record<string, unknown> {
  return {
    discountType: applied.discountType,
    discountValue: applied.discountValue,
    originalAmount: applied.originalAmount,
    discountAmount: applied.discountAmount,
    netAmount: applied.netAmount,
    rewardTitle: applied.rewardTitle,
    targetVisits: applied.targetVisits,
  };
}

export interface RawCustomerBooking {
  id: number;
  uid: string;
  title: string;
  description: string | null;
  startTime: Date;
  endTime: Date;
  status: BookingStatus;
  noShowHost: boolean | null;
  eventTypeId?: number | null;
  metadata: unknown;
  eventType: { title: string; metadata: unknown } | null;
  attendees: ReadonlyArray<{
    name: string;
    email: string;
    phoneNumber: string | null;
    noShow: boolean | null;
  }>;
}

function normalizeEmail(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || isSmsCalEmail(trimmed)) return null;
  return trimmed;
}

function normalizePhone10(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : null;
}

function formatDisplayPhone(raw: string | null, phoneKey: string): string {
  const trimmed = raw?.trim();
  if (trimmed && trimmed.length >= 7) return trimmed;
  if (phoneKey.length === 10 && phoneKey.startsWith("5")) {
    return `+90 ${phoneKey.slice(0, 3)} ${phoneKey.slice(3, 6)} ${phoneKey.slice(6, 8)} ${phoneKey.slice(8)}`;
  }
  return phoneKey;
}

function extractAttendeeIdentity(attendee: {
  name?: string | null;
  email?: string | null;
  phoneNumber?: string | null;
}): {
  emailKey: string | null;
  emailDisplay: string | null;
  phoneKey: string | null;
  phoneDisplay: string | null;
  nameKey: string | null;
} {
  const emailKey = normalizeEmail(attendee.email);
  let phoneKey = normalizePhone10(attendee.phoneNumber);
  let rawPhone = attendee.phoneNumber?.trim() || null;

  if (!phoneKey && attendee.email && isSmsCalEmail(attendee.email)) {
    const localPart = attendee.email.split("@")[0] ?? "";
    phoneKey = normalizePhone10(localPart);
    if (!rawPhone && phoneKey) {
      rawPhone = formatDisplayPhone(null, phoneKey);
    }
  }

  const nameClean = attendee.name?.trim();
  const nameKey = nameClean && nameClean.length > 0 ? nameClean.toLowerCase() : null;

  return {
    emailKey,
    emailDisplay: emailKey ? attendee.email!.trim() : null,
    phoneKey,
    phoneDisplay: phoneKey ? formatDisplayPhone(rawPhone, phoneKey) : null,
    nameKey,
  };
}

class UnionFind {
  private readonly parent: Int32Array;
  private readonly rank: Uint8Array;

  constructor(size: number) {
    this.parent = new Int32Array(size);
    this.rank = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      this.parent[i] = i;
    }
  }

  find(x: number): number {
    let root = x;
    while (this.parent[root] !== root) {
      root = this.parent[root];
    }
    let cur = x;
    while (this.parent[cur] !== root) {
      const next = this.parent[cur];
      this.parent[cur] = root;
      cur = next;
    }
    return root;
  }

  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    if (this.rank[ra] < this.rank[rb]) {
      this.parent[ra] = rb;
    } else if (this.rank[ra] > this.rank[rb]) {
      this.parent[rb] = ra;
    } else {
      this.parent[rb] = ra;
      this.rank[ra] += 1;
    }
  }
}

export function computeLoyaltyProgress(
  completedBookings: number,
  rawSettings: Partial<CustomerLoyaltySettings>,
  usedRewardsCount = 0
): CustomerLoyaltyProgressDto {
  const settings = normalizeLoyaltySettings(rawSettings);
  const target = settings.targetVisits;
  const completed = Math.max(0, completedBookings);
  const rewardsEarned = Math.floor(completed / target);
  const used = Math.max(0, usedRewardsCount);
  const availableRewards = Math.max(0, rewardsEarned - used);
  const remainder = completed % target;
  const isRewardReady = settings.enabled && availableRewards > 0;
  const cycleProgress = isRewardReady ? target : remainder;
  const remainingVisits = isRewardReady ? 0 : target - remainder;

  const tier: CustomerLoyaltyProgressDto["tier"] =
    isRewardReady || completed >= Math.max(3, Math.ceil(target / 2))
      ? "loyal"
      : completed >= 2
        ? "regular"
        : "new";

  return {
    enabled: settings.enabled,
    completedCount: completed,
    targetVisits: target,
    cycleProgress,
    remainingVisits,
    rewardsEarned,
    availableRewards,
    isRewardReady,
    rewardTitle: settings.rewardTitle,
    discountType: settings.discountType,
    discountValue: settings.discountValue,
    discountPercent: settings.discountPercent,
    eventTypeIds: settings.eventTypeIds,
    tier,
  };
}

function resolveBookingNetPrice(booking: RawCustomerBooking, now: Date): number | null {
  const appliedCoupon = parseAppliedCouponFromMetadata(booking.metadata);
  if (appliedCoupon) return appliedCoupon.netAmount;
  const appliedLoyalty = parseAppliedLoyaltyFromMetadata(booking.metadata);
  if (appliedLoyalty) return appliedLoyalty.netAmount;
  return priceFromMetadata(booking.eventType?.metadata, now);
}

/**
 * Deduplicates bookings into unified customer records in O(n * alpha(n)) using Union-Find
 * over normalized email and 10-digit phone keys. Transitive matches (e.g., same email with
 * 2 different phones, or 2 different emails with 1 shared phone) merge into a single record
 * while preserving every associated phone and email transparently.
 */
export function buildCustomerCrmRecords({
  bookings,
  ledgerEntries,
  notes,
  loyaltySettings,
  now,
  formatDateKey,
  canViewFinance,
}: {
  bookings: ReadonlyArray<RawCustomerBooking>;
  ledgerEntries: ReadonlyArray<LedgerEntryDto>;
  notes: ReadonlyArray<CustomerNoteEntry>;
  loyaltySettings: CustomerLoyaltySettings;
  now: Date;
  formatDateKey: (date: Date) => string;
  canViewFinance: boolean;
}): CustomerCrmDto[] {
  const validBookings: Array<{
    booking: RawCustomerBooking;
    attendeeName: string | null;
    emailKey: string | null;
    emailDisplay: string | null;
    phoneKey: string | null;
    phoneDisplay: string | null;
    nameKey: string | null;
  }> = [];

  for (const booking of bookings) {
    const attendee = booking.attendees[0];
    if (!attendee) continue;
    const identity = extractAttendeeIdentity(attendee);
    if (!identity.emailKey && !identity.phoneKey && !identity.nameKey) continue;
    validBookings.push({
      booking,
      attendeeName: attendee.name?.trim() || null,
      ...identity,
    });
  }

  if (validBookings.length === 0) return [];

  const uf = new UnionFind(validBookings.length);
  const emailOwner = new Map<string, number>();
  const phoneOwner = new Map<string, number>();
  const fallbackNameOwner = new Map<string, number>();

  for (let i = 0; i < validBookings.length; i++) {
    const item = validBookings[i];
    if (item.emailKey) {
      const prev = emailOwner.get(item.emailKey);
      if (prev !== undefined) uf.union(i, prev);
      else emailOwner.set(item.emailKey, i);
    }
    if (item.phoneKey) {
      const prev = phoneOwner.get(item.phoneKey);
      if (prev !== undefined) uf.union(i, prev);
      else phoneOwner.set(item.phoneKey, i);
    }
    if (!item.emailKey && !item.phoneKey && item.nameKey) {
      const prev = fallbackNameOwner.get(item.nameKey);
      if (prev !== undefined) uf.union(i, prev);
      else fallbackNameOwner.set(item.nameKey, i);
    }
  }

  const clusters = new Map<number, number[]>();
  for (let i = 0; i < validBookings.length; i++) {
    const root = uf.find(i);
    const list = clusters.get(root);
    if (list) list.push(i);
    else clusters.set(root, [i]);
  }

  // Pre-index credit ledger entries by bookingId and normalized 10-digit phone for O(1) lookup.
  const creditByBookingId = new Map<number, LedgerEntryDto>();
  const creditsByPhone = new Map<string, LedgerEntryDto[]>();
  for (const entry of ledgerEntries) {
    if (entry.kind !== "credit") continue;
    if (entry.bookingId !== null) {
      creditByBookingId.set(entry.bookingId, entry);
    }
    const phoneKey = normalizePhone10(entry.clientPhone);
    if (phoneKey) {
      const list = creditsByPhone.get(phoneKey);
      if (list) list.push(entry);
      else creditsByPhone.set(phoneKey, [entry]);
    }
  }

  // Pre-index saved customer notes by customerKey and every known contactKey.
  const noteByKey = new Map<string, CustomerNoteEntry>();
  for (const note of notes) {
    noteByKey.set(note.customerKey, note);
    for (const ck of note.contactKeys ?? []) {
      if (!noteByKey.has(ck)) noteByKey.set(ck, note);
    }
  }

  const results: CustomerCrmDto[] = [];

  const normalizedLoyalty = normalizeLoyaltySettings(loyaltySettings);

  for (const indices of Array.from(clusters.values())) {
    // Sort cluster bookings newest-first so primary name/phone/email reflect latest info.
    indices.sort(
      (a: number, b: number) =>
        validBookings[b].booking.startTime.getTime() - validBookings[a].booking.startTime.getTime()
    );

    const phoneMap = new Map<string, { display: string; count: number; lastSeenMs: number }>();
    const emailMap = new Map<string, { display: string; count: number; lastSeenMs: number }>();
    let displayName: string | null = null;

    let totalBookings = 0;
    let completedBookings = 0;
    let loyaltyEligibleCompleted = 0;
    let usedLoyaltyRewards = 0;
    let upcomingBookings = 0;
    let cancelledBookings = 0;
    let noShowCount = 0;
    let totalSpend = 0;
    let lastBookingAt: Date | null = null;
    let firstBookingAt: Date | null = null;

    const matchedCreditIds = new Set<string>();
    let openCreditTotal = 0;
    let openCreditCount = 0;
    let settledCreditTotal = 0;

    const recentBookings: CustomerCrmBookingDto[] = [];

    for (const idx of indices) {
      const item = validBookings[idx];
      const b = item.booking;
      const startMs = b.startTime.getTime();

      if (!displayName && item.attendeeName) {
        displayName = item.attendeeName;
      }

      if (item.phoneKey && item.phoneDisplay) {
        const existing = phoneMap.get(item.phoneKey);
        if (existing) {
          existing.count += 1;
        } else {
          phoneMap.set(item.phoneKey, { display: item.phoneDisplay, count: 1, lastSeenMs: startMs });
        }
      }

      if (item.emailKey && item.emailDisplay) {
        const existing = emailMap.get(item.emailKey);
        if (existing) {
          existing.count += 1;
        } else {
          emailMap.set(item.emailKey, { display: item.emailDisplay, count: 1, lastSeenMs: startMs });
        }
      }

      if (!lastBookingAt || startMs > lastBookingAt.getTime()) lastBookingAt = b.startTime;
      if (!firstBookingAt || startMs < firstBookingAt.getTime()) firstBookingAt = b.startTime;

      const noShow = Boolean(b.noShowHost || b.attendees[0]?.noShow);
      const displayStatus: BookingDisplayStatus = bookingDisplayStatus(
        { status: b.status, endTime: b.endTime, noShow },
        now
      );
      const price = canViewFinance ? resolveBookingNetPrice(b, now) : null;

      const bookingCredit = creditByBookingId.get(b.id) ?? null;
      if (bookingCredit && !matchedCreditIds.has(bookingCredit.id)) {
        matchedCreditIds.add(bookingCredit.id);
        if (bookingCredit.status === "open") {
          openCreditTotal += bookingCredit.amount;
          openCreditCount += 1;
        } else {
          settledCreditTotal += bookingCredit.amount;
        }
      }

      if (displayStatus === "cancelled") {
        cancelledBookings += 1;
      } else {
        totalBookings += 1;
        if (parseAppliedLoyaltyFromMetadata(b.metadata)) {
          usedLoyaltyRewards += 1;
        }
        if (noShow) {
          noShowCount += 1;
        } else if (displayStatus === "completed") {
          completedBookings += 1;
          if (isEventTypeEligibleForLoyalty(b.eventTypeId, normalizedLoyalty)) {
            loyaltyEligibleCompleted += 1;
          }
          if (price !== null) totalSpend += price;
        } else {
          upcomingBookings += 1;
          if (price !== null) totalSpend += price;
        }
      }

      if (recentBookings.length < 10) {
        recentBookings.push({
          id: b.id,
          uid: b.uid,
          dateKey: formatDateKey(b.startTime),
          start: b.startTime.toISOString(),
          service: b.eventType?.title ?? b.title,
          displayStatus,
          price,
          noShow,
          creditStatus: bookingCredit ? bookingCredit.status : "none",
          creditAmount: canViewFinance && bookingCredit ? bookingCredit.amount : null,
          note: b.description?.trim() || null,
        });
      }
    }

    // Also include manual (non-booking-linked) credit entries matching any of this customer's phones.
    for (const phoneKey of Array.from(phoneMap.keys())) {
      const phoneCredits = creditsByPhone.get(phoneKey);
      if (!phoneCredits) continue;
      for (const credit of phoneCredits) {
        if (matchedCreditIds.has(credit.id)) continue;
        matchedCreditIds.add(credit.id);
        if (credit.status === "open") {
          openCreditTotal += credit.amount;
          openCreditCount += 1;
        } else {
          settledCreditTotal += credit.amount;
        }
      }
    }

    const phones: CustomerCrmContactDto[] = Array.from(phoneMap.entries()).map(([key, info], idx) => ({
      value: info.display,
      normalizedKey: key,
      isPrimary: idx === 0,
      bookingCount: info.count,
    }));

    const emails: CustomerCrmContactDto[] = Array.from(emailMap.entries()).map(([key, info], idx) => ({
      value: info.display,
      normalizedKey: key,
      isPrimary: idx === 0,
      bookingCount: info.count,
    }));

    const contactKeys: string[] = [
      ...Array.from(phoneMap.keys())
        .sort()
        .map((k) => `p:${k}`),
      ...Array.from(emailMap.keys())
        .sort()
        .map((k) => `e:${k}`),
    ];

    const stableId = contactKeys[0] ?? (displayName ? `n:${displayName.toLowerCase()}` : `b:${indices[0]}`);

    let matchedNote: CustomerNoteEntry | undefined = noteByKey.get(stableId);
    if (!matchedNote) {
      for (const ck of contactKeys) {
        const found = noteByKey.get(ck);
        if (found) {
          matchedNote = found;
          break;
        }
      }
    }

    const extraContactsCount = Math.max(0, phones.length - 1) + Math.max(0, emails.length - 1);
    const hasMergedIdentities = phones.length > 1 || emails.length > 1;

    results.push({
      id: stableId,
      contactKeys,
      name: displayName || phones[0]?.value || emails[0]?.value || "Müşteri",
      primaryPhone: phones[0]?.value ?? null,
      primaryEmail: emails[0]?.value ?? null,
      phones,
      emails,
      extraContactsCount,
      hasMergedIdentities,
      totalBookings,
      completedBookings,
      upcomingBookings,
      cancelledBookings,
      noShowCount,
      totalSpend: canViewFinance ? Math.round(totalSpend * 100) / 100 : null,
      openCreditTotal: canViewFinance ? Math.round(openCreditTotal * 100) / 100 : null,
      openCreditCount: canViewFinance ? openCreditCount : 0,
      settledCreditTotal: canViewFinance ? Math.round(settledCreditTotal * 100) / 100 : null,
      lastBookingAt: lastBookingAt ? lastBookingAt.toISOString() : null,
      lastBookingDateKey: lastBookingAt ? formatDateKey(lastBookingAt) : null,
      firstBookingAt: firstBookingAt ? firstBookingAt.toISOString() : null,
      loyalty: computeLoyaltyProgress(loyaltyEligibleCompleted, normalizedLoyalty, usedLoyaltyRewards),
      note: matchedNote?.note ?? "",
      noteUpdatedAt: matchedNote?.updatedAt ?? null,
      recentBookings,
    });
  }

  results.sort((a, b) => {
    const aMs = a.lastBookingAt ? new Date(a.lastBookingAt).getTime() : 0;
    const bMs = b.lastBookingAt ? new Date(b.lastBookingAt).getTime() : 0;
    return bMs - aMs;
  });

  return results;
}
