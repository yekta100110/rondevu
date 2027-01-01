import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  BookingWhatsAppContext,
  IWhatsAppConsentRepository,
} from "../repositories/WhatsAppConsentRepository";
import { WHATSAPP_NOTICE_VERSION } from "../repositories/WhatsAppConsentRepository";
import {
  buildBookingWhatsAppMessage,
  clearWhatsAppNotificationDedupCache,
  extractEligibleRecipients,
  WhatsAppBookingNotificationService,
} from "./WhatsAppBookingNotificationService";

function makeBookingContext(overrides: Partial<BookingWhatsAppContext> = {}): BookingWhatsAppContext {
  return {
    uid: "booking-uid-123",
    title: "Özel Müşteri Notu İçeren Başlık",
    startTime: new Date("2026-12-12T11:30:00.000Z"),
    endTime: new Date("2026-12-12T12:00:00.000Z"),
    status: "ACCEPTED",
    user: {
      name: "Dr. Ayşe",
      locale: "tr",
      timeZone: "Europe/Istanbul",
      whatsappPreference: {
        phoneNumber: "+905551112233",
        optedInAt: new Date("2026-12-01T10:00:00.000Z"),
        revokedAt: null,
        noticeVersion: WHATSAPP_NOTICE_VERSION,
      },
    },
    attendees: [
      {
        name: "Mehmet",
        phoneNumber: "+905521191987",
        locale: "tr",
        timeZone: "Europe/Istanbul",
      },
    ],
    whatsappConsent: {
      phoneNumber: "+905521191987",
      optedInAt: new Date("2026-12-05T10:00:00.000Z"),
      revokedAt: null,
      noticeVersion: WHATSAPP_NOTICE_VERSION,
    },
    ...overrides,
  };
}

