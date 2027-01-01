import {
  type EvolutionSendResult,
  isEvolutionConfigured,
  sendEvolutionTextMessage,
} from "@rondevu/lib/evolutionApi";
import logger from "@rondevu/lib/logger";
import { normalizePhoneNumber } from "@rondevu/lib/normalizePhoneNumber";
import { buildBookingReviewUrl } from "@rondevu/lib/reviews/reviewToken";
import {
  type BookingWhatsAppContext,
  type IWhatsAppConsentRepository,
  WHATSAPP_NOTICE_VERSION,
  WhatsAppConsentRepository,
} from "../repositories/WhatsAppConsentRepository";

export type WhatsAppBookingEventType =
  | "BOOKING_CREATED"
  | "BOOKING_REQUESTED"
  | "BOOKING_CANCELLED"
  | "BOOKING_RESCHEDULED"
  | "BOOKING_REMINDER"
  | "BOOKING_COMPLETED";

export interface EligibleWhatsAppRecipient {
  role: "host" | "guest";
  phoneNumber: string;
  locale: "tr" | "en";
  timeZone: string;
}

export interface WhatsAppDeliveryOutcome {
  role: "host" | "guest";
  skipped?: boolean;
  reason?: string;
  result?: EvolutionSendResult;
}

export interface WhatsAppNotificationSummary {
  bookingUid: string;
  eventType: WhatsAppBookingEventType;
  configured: boolean;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  outcomes: WhatsAppDeliveryOutcome[];
}

const DEFAULT_TIMEZONE = "Europe/Istanbul";
const DEDUP_WINDOW_MS = 30_000;
const MAX_DEDUP_CACHE_SIZE = 5_000;
const E164_REGEX = /^\+[1-9]\d{6,14}$/;

const recentDispatches = new Map<string, number>();

const log = logger.getSubLogger({ prefix: ["WhatsAppBookingNotificationService"] });

function normalizeLocale(raw: string | null | undefined): "tr" | "en" {
  if (!raw) return "tr";
  return raw.toLowerCase().startsWith("en") ? "en" : "tr";
}

function formatBookingDateTime(startTime: Date, locale: "tr" | "en", timeZone: string): string {
  const safeTimeZone = timeZone || DEFAULT_TIMEZONE;
  try {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: safeTimeZone,
    }).format(startTime);
  } catch {
    return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "tr-TR", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: DEFAULT_TIMEZONE,
    }).format(startTime);
  }
}

/**
 * Builds a privacy-safe booking notification text.
 * Deliberately excludes booking notes, custom form answers, private links, and arbitrary titles.
 */
export function buildBookingWhatsAppMessage(params: {
  eventType: WhatsAppBookingEventType;
  startTime: Date;
  locale: "tr" | "en";
  timeZone: string;
  reviewUrl?: string;
}): string {
  const when = formatBookingDateTime(params.startTime, params.locale, params.timeZone);
  const tzLabel =
    params.timeZone === DEFAULT_TIMEZONE
      ? params.locale === "en"
        ? "Istanbul"
        : "İstanbul"
      : params.timeZone;

  if (params.locale === "en") {
    if (params.eventType === "BOOKING_COMPLETED") {
      const reviewLine = params.reviewUrl ? `\nShare your experience: ${params.reviewUrl}` : "";
      return `rOndevu: Thank you for your appointment.${reviewLine}\n\nReply STOP to stop these messages.`;
    }
    const labels: Record<Exclude<WhatsAppBookingEventType, "BOOKING_COMPLETED">, string> = {
      BOOKING_CREATED: "Your booking is confirmed.",
      BOOKING_REQUESTED: "Your booking request has been received.",
      BOOKING_CANCELLED: "Your booking has been cancelled.",
      BOOKING_RESCHEDULED: "Your booking has been rescheduled.",
      BOOKING_REMINDER: "Reminder: You have an upcoming booking.",
    };
    const timeLabel = params.eventType === "BOOKING_RESCHEDULED" ? "New time" : "Time";
    const reviewLine = params.reviewUrl ? `\nLeave a review after your visit: ${params.reviewUrl}` : "";
    return `rOndevu: ${labels[params.eventType]}\n${timeLabel}: ${when} (${tzLabel})${reviewLine}\n\nReply STOP to stop these messages.`;
  }

  if (params.eventType === "BOOKING_COMPLETED") {
    const reviewLine = params.reviewUrl ? `\nDeneyiminizi değerlendirmek için: ${params.reviewUrl}` : "";
    return `rOndevu: Randevunuz için teşekkür ederiz.${reviewLine}\n\nBu bildirimleri durdurmak için DUR yazabilirsiniz.`;
  }

  const labels: Record<Exclude<WhatsAppBookingEventType, "BOOKING_COMPLETED">, string> = {
    BOOKING_CREATED: "Randevunuz onaylandı.",
    BOOKING_REQUESTED: "Randevu talebiniz alındı.",
    BOOKING_CANCELLED: "Randevunuz iptal edildi.",
    BOOKING_RESCHEDULED: "Randevunuz yeniden planlandı.",
    BOOKING_REMINDER: "Yaklaşan randevunuzu hatırlatmak isteriz.",
  };
  const timeLabel = params.eventType === "BOOKING_RESCHEDULED" ? "Yeni tarih" : "Tarih";
  const reviewLine = params.reviewUrl ? `\nRandevu sonrası değerlendirme: ${params.reviewUrl}` : "";
  return `rOndevu: ${labels[params.eventType]}\n${timeLabel}: ${when} (${tzLabel})${reviewLine}\n\nBu bildirimleri durdurmak için DUR yazabilirsiniz.`;
}

