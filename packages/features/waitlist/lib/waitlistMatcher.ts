import dayjs from "@rondevu/dayjs";
import { escapeXml } from "@rondevu/lib/twilioVoice";
import { WaitlistChannel, WaitlistRankingStrategy } from "@rondevu/prisma/enums";
import type { WaitlistTimeRange } from "../types";

export const DEFAULT_WAITLIST_SETTINGS = {
  enabled: false,
  autoCascadeOnCancel: true,
  autoCascadeOnReschedule: true,
  allowPublicAnnouncement: true,
  autoAnnounceWhenQueueEmpty: false,
  defaultChannel: WaitlistChannel.BOTH,
  offerTimeoutMinutes: 15,
  maxCascadeAttempts: 5,
  maxActiveEntriesPerCustomer: 3,
  requirePhoneOtp: true,
  rankingStrategy: WaitlistRankingStrategy.BALANCED,
} as const;

export interface MatchableWaitlistSlot {
  eventTypeId: number;
  staffUserId: number | null;
  startTime: Date;
  endTime: Date;
  timeZone: string;
}

export interface MatchableWaitlistEntry {
  id: number;
  eventTypeId: number | null;
  preferredStaffUserId: number | null;
  dateFrom: Date;
  dateTo: Date;
  daysOfWeek: number[];
  timeRanges: WaitlistTimeRange[];
  preferredChannel: WaitlistChannel;
  whatsappConsentAt: Date | null;
  priorityBoost: number;
  createdAt: Date;
}

export interface CandidateStandingSignal {
  consecutiveAttendedCount: number;
  loyaltyEligible: boolean;
  noShowCount: number;
  isRestricted: boolean;
}

export interface ScoredWaitlistCandidate<T extends MatchableWaitlistEntry = MatchableWaitlistEntry> {
  entry: T;
  score: number;
  breakdown: {
    fifoScore: number;
    loyaltyScore: number;
    specificityScore: number;
    boostScore: number;
  };
}

export function normalizeTimeRanges(raw: unknown): WaitlistTimeRange[] {
  if (!Array.isArray(raw)) return [];
  const result: WaitlistTimeRange[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const startMinute = Number((item as { startMinute?: unknown }).startMinute);
    const endMinute = Number((item as { endMinute?: unknown }).endMinute);
    if (
      Number.isInteger(startMinute) &&
      Number.isInteger(endMinute) &&
      startMinute >= 0 &&
      startMinute < 1440 &&
      endMinute > startMinute &&
      endMinute <= 1440
    ) {
      result.push({ startMinute, endMinute });
    }
  }
  return result;
}

