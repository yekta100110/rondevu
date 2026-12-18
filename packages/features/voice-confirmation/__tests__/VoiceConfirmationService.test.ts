import { BookingStatus, VoiceConfirmationStatus, VoiceConfirmScheduleMode } from "@rondevu/prisma/enums";
import { describe, expect, it, vi } from "vitest";
import type { VoiceConfirmationRepository } from "../repositories/VoiceConfirmationRepository";
import {
  computeVoiceCallScheduledFor,
  summarizeVoiceConfirmationCalls,
  VoiceConfirmationService,
} from "../services/VoiceConfirmationService";

function createMockRepo(overrides: Partial<Record<keyof VoiceConfirmationRepository, unknown>> = {}) {
  return {
    findSettings: vi.fn().mockResolvedValue(null),
    upsertSettings: vi.fn(),
    findEnabledSettings: vi.fn().mockResolvedValue([]),
    listTrustedPhones: vi.fn().mockResolvedValue([]),
    findTrustedPhoneSet: vi.fn().mockResolvedValue(new Set<string>()),
    upsertTrustedPhone: vi.fn(),
    deleteTrustedPhone: vi.fn().mockResolvedValue(1),
    findUpcomingBookingsForUser: vi.fn().mockResolvedValue([]),
    findUpcomingBookingsForTeam: vi.fn().mockResolvedValue([]),
    findBookingForVoiceAction: vi.fn().mockResolvedValue(null),
    findVoiceCallById: vi.fn().mockResolvedValue(null),
    findVoiceCallBySid: vi.fn().mockResolvedValue(null),
    createVoiceCall: vi.fn(),
    updateVoiceCall: vi.fn(),
    markBookingAccepted: vi.fn().mockResolvedValue(undefined),
    findTeamWithMembersForOwner: vi.fn().mockResolvedValue(null),
    findTeamBookingsForDay: vi.fn().mockResolvedValue([]),
    findUserTeamMembershipRole: vi.fn().mockResolvedValue(null),
    aggregateVoiceCallsByBookingIds: vi.fn().mockResolvedValue([]),
    aggregateVoiceCallsForScope: vi.fn().mockResolvedValue([]),
    findAcceptedMembershipsEventTypeIds: vi.fn().mockResolvedValue([]),
    findBookingsForRevenueEnrichment: vi.fn().mockResolvedValue([]),
    ...overrides,
  } as unknown as VoiceConfirmationRepository;
}