export function extractEligibleRecipients(context: BookingWhatsAppContext): EligibleWhatsAppRecipient[] {
  const recipients: EligibleWhatsAppRecipient[] = [];
  const seenPhones = new Set<string>();

  const hostPref = context.user?.whatsappPreference;
  if (
    hostPref?.phoneNumber &&
    hostPref.optedInAt &&
    !hostPref.revokedAt &&
    hostPref.noticeVersion === WHATSAPP_NOTICE_VERSION
  ) {
    const normalized = normalizePhoneNumber(hostPref.phoneNumber, "general");
    if (normalized && E164_REGEX.test(normalized)) {
      seenPhones.add(normalized);
      recipients.push({
        role: "host",
        phoneNumber: normalized,
        locale: normalizeLocale(context.user?.locale),
        timeZone: context.user?.timeZone || DEFAULT_TIMEZONE,
      });
    }
  }

  const guestConsent = context.whatsappConsent;
  if (
    guestConsent?.phoneNumber &&
    guestConsent.optedInAt &&
    !guestConsent.revokedAt &&
    guestConsent.noticeVersion === WHATSAPP_NOTICE_VERSION
  ) {
    const normalized = normalizePhoneNumber(guestConsent.phoneNumber, "general");
    if (normalized && E164_REGEX.test(normalized) && !seenPhones.has(normalized)) {
      const matchedAttendee =
        context.attendees.find(
          (a) => a.phoneNumber && normalizePhoneNumber(a.phoneNumber, "general") === normalized
        ) ?? context.attendees[0];

      seenPhones.add(normalized);
      recipients.push({
        role: "guest",
        phoneNumber: normalized,
        locale: normalizeLocale(matchedAttendee?.locale),
        timeZone: matchedAttendee?.timeZone || context.user?.timeZone || DEFAULT_TIMEZONE,
      });
    }
  }

  return recipients;
}

function sweepDedupCache(now: number): void {
  recentDispatches.forEach((expiresAt, key) => {
    if (now >= expiresAt) {
      recentDispatches.delete(key);
    }
  });
  while (recentDispatches.size >= MAX_DEDUP_CACHE_SIZE) {
    const oldestKey = recentDispatches.keys().next().value;
    if (!oldestKey) break;
    recentDispatches.delete(oldestKey);
  }
}

export function clearWhatsAppNotificationDedupCache(): void {
  recentDispatches.clear();
}

export interface WhatsAppBookingNotificationServiceDeps {
  repository?: IWhatsAppConsentRepository;
  sendMessage?: typeof sendEvolutionTextMessage;
  isConfigured?: typeof isEvolutionConfigured;
}

export class WhatsAppBookingNotificationService {
  private readonly repository: IWhatsAppConsentRepository;
  private readonly sendMessage: typeof sendEvolutionTextMessage;
  private readonly isConfigured: typeof isEvolutionConfigured;

  constructor(deps: WhatsAppBookingNotificationServiceDeps = {}) {
    this.repository = deps.repository ?? new WhatsAppConsentRepository();
    this.sendMessage = deps.sendMessage ?? sendEvolutionTextMessage;
    this.isConfigured = deps.isConfigured ?? isEvolutionConfigured;
  }