export function normalizeDaysOfWeek(days: number[] | undefined | null): number[] {
  if (!Array.isArray(days) || days.length === 0) return [];
  const unique = new Set<number>();
  for (const d of days) {
    if (Number.isInteger(d) && d >= 0 && d <= 6) {
      unique.add(d);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

/**
 * Checks whether a single waitlist entry matches a freed/manual slot.
 * Evaluates eventType, staff ("Fark etmez" when null), date range, weekday, and local time ranges.
 */
export function doesEntryMatchSlot(entry: MatchableWaitlistEntry, slot: MatchableWaitlistSlot): boolean {
  if (entry.eventTypeId !== null && entry.eventTypeId !== slot.eventTypeId) {
    return false;
  }

  if (
    entry.preferredStaffUserId !== null &&
    slot.staffUserId !== null &&
    entry.preferredStaffUserId !== slot.staffUserId
  ) {
    return false;
  }

  if (entry.preferredStaffUserId !== null && slot.staffUserId === null) {
    return false;
  }

  const slotStartMs = slot.startTime.getTime();
  if (slotStartMs < entry.dateFrom.getTime() || slotStartMs > entry.dateTo.getTime()) {
    return false;
  }

  const tz = slot.timeZone || "Europe/Istanbul";
  const localStart = dayjs(slot.startTime).tz(tz);
  const localEnd = dayjs(slot.endTime).tz(tz);

  if (entry.daysOfWeek.length > 0 && !entry.daysOfWeek.includes(localStart.day())) {
    return false;
  }

  if (entry.timeRanges.length > 0) {
    const slotStartMin = localStart.hour() * 60 + localStart.minute();
    let slotEndMin = localEnd.hour() * 60 + localEnd.minute();
    if (slotEndMin <= slotStartMin) {
      slotEndMin = 1440;
    }

    const fitsAnyRange = entry.timeRanges.some(
      (range) => slotStartMin >= range.startMinute && slotEndMin <= range.endMinute
    );
    if (!fitsAnyRange) {
      return false;
    }
  }

  return true;
}

/**
 * Computes an optimal deterministic priority score for a matching waitlist candidate.
 * Combines FIFO wait time, attendance/loyalty standing, filter specificity, and manual priority boost.
 */
export function computeCandidateScore(params: {
  entry: MatchableWaitlistEntry;
  slot: MatchableWaitlistSlot;
  standing?: CandidateStandingSignal | null;
  strategy: WaitlistRankingStrategy;
  now: Date;
}): ScoredWaitlistCandidate["breakdown"] & { total: number } {
  const { entry, slot, standing, strategy, now } = params;

  // 1. FIFO score: 0..40 points based on wait age (saturates at 14 days = 336 hours)
  const waitHours = Math.max(0, (now.getTime() - entry.createdAt.getTime()) / (60 * 60 * 1000));
  const rawFifo = Math.min(40, (waitHours / 336) * 40);

  // 2. Loyalty / attendance standing score: 0..35 points (with penalty for recent no-shows)
  let rawLoyalty = 10; // Neutral baseline for new customers
  if (standing) {
    const streakBonus = Math.min(20, standing.consecutiveAttendedCount * 3);
    const eligibleBonus = standing.loyaltyEligible ? 5 : 0;
    const noShowPenalty = Math.min(10, standing.noShowCount * 5);
    rawLoyalty = Math.max(0, 10 + streakBonus + eligibleBonus - noShowPenalty);
  }

  // 3. Specificity score: 0..25 points (rewards candidates who explicitly matched exact service/staff/window)
  let rawSpecificity = 0;
  if (entry.eventTypeId !== null && entry.eventTypeId === slot.eventTypeId) {
    rawSpecificity += 10;
  }
  if (entry.preferredStaffUserId !== null && entry.preferredStaffUserId === slot.staffUserId) {
    rawSpecificity += 8;
  }
  if (entry.daysOfWeek.length > 0) {
    rawSpecificity += 3;
  }
  if (entry.timeRanges.length > 0) {
    rawSpecificity += 4;
  }

  // 4. Priority boost (admin-controlled manual boost, clamped -20..50)
  const boostScore = Math.max(-20, Math.min(50, entry.priorityBoost * 5));

  let weights = { fifo: 1.0, loyalty: 1.0, specificity: 1.0 };
  switch (strategy) {
    case WaitlistRankingStrategy.FIFO:
      weights = { fifo: 2.0, loyalty: 0.2, specificity: 0.2 };
      break;
    case WaitlistRankingStrategy.LOYALTY_FIRST:
      weights = { fifo: 0.6, loyalty: 2.0, specificity: 0.5 };
      break;
    case WaitlistRankingStrategy.SPECIFICITY_FIRST:
      weights = { fifo: 0.6, loyalty: 0.5, specificity: 2.0 };
      break;
    default:
      weights = { fifo: 1.0, loyalty: 1.0, specificity: 1.0 };
      break;
  }

  const fifoScore = Math.round(rawFifo * weights.fifo * 100) / 100;
  const loyaltyScore = Math.round(rawLoyalty * weights.loyalty * 100) / 100;
  const specificityScore = Math.round(rawSpecificity * weights.specificity * 100) / 100;
  const total = Math.round((fifoScore + loyaltyScore + specificityScore + boostScore) * 100) / 100;

  return {
    fifoScore,
    loyaltyScore,
    specificityScore,
    boostScore,
    total,
  };
}

/**
 * Filters and ranks waitlist candidates in O(n log n) with deterministic FIFO tie-breaking.
 * Automatically excludes already-offered entries and restricted (no-show blocked) customers.
 */
export function rankWaitlistCandidates<T extends MatchableWaitlistEntry>(params: {
  entries: ReadonlyArray<T>;
  slot: MatchableWaitlistSlot;
  excludedEntryIds: ReadonlySet<number>;
  standingsByEntryId: ReadonlyMap<number, CandidateStandingSignal>;
  strategy: WaitlistRankingStrategy;
  now: Date;
}): ScoredWaitlistCandidate<T>[] {
  const scored: ScoredWaitlistCandidate<T>[] = [];

  for (const entry of params.entries) {
    if (params.excludedEntryIds.has(entry.id)) continue;

    const standing = params.standingsByEntryId.get(entry.id) ?? null;
    if (standing?.isRestricted) continue;

    if (!doesEntryMatchSlot(entry, params.slot)) continue;

    const breakdown = computeCandidateScore({
      entry,
      slot: params.slot,
      standing,
      strategy: params.strategy,
      now: params.now,
    });

    scored.push({
      entry,
      score: breakdown.total,
      breakdown: {
        fifoScore: breakdown.fifoScore,
        loyaltyScore: breakdown.loyaltyScore,
        specificityScore: breakdown.specificityScore,
        boostScore: breakdown.boostScore,
      },
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const createdDiff = a.entry.createdAt.getTime() - b.entry.createdAt.getTime();
    if (createdDiff !== 0) return createdDiff;
    return a.entry.id - b.entry.id;
  });

  return scored;
}

/**
 * Resolves the effective notification channel from business policy, candidate preference,
 * and WhatsApp opt-in consent.
 */
export function resolveEffectiveOfferChannel(params: {
  businessChannel: WaitlistChannel;
  candidatePreference: WaitlistChannel;
  hasWhatsappConsent: boolean;
}): WaitlistChannel {
  const { businessChannel, candidatePreference, hasWhatsappConsent } = params;

  const canWhatsapp =
    hasWhatsappConsent &&
    businessChannel !== WaitlistChannel.VOICE &&
    candidatePreference !== WaitlistChannel.VOICE;

  const canVoice =
    businessChannel !== WaitlistChannel.WHATSAPP && candidatePreference !== WaitlistChannel.WHATSAPP;

  if (canWhatsapp && canVoice) {
    if (candidatePreference === WaitlistChannel.BOTH || businessChannel === WaitlistChannel.BOTH) {
      return WaitlistChannel.BOTH;
    }
    return candidatePreference;
  }

  if (canWhatsapp) return WaitlistChannel.WHATSAPP;
  if (canVoice) return WaitlistChannel.VOICE;

  // Fallback when WhatsApp consent is absent: prefer VOICE if business allows it, otherwise WHATSAPP
  if (businessChannel !== WaitlistChannel.WHATSAPP) {
    return WaitlistChannel.VOICE;
  }
  return WaitlistChannel.WHATSAPP;
}

export function formatTurkishSlotDateTime(startTime: Date, timeZone: string): string {
  const tz = timeZone || "Europe/Istanbul";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      weekday: "short",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: tz,
    }).format(startTime);
  } catch {
    return dayjs(startTime).tz("Europe/Istanbul").format("DD.MM.YYYY HH:mm");
  }
}

export function buildWaitlistWhatsAppOfferMessage(params: {
  businessName: string;
  serviceTitle: string;
  customerName: string;
  startTime: Date;
  timeZone: string;
  timeoutMinutes: number;
  offerUrl: string;
  staffName?: string | null;
}): string {
  const when = formatTurkishSlotDateTime(params.startTime, params.timeZone);
  const staffLine = params.staffName ? `\nUzman: ${params.staffName}` : "";
  return [
    `Merhaba ${params.customerName}, ${params.businessName} işletmesinde beklediğiniz randevu boşaldı.`,
    `Hizmet: ${params.serviceTitle}${staffLine}`,
    `Tarih ve saat: ${when}`,
    `Bu saat size ${params.timeoutMinutes} dakika boyunca ayrıldı. Tek tıkla onaylamak veya reddetmek için:`,
    params.offerUrl,
    "",
    "Süre dolduğunda randevu sıradaki diğer adaya aktarılır. Bildirimleri durdurmak için DUR yazabilirsiniz.",
  ].join("\n");
}

export function buildWaitlistVoiceOfferPromptText(params: {
  businessName: string;
  serviceTitle: string;
  customerName?: string | null;
  timeLabel: string;
  timeoutMinutes: number;
}): string {
  const greeting = params.customerName ? `Merhaba ${params.customerName}. ` : "Merhaba. ";
  return `${greeting}${params.businessName} işletmesinde beklediğiniz ${params.serviceTitle} için ${params.timeLabel} saatinde bir randevu boşaldı. Bu randevuyu onaylamak için 1'e, reddedip sıradaki adaya devretmek için 2'ye basın.`;
}

export function buildWaitlistVoiceOfferTwiml(params: {
  businessName: string;
  serviceTitle: string;
  customerName?: string | null;
  timeLabel: string;
  timeoutMinutes: number;
  gatherActionUrl: string;
}): string {
  const prompt = buildWaitlistVoiceOfferPromptText(params);
  const noInput =
    "Herhangi bir tuşa basılmadı. Size gönderilen bağlantı üzerinden süreniz dolmadan onay verebilirsiniz. İyi günler.";
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    `  <Gather numDigits="1" action="${escapeXml(params.gatherActionUrl)}" method="POST" timeout="10">`,
    `    <Say language="tr-TR">${escapeXml(prompt)}</Say>`,
    "  </Gather>",
    `  <Say language="tr-TR">${escapeXml(noInput)}</Say>`,
    "</Response>",
  ].join("\n");
}

