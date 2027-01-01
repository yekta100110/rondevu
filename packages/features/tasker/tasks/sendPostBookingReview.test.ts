import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma, mockSendEmail, mockNotifyWhatsApp, mockGetTranslation } = vi.hoisted(() => ({
  mockPrisma: {
    booking: {
      findUnique: vi.fn(),
    },
  },
  mockSendEmail: vi.fn(),
  mockNotifyWhatsApp: vi.fn(),
  mockGetTranslation: vi.fn(),
}));

vi.mock("@rondevu/prisma", () => ({
  prisma: mockPrisma,
}));

vi.mock("@rondevu/emails/email-manager", () => ({
  sendAttendeePostBookingReviewEmail: mockSendEmail,
}));

vi.mock("@rondevu/features/whatsapp/services/WhatsAppBookingNotificationService", () => ({
  notifyBookingWhatsAppSafe: mockNotifyWhatsApp,
}));

vi.mock("@rondevu/i18n/server", () => ({
  getTranslation: mockGetTranslation,
}));

import { verifyReviewToken } from "@rondevu/lib/reviews/reviewToken";
import { sendPostBookingReview } from "./sendPostBookingReview";

describe("sendPostBookingReview task", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetTranslation.mockResolvedValue((key: string) => key);
    mockSendEmail.mockResolvedValue(undefined);
    mockNotifyWhatsApp.mockResolvedValue({ sentCount: 1 });
  });

  it("sends post-booking email (skipping sms placeholder email) and WhatsApp BOOKING_COMPLETED with signed review link", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 42,
      uid: "bk-post-42",
      title: "Saç Kesimi",
      status: "ACCEPTED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      businessReview: null,
      eventType: {
        title: "Saç Kesimi",
        team: { name: "Salon Atlas" },
      },
      user: { name: "Usta Ali", username: "usta-ali" },
      attendees: [
        { name: "Zeynep", email: "zeynep@example.com", locale: "tr" },
        { name: "SMS Müşteri", email: "905551112233@sms.rondevu.com.tr", locale: "tr" },
      ],
    });

    await sendPostBookingReview(JSON.stringify({ bookingId: 42, bookingUid: "bk-post-42" }));

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const emailArg = mockSendEmail.mock.calls[0][0];
    expect(emailArg.attendeeEmail).toBe("zeynep@example.com");
    expect(emailArg.businessName).toBe("Salon Atlas");
    expect(emailArg.reviewUrl).toContain("/yorum/");

    const token = emailArg.reviewUrl.split("/yorum/")[1];
    expect(verifyReviewToken(token)).toMatchObject({
      valid: true,
      bookingUid: "bk-post-42",
    });

    expect(mockNotifyWhatsApp).toHaveBeenCalledWith("bk-post-42", "BOOKING_COMPLETED");
  });

  it("skips already reviewed or cancelled bookings", async () => {
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 43,
      uid: "bk-reviewed",
      title: "Saç Kesimi",
      status: "ACCEPTED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      businessReview: { id: 1 },
      eventType: null,
      user: { name: "Ali", username: "ali" },
      attendees: [{ name: "Mert", email: "mert@example.com", locale: "tr" }],
    });

    await sendPostBookingReview(JSON.stringify({ bookingUid: "bk-reviewed" }));
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockNotifyWhatsApp).not.toHaveBeenCalled();

    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      id: 44,
      uid: "bk-cancelled",
      title: "Saç Kesimi",
      status: "CANCELLED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      businessReview: null,
      eventType: null,
      user: { name: "Ali", username: "ali" },
      attendees: [{ name: "Mert", email: "mert@example.com", locale: "tr" }],
    });

    await sendPostBookingReview(JSON.stringify({ bookingUid: "bk-cancelled" }));
    expect(mockSendEmail).not.toHaveBeenCalled();
    expect(mockNotifyWhatsApp).not.toHaveBeenCalled();
  });
});
