import { WaitlistChannel, WaitlistRankingStrategy } from "@rondevu/prisma/enums";
import { describe, expect, it } from "vitest";
import {
  buildWaitlistVoiceOfferPromptText,
  buildWaitlistWhatsAppOfferMessage,
  computeCandidateScore,
  doesEntryMatchSlot,
  type MatchableWaitlistEntry,
  type MatchableWaitlistSlot,
  rankWaitlistCandidates,
  resolveEffectiveOfferChannel,
} from "../lib/waitlistMatcher";

// 2026-12-28T10:00:00+03:00 (Monday, day=1, 10:00-10:30 Europe/Istanbul -> 07:00Z-07:30Z)
const MONDAY_10AM_SLOT: MatchableWaitlistSlot = {
  eventTypeId: 42,
  staffUserId: 7,
  startTime: new Date("2026-12-28T07:00:00.000Z"),
  endTime: new Date("2026-12-28T07:30:00.000Z"),
  timeZone: "Europe/Istanbul",
};

function makeEntry(overrides: Partial<MatchableWaitlistEntry> = {}): MatchableWaitlistEntry {
  return {
    id: 1,
    eventTypeId: 42,
    preferredStaffUserId: null,
    dateFrom: new Date("2026-12-27T00:00:00.000Z"),
    dateTo: new Date("2026-12-31T23:59:59.000Z"),
    daysOfWeek: [],
    timeRanges: [],
    preferredChannel: WaitlistChannel.BOTH,
    whatsappConsentAt: new Date("2026-12-26T00:00:00.000Z"),
    priorityBoost: 0,
    createdAt: new Date("2026-12-26T08:00:00.000Z"),
    ...overrides,
  };
}

describe("waitlistMatcher — multi-filter matching", () => {
  it("matches when eventType, date range, weekday, time range, and staff ('Fark etmez') align", () => {
    const entry = makeEntry({
      daysOfWeek: [1, 3], // Monday, Wednesday
      timeRanges: [{ startMinute: 9 * 60, endMinute: 12 * 60 }], // 09:00-12:00
      preferredStaffUserId: null, // Fark etmez
    });
    expect(doesEntryMatchSlot(entry, MONDAY_10AM_SLOT)).toBe(true);
  });

  it("rejects when weekday does not match", () => {
    const entry = makeEntry({ daysOfWeek: [2, 4] }); // Tuesday, Thursday
    expect(doesEntryMatchSlot(entry, MONDAY_10AM_SLOT)).toBe(false);
  });

  it("rejects when slot time falls outside preferred timeRanges", () => {
    const entry = makeEntry({
      timeRanges: [{ startMinute: 14 * 60, endMinute: 18 * 60 }], // 14:00-18:00
    });
    expect(doesEntryMatchSlot(entry, MONDAY_10AM_SLOT)).toBe(false);
  });

  it("rejects when preferred staff differs from slot staff", () => {
    const entry = makeEntry({ preferredStaffUserId: 99 });
    expect(doesEntryMatchSlot(entry, MONDAY_10AM_SLOT)).toBe(false);
  });

  it("rejects when eventType differs, but accepts null eventType (any service)", () => {
    expect(doesEntryMatchSlot(makeEntry({ eventTypeId: 999 }), MONDAY_10AM_SLOT)).toBe(false);
    expect(doesEntryMatchSlot(makeEntry({ eventTypeId: null }), MONDAY_10AM_SLOT)).toBe(true);
  });
});