export function buildWaitlistVoiceGatherResponseText(params: {
  outcome: "confirmed" | "declined" | "expired" | "invalid";
  businessName?: string;
}): string {
  const prefix = params.businessName ? `${params.businessName} ` : "";
  switch (params.outcome) {
    case "confirmed":
      return `Teşekkür ederiz. ${prefix}randevunuz başarıyla oluşturuldu. Görüşmek üzere.`;
    case "declined":
      return `Anlaşıldı. ${prefix}teklifiniz iptal edildi ve boşalan saat sıradaki adaya aktarıldı. İyi günler.`;
    case "expired":
      return "Üzgünüz, bu teklifin onay süresi doldu veya saat başka bir müşteri tarafından alındı. İyi günler.";
    default:
      return "Geçersiz bir tuşa bastınız. Randevuyu onaylamak için 1'e, reddetmek için 2'ye basın.";
  }
}

export function buildWaitlistVoiceGatherResponseTwiml(params: {
  outcome: "confirmed" | "declined" | "expired" | "invalid";
  businessName?: string;
  retryActionUrl?: string;
}): string {
  const text = buildWaitlistVoiceGatherResponseText(params);
  if (params.outcome === "invalid" && params.retryActionUrl) {
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      "<Response>",
      `  <Gather numDigits="1" action="${escapeXml(params.retryActionUrl)}" method="POST" timeout="8">`,
      `    <Say language="tr-TR">${escapeXml(text)}</Say>`,
      "  </Gather>",
      '  <Say language="tr-TR">Yanıt alınamadı. İyi günler.</Say>',
      "  <Hangup/>",
      "</Response>",
    ].join("\n");
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<Response>",
    `  <Say language="tr-TR">${escapeXml(text)}</Say>`,
    "  <Hangup/>",
    "</Response>",
  ].join("\n");
}
