import { BookingStatus } from "@rondevu/prisma/enums";
import { describe, expect, it, vi } from "vitest";
import type { DashboardHomeRepository } from "../repositories/DashboardHomeRepository";
import { DashboardHomeService } from "./DashboardHomeService";

function makeViewer(overrides = {}) {
  return {
    id: 10,
    email: "owner@studio.com",
    name: "Salon Sahibi",
    timeZone: "Europe/Istanbul",
    locale: "tr",
    ...overrides,
  };
}

function makeMockRepo(overrides: Partial<DashboardHomeRepository> = {}): DashboardHomeRepository {
  return {
    findOwnedTeamEventTypeIds: vi.fn().mockResolvedValue([]),
    existsInScope: vi.fn().mockResolvedValue(true),
    findBookingsInRange: vi.fn().mockResolvedValue([]),
    findBookingsForCustomers: vi.fn().mockResolvedValue([]),
    findBookingInScopeById: vi.fn().mockResolvedValue(null),
    countActiveByAttendeeEmail: vi.fn().mockResolvedValue(0),
    countHistoricalNoShowsForBookings: vi.fn().mockResolvedValue(new Map()),
    findNoShowAttendeesInRange: vi.fn().mockResolvedValue([]),
    findScheduleAvailability: vi.fn().mockResolvedValue([]),
    updateBookingNoShow: vi.fn().mockResolvedValue(undefined),
    getUserLedger: vi.fn().mockResolvedValue([]),
    saveUserLedger: vi.fn().mockResolvedValue([]),
    getRecurringExpenses: vi.fn().mockResolvedValue([]),
    saveRecurringExpenses: vi.fn().mockResolvedValue([]),
    getLoyaltySettings: vi.fn().mockResolvedValue(null),
    saveLoyaltySettings: vi.fn().mockResolvedValue(undefined),
    getCustomerNotes: vi.fn().mockResolvedValue([]),
    saveCustomerNotes: vi.fn().mockResolvedValue([]),
    findServicesForScope: vi.fn().mockResolvedValue([
      {
        id: 201,
        title: "Saç Kesimi",
        length: 45,
        userId: 10,
        metadata: { displayPrice: { amount: 600, currency: "TRY" } },
      },
      {
        id: 202,
        title: "Fön",
        length: 30,
        userId: 10,
        metadata: { displayPrice: { amount: 250, currency: "TRY" } },
      },
    ]),
    findEventTypeForLoyalty: vi.fn().mockResolvedValue({
      id: 201,
      ownerUserId: 10,
      teamEventTypeIds: [],
      metadata: { displayPrice: { amount: 600, currency: "TRY" } },
    }),
    createManualBooking: vi.fn().mockImplementation(async (input) => ({
      id: 999,
      uid: input.uid,
    })),
    ...overrides,
  } as unknown as DashboardHomeRepository;
}