describe("waitlistMatcher — optimal scoring & ranking", () => {
  const now = new Date("2026-12-27T12:00:00.000Z");

  it("ranks FIFO older entry higher under FIFO strategy", () => {
    const older = makeEntry({ id: 1, createdAt: new Date("2026-12-20T10:00:00.000Z") });
    const newer = makeEntry({ id: 2, createdAt: new Date("2026-12-27T10:00:00.000Z") });

    const ranked = rankWaitlistCandidates({
      entries: [newer, older],
      slot: MONDAY_10AM_SLOT,
      excludedEntryIds: new Set(),
      standingsByEntryId: new Map(),
      strategy: WaitlistRankingStrategy.FIFO,
      now,
    });

    expect(ranked.map((r) => r.entry.id)).toEqual([1, 2]);
  });

  it("ranks loyal high-attendance customer above newer non-loyal customer under LOYALTY_FIRST", () => {
    const regular = makeEntry({ id: 1, createdAt: new Date("2026-12-25T10:00:00.000Z") });
    const loyal = makeEntry({ id: 2, createdAt: new Date("2026-12-26T10:00:00.000Z") });

    const standings = new Map([
      [1, { consecutiveAttendedCount: 0, loyaltyEligible: false, noShowCount: 1, isRestricted: false }],
      [2, { consecutiveAttendedCount: 6, loyaltyEligible: true, noShowCount: 0, isRestricted: false }],
    ]);

    const ranked = rankWaitlistCandidates({
      entries: [regular, loyal],
      slot: MONDAY_10AM_SLOT,
      excludedEntryIds: new Set(),
      standingsByEntryId: standings,
      strategy: WaitlistRankingStrategy.LOYALTY_FIRST,
      now,
    });

    expect(ranked.map((r) => r.entry.id)).toEqual([2, 1]);
  });

  it("ranks specific staff+service+window request higher under SPECIFICITY_FIRST", () => {
    const generic = makeEntry({
      id: 1,
      eventTypeId: null,
      preferredStaffUserId: null,
      createdAt: new Date("2026-12-26T08:00:00.000Z"),
    });
    const specific = makeEntry({
      id: 2,
      eventTypeId: 42,
      preferredStaffUserId: 7,
      daysOfWeek: [1],
      timeRanges: [{ startMinute: 9 * 60, endMinute: 12 * 60 }],
      createdAt: new Date("2026-12-26T09:00:00.000Z"),
    });

    const s1 = computeCandidateScore({
      entry: generic,
      slot: MONDAY_10AM_SLOT,
      strategy: WaitlistRankingStrategy.SPECIFICITY_FIRST,
      now,
    });
    const s2 = computeCandidateScore({
      entry: specific,
      slot: MONDAY_10AM_SLOT,
      strategy: WaitlistRankingStrategy.SPECIFICITY_FIRST,
      now,
    });

    expect(s2.total).toBeGreaterThan(s1.total);
  });

  it("excludes restricted (no-show blocked) and already-offered candidates automatically", () => {
    const restricted = makeEntry({ id: 1 });
    const alreadyOffered = makeEntry({ id: 2 });
    const eligible = makeEntry({ id: 3 });

    const ranked = rankWaitlistCandidates({
      entries: [restricted, alreadyOffered, eligible],
      slot: MONDAY_10AM_SLOT,
      excludedEntryIds: new Set([2]),
      standingsByEntryId: new Map([
        [1, { consecutiveAttendedCount: 0, loyaltyEligible: false, noShowCount: 3, isRestricted: true }],
      ]),
      strategy: WaitlistRankingStrategy.BALANCED,
      now,
    });

    expect(ranked.map((r) => r.entry.id)).toEqual([3]);
  });
});

describe("waitlistMatcher — channel resolution & Turkish messages", () => {
  it("falls back to VOICE when customer has no WhatsApp consent and business allows BOTH", () => {
    const channel = resolveEffectiveOfferChannel({
      businessChannel: WaitlistChannel.BOTH,
      candidatePreference: WaitlistChannel.BOTH,
      hasWhatsappConsent: false,
    });
    expect(channel).toBe(WaitlistChannel.VOICE);
  });

  it("builds natural Turkish WhatsApp and IVR copy without forbidden words", () => {
    const waText = buildWaitlistWhatsAppOfferMessage({
      businessName: "Studio Nişantaşı",
      serviceTitle: "Saç Kesimi",
      customerName: "Ahmet Yılmaz",
      startTime: MONDAY_10AM_SLOT.startTime,
      timeZone: "Europe/Istanbul",
      timeoutMinutes: 15,
      offerUrl: "https://rondevu.org/waitlist/offer/wlo_abc123",
      staffName: "Kerem",
    });
    expect(waText).toContain("Ahmet Yılmaz");
    expect(waText).toContain("15 dakika");
    expect(waText).toContain("https://rondevu.org/waitlist/offer/wlo_abc123");
    expect(waText.toLowerCase()).not.toContain("altyapı");

    const ivrText = buildWaitlistVoiceOfferPromptText({
      businessName: "Studio Nişantaşı",
      serviceTitle: "Saç Kesimi",
      customerName: "Ahmet Yılmaz",
      timeLabel: "28 Aralık 10:00",
      timeoutMinutes: 15,
    });
    expect(ivrText).toContain("1'e");
    expect(ivrText).toContain("2'ye");
    expect(ivrText.toLowerCase()).not.toContain("altyapı");
  });
});