  /**
   * Sends booking lifecycle WhatsApp notifications directly via Evolution API
   * only to recipients with active, non-revoked consent.
   * Never throws: transport or DB failures are isolated so booking flows are never blocked.
   */
  async notifyBookingEventSafe(
    bookingUid: string | null | undefined,
    eventType: WhatsAppBookingEventType
  ): Promise<WhatsAppNotificationSummary> {
    const emptySummary: WhatsAppNotificationSummary = {
      bookingUid: bookingUid ?? "",
      eventType,
      configured: false,
      sentCount: 0,
      failedCount: 0,
      skippedCount: 0,
      outcomes: [],
    };

    if (!bookingUid) {
      return emptySummary;
    }

    if (!this.isConfigured()) {
      return emptySummary;
    }

    const summary: WhatsAppNotificationSummary = {
      ...emptySummary,
      configured: true,
    };

    try {
      const context = await this.repository.findBookingContextByUid(bookingUid);
      if (!context) {
        return summary;
      }

      const recipients = extractEligibleRecipients(context).filter((recipient) =>
        eventType === "BOOKING_COMPLETED" ? recipient.role === "guest" : true
      );
      if (recipients.length === 0) {
        return summary;
      }

      const includeReviewLinkForGuest =
        eventType === "BOOKING_CREATED" ||
        eventType === "BOOKING_RESCHEDULED" ||
        eventType === "BOOKING_REMINDER" ||
        eventType === "BOOKING_COMPLETED";
      const guestReviewUrl = includeReviewLinkForGuest
        ? buildBookingReviewUrl(context.uid, { bookingEndTime: context.endTime })
        : undefined;

      const now = Date.now();
      sweepDedupCache(now);

      for (const recipient of recipients) {
        const dedupKey = `${eventType}:${context.uid}:${recipient.role}:${recipient.phoneNumber}:${context.startTime.toISOString()}`;
        const existingExpiry = recentDispatches.get(dedupKey);
        if (existingExpiry && now < existingExpiry) {
          summary.skippedCount += 1;
          summary.outcomes.push({
            role: recipient.role,
            skipped: true,
            reason: "duplicate_within_window",
          });
          continue;
        }

        // Reserve dedup slot before dispatch to prevent concurrent duplicate sends
        recentDispatches.set(dedupKey, now + DEDUP_WINDOW_MS);

        const text = buildBookingWhatsAppMessage({
          eventType,
          startTime: context.startTime,
          locale: recipient.locale,
          timeZone: recipient.timeZone,
          reviewUrl: recipient.role === "guest" ? guestReviewUrl : undefined,
        });

        try {
          const result = await this.sendMessage({
            to: recipient.phoneNumber,
            text,
          });

          if (result.success) {
            summary.sentCount += 1;
          } else {
            // Release dedup slot on definite non-delivered failure so a later explicit retry can succeed
            recentDispatches.delete(dedupKey);
            summary.failedCount += 1;
            log.warn("Direct WhatsApp booking notification failed", {
              bookingUid: context.uid,
              eventType,
              role: recipient.role,
              statusCode: result.statusCode,
              error: result.error,
            });
          }

          summary.outcomes.push({
            role: recipient.role,
            result,
          });
        } catch (sendErr) {
          recentDispatches.delete(dedupKey);
          summary.failedCount += 1;
          log.error("Unexpected error during Evolution API send", {
            bookingUid: context.uid,
            eventType,
            role: recipient.role,
            error: sendErr instanceof Error ? sendErr.message : String(sendErr),
          });
          summary.outcomes.push({
            role: recipient.role,
            result: {
              success: false,
              error: "Unexpected send failure",
            },
          });
        }
      }
    } catch (err) {
      log.error("Failed to process direct WhatsApp booking notification", {
        bookingUid,
        eventType,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    return summary;
  }
}

const defaultService = new WhatsAppBookingNotificationService();

/**
 * Fire-and-forget safe entry point for booking lifecycle hooks.
 * Never throws and immediately no-ops when Evolution API is not configured.
 */
export async function notifyBookingWhatsAppSafe(
  bookingUid: string | null | undefined,
  eventType: WhatsAppBookingEventType
): Promise<WhatsAppNotificationSummary> {
  return defaultService.notifyBookingEventSafe(bookingUid, eventType);
}