describe("DashboardHomeService — Manual Booking, Loyalty Expansion & CRM Privacy", () => {
  it("creates manual booking with normalized Turkish phone and synthetic SMS email fallback", async () => {
    const repo = makeMockRepo();
    const service = new DashboardHomeService(repo);

    const res = await service.createManualBooking(makeViewer(), {
      eventTypeId: 201,
      dateKey: "2026-12-10",
      startTimeHHMM: "14:30",
      customerName: "Zeynep Kaya",
      customerPhone: "0532 111 22 33",
      customerEmail: "905321112233@sms.rondevu.com.tr",
    });

    expect(res.id).toBe(999);
    expect(res.appliedLoyalty).toBeNull();
    expect(repo.createManualBooking).toHaveBeenCalledWith(
      expect.objectContaining({
        eventTypeId: 201,
        attendeeName: "Zeynep Kaya",
        attendeePhone: "+905321112233",
        attendeeEmail: "905321112233@sms.rondevu.org",
        metadata: expect.objectContaining({ manualBooking: true }),
      })
    );
  });

  it("applies fixed TL loyalty discount on manual booking only when service is eligible and reward is ready", async () => {
    const completedBookings = [1, 2].map((id) => ({
      id,
      uid: `b-${id}`,
      eventTypeId: 201,
      title: "Saç Kesimi",
      description: null,
      startTime: new Date(`2026-11-0${id}T10:00:00.000Z`),
      endTime: new Date(`2026-11-0${id}T10:45:00.000Z`),
      status: BookingStatus.ACCEPTED,
      noShowHost: false,
      metadata: null,
      eventType: { title: "Saç Kesimi", metadata: { displayPrice: { amount: 600, currency: "TRY" } } },
      attendees: [
        {
          name: "Ali Veli",
          email: "ali@example.com",
          phoneNumber: "+905321112233",
          noShow: false,
        },
      ],
    }));

    const repo = makeMockRepo({
      getLoyaltySettings: vi.fn().mockResolvedValue({
        enabled: true,
        targetVisits: 2,
        discountType: "amount",
        discountValue: 150,
        discountPercent: null,
        eventTypeIds: [201],
        note: "3. randevuda 150 TL indirim",
      }),
      findBookingsForCustomers: vi.fn().mockResolvedValue(completedBookings),
    });

    const service = new DashboardHomeService(repo);

    // Eligible service (201) -> applies 150 TL discount on 600 TL
    const eligibleRes = await service.createManualBooking(makeViewer(), {
      eventTypeId: 201,
      dateKey: "2026-12-10",
      startTimeHHMM: "15:00",
      customerName: "Ali Veli",
      customerPhone: "+905321112233",
      applyLoyaltyDiscount: true,
    });

    expect(eligibleRes.appliedLoyalty).toMatchObject({
      discountType: "amount",
      discountValue: 150,
      originalAmount: 600,
      discountAmount: 150,
      netAmount: 450,
    });

    // Non-eligible service (202) -> returns null
    (repo.findEventTypeForLoyalty as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      id: 202,
      ownerUserId: 10,
      teamEventTypeIds: [],
      metadata: { displayPrice: { amount: 250, currency: "TRY" } },
    });

    const nonEligibleRes = await service.createManualBooking(makeViewer(), {
      eventTypeId: 202,
      dateKey: "2026-12-10",
      startTimeHHMM: "16:00",
      customerName: "Ali Veli",
      customerPhone: "+905321112233",
      applyLoyaltyDiscount: true,
    });

    expect(nonEligibleRes.appliedLoyalty).toBeNull();
  });

  it("hides synthetic @sms.rondevu.com.tr emails in listCustomers output", async () => {
    const repo = makeMockRepo({
      findBookingsForCustomers: vi.fn().mockResolvedValue([
        {
          id: 50,
          uid: "b-50",
          title: "Saç Kesimi",
          description: null,
          startTime: new Date("2026-12-01T10:00:00.000Z"),
          endTime: new Date("2026-12-01T10:45:00.000Z"),
          status: BookingStatus.ACCEPTED,
          noShowHost: false,
          metadata: null,
          eventType: { title: "Saç Kesimi", metadata: { displayPrice: { amount: 500, currency: "TRY" } } },
          attendees: [
            {
              name: "Merve Demir",
              email: "905521191987@sms.rondevu.com.tr",
              phoneNumber: null,
              noShow: false,
            },
          ],
        },
      ]),
    });

    const service = new DashboardHomeService(repo);
    const list = await service.listCustomers(makeViewer(), { search: "" });

    expect(list.customers).toHaveLength(1);
    expect(list.customers[0].emails).toEqual([]);
    expect(list.customers[0].primaryEmail).toBeNull();
    expect(list.customers[0].phones.some((p) => p.value.replace(/\D/g, "").endsWith("5521191987"))).toBe(
      true
    );
  });

  it("assigns manual booking to selected team staffUserId when authorized and rejects non-members", async () => {
    const repo = makeMockRepo({
      isTeamMember: vi.fn().mockImplementation(async (_teamId: number, userId: number) => userId === 25),
    });
    const service = new DashboardHomeService(repo);
    vi.spyOn(
      service as unknown as { resolveContext: () => Promise<unknown> },
      "resolveContext"
    ).mockResolvedValue({
      workspaceMode: "team",
      teamId: 77,
      staffRole: "OWNER",
      permissions: {
        canManageAllBookings: true,
        canManageTeam: true,
      },
      scope: { userId: 10, eventTypeIds: [201] },
    });

    await service.createManualBooking(makeViewer(), {
      eventTypeId: 201,
      dateKey: "2026-12-29",
      startTimeHHMM: "11:30",
      customerName: "Ayşe Demir",
      customerPhone: "0532 000 11 22",
      staffUserId: 25,
    });

    expect(repo.isTeamMember).toHaveBeenCalledWith(77, 25);
    expect(repo.createManualBooking).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 25,
        eventTypeId: 201,
      })
    );

    await expect(
      service.createManualBooking(makeViewer(), {
        eventTypeId: 201,
        dateKey: "2026-12-29",
        startTimeHHMM: "12:00",
        customerName: "Selin Kaya",
        customerPhone: "0532 000 33 44",
        staffUserId: 99,
      })
    ).rejects.toThrow("Seçilen personel bu ekibin üyesi değil.");
  });
});