describe("VoiceConfirmationService", () => {
  it("computes scheduledFor for HOURS_BEFORE and FIXED_TIME_ON_DAY", () => {
    const bookingStart = new Date("2026-12-20T12:00:00.000Z"); // 15:00 Europe/Istanbul

    const hoursBefore = computeVoiceCallScheduledFor({
      bookingStart,
      timeZone: "Europe/Istanbul",
      scheduleMode: VoiceConfirmScheduleMode.HOURS_BEFORE,
      hoursBefore: 3,
      fixedTimeHHMM: "09:00",
    });
    expect(hoursBefore.toISOString()).toBe("2026-12-20T09:00:00.000Z");

    const fixedTime = computeVoiceCallScheduledFor({
      bookingStart,
      timeZone: "Europe/Istanbul",
      scheduleMode: VoiceConfirmScheduleMode.FIXED_TIME_ON_DAY,
      hoursBefore: 3,
      fixedTimeHHMM: "09:30",
    });
    expect(fixedTime.toISOString()).toBe("2026-12-20T06:30:00.000Z");
  });

  it("normalizes Turkish phone numbers to E.164 when adding to TrustedPhone", async () => {
    const upsertTrustedPhone = vi.fn().mockResolvedValue({
      id: 7,
      userId: 10,
      teamId: null,
      phone: "+905551234567",
      label: "VIP Müşteri",
      note: null,
      createdAt: new Date("2026-12-18T10:00:00.000Z"),
    });
    const repo = createMockRepo({ upsertTrustedPhone });
    const service = new VoiceConfirmationService({ repository: repo });

    const saved = await service.addTrustedPhone(10, null, {
      phone: "0555 123 45 67",
      label: "VIP Müşteri",
    });

    expect(upsertTrustedPhone).toHaveBeenCalledWith(
      { type: "user", userId: 10 },
      { phone: "+905551234567", label: "VIP Müşteri", note: null }
    );
    expect(saved.phone).toBe("+905551234567");
  });

  it("handles Gather digit=1 by confirming call and accepting pending booking", async () => {
    const updateVoiceCall = vi.fn().mockResolvedValue({});
    const markBookingAccepted = vi.fn().mockResolvedValue(undefined);
    const repo = createMockRepo({
      findVoiceCallById: vi.fn().mockResolvedValue({
        id: 55,
        bookingId: 101,
        phone: "+905551234567",
        status: VoiceConfirmationStatus.CALLING,
        digitPressed: null,
        booking: {
          id: 101,
          uid: "bk-101",
          title: "Saç Kesimi",
          startTime: new Date("2026-12-20T12:00:00.000Z"),
          status: BookingStatus.PENDING,
          userId: 10,
          eventType: { title: "Saç Kesimi", team: { name: "Salon Yekta", timeZone: "Europe/Istanbul" } },
          user: { id: 10, name: "Ali", username: "ali", timeZone: "Europe/Istanbul" },
          attendees: [{ name: "Mehmet", phoneNumber: "+905551234567" }],
        },
      }),
      updateVoiceCall,
      markBookingAccepted,
    });

    const service = new VoiceConfirmationService({ repository: repo });
    const res = await service.handleGatherCallback({
      callId: 55,
      digit: "1",
      appBaseUrl: "https://rondevu.org",
    });

    expect(res.status).toBe(VoiceConfirmationStatus.CONFIRMED);
    expect(res.twiml).toContain("randevunuz onaylandı");
    expect(updateVoiceCall).toHaveBeenCalledWith(
      55,
      expect.objectContaining({ status: VoiceConfirmationStatus.CONFIRMED, digitPressed: "1" })
    );
    expect(markBookingAccepted).toHaveBeenCalledWith(101);
  });

  it("handles Gather digit=2 by cancelling call and invoking booking cancellation service", async () => {
    const updateVoiceCall = vi.fn().mockResolvedValue({});
    const cancelBooking = vi.fn().mockResolvedValue(undefined);
    const repo = createMockRepo({
      findVoiceCallById: vi.fn().mockResolvedValue({
        id: 56,
        bookingId: 102,
        phone: "+905551234567",
        status: VoiceConfirmationStatus.CALLING,
        digitPressed: null,
        booking: {
          id: 102,
          uid: "bk-102",
          title: "Cilt Bakımı",
          startTime: new Date("2026-12-20T12:00:00.000Z"),
          status: BookingStatus.ACCEPTED,
          userId: 10,
          eventType: { title: "Cilt Bakımı", team: null },
          user: { id: 10, name: "Ayşe", username: "ayse", timeZone: "Europe/Istanbul" },
          attendees: [{ name: "Zeynep", phoneNumber: "+905551234567" }],
        },
      }),
      updateVoiceCall,
    });

    const service = new VoiceConfirmationService({ repository: repo, cancelBooking });
    const res = await service.handleGatherCallback({
      callId: 56,
      digit: "2",
      appBaseUrl: "https://rondevu.org",
    });

    expect(res.status).toBe(VoiceConfirmationStatus.CANCELLED);
    expect(res.twiml).toContain("randevunuz iptal edildi");
    expect(cancelBooking).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: 102, bookingUid: "bk-102" })
    );
  });

  it("records NO_ANSWER and FAILED on status callback without overwriting CONFIRMED", async () => {
    const updateVoiceCall = vi.fn().mockResolvedValue({});
    const repo = createMockRepo({
      findVoiceCallById: vi
        .fn()
        .mockResolvedValueOnce({
          id: 70,
          status: VoiceConfirmationStatus.CALLING,
          digitPressed: null,
        })
        .mockResolvedValueOnce({
          id: 71,
          status: VoiceConfirmationStatus.CONFIRMED,
          digitPressed: "1",
        }),
      updateVoiceCall,
    });

    const service = new VoiceConfirmationService({ repository: repo });

    const r1 = await service.handleStatusCallback({ callId: 70, callStatus: "no-answer" });
    expect(r1).toEqual({ updated: true, status: VoiceConfirmationStatus.NO_ANSWER });
    expect(updateVoiceCall).toHaveBeenCalledWith(70, {
      status: VoiceConfirmationStatus.NO_ANSWER,
      lastError: null,
    });

    const r2 = await service.handleStatusCallback({ callId: 71, callStatus: "completed" });
    expect(r2).toEqual({ updated: false, status: VoiceConfirmationStatus.CONFIRMED });
  });

  it("cron triggers calls for due bookings, skips trusted phones, and ignores future bookings", async () => {
    const now = new Date("2026-12-20T10:00:00.000Z");
    const createVoiceCall = vi
      .fn()
      .mockImplementation(async (data: { bookingId: number; status: VoiceConfirmationStatus }) => ({
        id: data.bookingId * 10,
        ...data,
      }));
    const updateVoiceCall = vi.fn().mockResolvedValue({});
    const placeCall = vi.fn().mockResolvedValue({
      success: true,
      mode: "simulation",
      callSid: "SIM_TEST_1",
    });

    const repo = createMockRepo({
      findEnabledSettings: vi.fn().mockResolvedValue([
        {
          id: 1,
          ownerUserId: 10,
          teamId: null,
          enabled: true,
          scheduleMode: VoiceConfirmScheduleMode.HOURS_BEFORE,
          hoursBefore: 3,
          fixedTimeHHMM: "09:00",
          skipTrustedPhones: true,
          maxRetries: 2,
          ownerUser: { id: 10, name: "Salon", username: "salon", timeZone: "Europe/Istanbul" },
          team: null,
        },
      ]),
      findTrustedPhoneSet: vi.fn().mockResolvedValue(new Set(["+905559998877"])),
      findUpcomingBookingsForUser: vi.fn().mockResolvedValue([
        // Due & normal -> should trigger call
        {
          id: 1,
          uid: "u1",
          title: "Kesim",
          startTime: new Date("2026-12-20T12:00:00.000Z"), // scheduledFor 09:00 <= 10:00
          endTime: new Date("2026-12-20T12:30:00.000Z"),
          status: BookingStatus.ACCEPTED,
          userId: 10,
          smsReminderNumber: null,
          attendees: [{ name: "Müşteri 1", email: "a@b.com", phoneNumber: "0555 111 22 33" }],
          voiceConfirmationCalls: [],
        },
        // Due & trusted -> should SKIPPED_TRUSTED without calling
        {
          id: 2,
          uid: "u2",
          title: "Boya",
          startTime: new Date("2026-12-20T11:30:00.000Z"), // scheduledFor 08:30 <= 10:00
          endTime: new Date("2026-12-20T12:30:00.000Z"),
          status: BookingStatus.ACCEPTED,
          userId: 10,
          smsReminderNumber: null,
          attendees: [{ name: "VIP", email: "vip@b.com", phoneNumber: "0555 999 88 77" }],
          voiceConfirmationCalls: [],
        },
        // Not due yet (starts at 16:00 -> scheduledFor 13:00 > 10:00)
        {
          id: 3,
          uid: "u3",
          title: "Bakım",
          startTime: new Date("2026-12-20T16:00:00.000Z"),
          endTime: new Date("2026-12-20T16:30:00.000Z"),
          status: BookingStatus.ACCEPTED,
          userId: 10,
          smsReminderNumber: null,
          attendees: [{ name: "Gelecek", email: "g@b.com", phoneNumber: "0555 333 44 55" }],
          voiceConfirmationCalls: [],
        },
      ]),
      createVoiceCall,
      updateVoiceCall,
    });

    const service = new VoiceConfirmationService({ repository: repo, placeCall });
    const summary = await service.processDueVoiceConfirmations(now, "https://rondevu.org");

    expect(summary.settingsChecked).toBe(1);
    expect(summary.bookingsEvaluated).toBe(3);
    expect(summary.callsTriggered).toBe(1);
    expect(summary.skippedTrusted).toBe(1);
    expect(summary.failedCalls).toBe(0);
    expect(placeCall).toHaveBeenCalledTimes(1);
    expect(placeCall).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "+905551112233",
      })
    );
  });

  it("summarizes latest voice confirmation call statuses accurately", () => {
    const stats = summarizeVoiceConfirmationCalls([
      {
        bookingId: 1,
        status: VoiceConfirmationStatus.NO_ANSWER,
        createdAt: new Date("2026-12-20T09:00:00Z"),
      },
      {
        bookingId: 1,
        status: VoiceConfirmationStatus.CONFIRMED,
        createdAt: new Date("2026-12-20T10:00:00Z"),
      },
      {
        bookingId: 2,
        status: VoiceConfirmationStatus.CANCELLED,
        createdAt: new Date("2026-12-20T10:00:00Z"),
      },
      {
        bookingId: 3,
        status: VoiceConfirmationStatus.SKIPPED_TRUSTED,
        createdAt: new Date("2026-12-20T10:00:00Z"),
      },
      {
        bookingId: 4,
        status: VoiceConfirmationStatus.NO_ANSWER,
        createdAt: new Date("2026-12-20T10:00:00Z"),
      },
    ]);

    expect(stats.total).toBe(4);
    expect(stats.confirmed).toBe(1);
    expect(stats.cancelled).toBe(1);
    expect(stats.skippedTrusted).toBe(1);
    expect(stats.noAnswer).toBe(1);
    expect(stats.confirmRate).toBe(33.3);
  });
});