describe("WhatsAppBookingNotificationService", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearWhatsAppNotificationDedupCache();
  });

  it("extracts only opted-in, non-revoked recipients and deduplicates identical numbers", () => {
    const context = makeBookingContext();
    const recipients = extractEligibleRecipients(context);
    expect(recipients).toHaveLength(2);
    expect(recipients.map((r) => r.role)).toEqual(["host", "guest"]);

    // Revoked guest must be excluded
    const revokedGuest = makeBookingContext({
      whatsappConsent: {
        phoneNumber: "+905521191987",
        optedInAt: new Date("2026-12-05T10:00:00.000Z"),
        revokedAt: new Date("2026-12-06T09:00:00.000Z"),
        noticeVersion: WHATSAPP_NOTICE_VERSION,
      },
    });
    expect(extractEligibleRecipients(revokedGuest).map((r) => r.role)).toEqual(["host"]);

    // Same number for host and guest only produces one recipient
    const sameNumber = makeBookingContext({
      whatsappConsent: {
        phoneNumber: "+905551112233",
        optedInAt: new Date("2026-12-05T10:00:00.000Z"),
        revokedAt: null,
        noticeVersion: WHATSAPP_NOTICE_VERSION,
      },
    });
    expect(extractEligibleRecipients(sameNumber)).toHaveLength(1);
  });

  it("builds privacy-safe Turkish and English booking messages without leaking titles or forbidden words", () => {
    const trMessage = buildBookingWhatsAppMessage({
      eventType: "BOOKING_CREATED",
      startTime: new Date("2026-12-12T11:30:00.000Z"),
      locale: "tr",
      timeZone: "Europe/Istanbul",
    });
    expect(trMessage).toContain("Randevunuz onaylandı");
    expect(trMessage).toContain("DUR");
    expect(trMessage.toLowerCase()).not.toContain("altyapı");

    const enMessage = buildBookingWhatsAppMessage({
      eventType: "BOOKING_REMINDER",
      startTime: new Date("2026-12-12T11:30:00.000Z"),
      locale: "en",
      timeZone: "Europe/Istanbul",
    });
    expect(enMessage).toContain("upcoming booking");
    expect(enMessage).toContain("STOP");
  });

  it("sends notifications directly via Evolution API to consented recipients and deduplicates rapid repeats", async () => {
    const repository: IWhatsAppConsentRepository = {
      findBookingContextByUid: vi.fn().mockResolvedValue(makeBookingContext()),
      revokeConsentByPhoneNumber: vi.fn(),
    };
    const sendMessage = vi.fn().mockResolvedValue({ success: true, messageId: "WA-1" });

    const service = new WhatsAppBookingNotificationService({
      repository,
      sendMessage,
      isConfigured: () => true,
    });

    const first = await service.notifyBookingEventSafe("booking-uid-123", "BOOKING_CREATED");
    expect(first.sentCount).toBe(2);
    expect(first.failedCount).toBe(0);
    expect(sendMessage).toHaveBeenCalledTimes(2);

    // Immediate duplicate call within dedup window is skipped
    const duplicate = await service.notifyBookingEventSafe("booking-uid-123", "BOOKING_CREATED");
    expect(duplicate.sentCount).toBe(0);
    expect(duplicate.skippedCount).toBe(2);
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it("isolates transport and repository errors so booking flows are never blocked", async () => {
    const failingRepo: IWhatsAppConsentRepository = {
      findBookingContextByUid: vi.fn().mockRejectedValue(new Error("DB connection lost")),
      revokeConsentByPhoneNumber: vi.fn(),
    };
    const serviceWithRepoFailure = new WhatsAppBookingNotificationService({
      repository: failingRepo,
      sendMessage: vi.fn(),
      isConfigured: () => true,
    });

    await expect(
      serviceWithRepoFailure.notifyBookingEventSafe("booking-uid-123", "BOOKING_CANCELLED")
    ).resolves.toMatchObject({
      configured: true,
      sentCount: 0,
    });

    const partialRepo: IWhatsAppConsentRepository = {
      findBookingContextByUid: vi.fn().mockResolvedValue(makeBookingContext()),
      revokeConsentByPhoneNumber: vi.fn(),
    };
    const sendMessage = vi
      .fn()
      .mockRejectedValueOnce(new Error("Network timeout"))
      .mockResolvedValueOnce({ success: true, messageId: "WA-2" });

    const serviceWithPartialFailure = new WhatsAppBookingNotificationService({
      repository: partialRepo,
      sendMessage,
      isConfigured: () => true,
    });

    const summary = await serviceWithPartialFailure.notifyBookingEventSafe(
      "booking-uid-123",
      "BOOKING_RESCHEDULED"
    );
    expect(summary.failedCount).toBe(1);
    expect(summary.sentCount).toBe(1);
  });

  it("no-ops without hitting repository when Evolution API is not configured", async () => {
    const findBookingContextByUid = vi.fn();
    const service = new WhatsAppBookingNotificationService({
      repository: {
        findBookingContextByUid,
        revokeConsentByPhoneNumber: vi.fn(),
      },
      sendMessage: vi.fn(),
      isConfigured: () => false,
    });

    const summary = await service.notifyBookingEventSafe("booking-uid-123", "BOOKING_CREATED");
    expect(summary.configured).toBe(false);
    expect(findBookingContextByUid).not.toHaveBeenCalled();
  });

  it("includes verified /yorum/<token> link only for guests and sends BOOKING_COMPLETED only to guests", async () => {
    const repository: IWhatsAppConsentRepository = {
      findBookingContextByUid: vi.fn().mockResolvedValue(makeBookingContext()),
      revokeConsentByPhoneNumber: vi.fn(),
    };
    const sendMessage = vi.fn().mockResolvedValue({ success: true, messageId: "WA-REVIEW" });

    const service = new WhatsAppBookingNotificationService({
      repository,
      sendMessage,
      isConfigured: () => true,
    });

    await service.notifyBookingEventSafe("booking-uid-123", "BOOKING_CREATED");
    expect(sendMessage).toHaveBeenCalledTimes(2);
    const hostCall = sendMessage.mock.calls[0][0];
    const guestCall = sendMessage.mock.calls[1][0];
    expect(hostCall.text).not.toContain("/yorum/");
    expect(guestCall.text).toContain("/yorum/");

    sendMessage.mockClear();
    const completedSummary = await service.notifyBookingEventSafe("booking-uid-123", "BOOKING_COMPLETED");
    expect(completedSummary.sentCount).toBe(1);
    expect(sendMessage).toHaveBeenCalledTimes(1);
    expect(sendMessage.mock.calls[0][0].to).toBe("+905521191987");
    expect(sendMessage.mock.calls[0][0].text).toContain("Randevunuz için teşekkür ederiz");
    expect(sendMessage.mock.calls[0][0].text).toContain("/yorum/");
  });
});
