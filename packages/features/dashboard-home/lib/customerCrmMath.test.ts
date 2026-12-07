import { BookingStatus } from "@rondevu/prisma/enums";
import { describe, expect, it } from "vitest";
import type { LedgerEntryDto } from "../types";
import {
  buildCustomerCrmRecords,
  calculateLoyaltyDiscount,
  computeLoyaltyProgress,
  DEFAULT_LOYALTY_SETTINGS,
  normalizeLoyaltySettings,
  type RawCustomerBooking,
} from "./customerCrmMath";

const formatDateKey = (d: Date) => d.toISOString().slice(0, 10);

function makeBooking(overrides: Partial<RawCustomerBooking> & { id: number }): RawCustomerBooking {
  return {
    uid: `uid-${overrides.id}`,
    title: "Saç Kesimi",
    description: null,
    startTime: new Date("2026-12-01T10:00:00.000Z"),
    endTime: new Date("2026-12-01T10:45:00.000Z"),
    status: BookingStatus.ACCEPTED,
    noShowHost: false,
    metadata: null,
    eventType: {
      title: "Saç Kesimi",
      metadata: { displayPrice: { amount: 500, currency: "TRY" } },
    },
    attendees: [
      {
        name: "Ahmet Yılmaz",
        email: "ahmet@example.com",
        phoneNumber: "+905321112233",
        noShow: false,
      },
    ],
    ...overrides,
  };
}

describe("customerCrmMath — Smart Identity Deduplication & Loyalty", () => {
  const now = new Date("2026-12-07T12:00:00.000Z");

  it("merges same email with 2 different phone numbers into a single customer and exposes both phones", () => {
    const bookings: RawCustomerBooking[] = [
      makeBooking({
        id: 1,
        startTime: new Date("2026-11-10T10:00:00.000Z"),
        endTime: new Date("2026-11-10T10:45:00.000Z"),
        attendees: [
          { name: "Ayşe Demir", email: "ayse@example.com", phoneNumber: "+905321112233", noShow: false },
        ],
      }),
      makeBooking({
        id: 2,
        startTime: new Date("2026-12-02T10:00:00.000Z"),
        endTime: new Date("2026-12-02T10:45:00.000Z"),
        attendees: [
          { name: "Ayşe Demir", email: "AYSE@example.com", phoneNumber: "05334445566", noShow: false },
        ],
      }),
    ];

    const customers = buildCustomerCrmRecords({
      bookings,
      ledgerEntries: [],
      notes: [],
      loyaltySettings: DEFAULT_LOYALTY_SETTINGS,
      now,
      formatDateKey,
      canViewFinance: true,
    });

    expect(customers).toHaveLength(1);
    const c = customers[0];
    expect(c.name).toBe("Ayşe Demir");
    expect(c.hasMergedIdentities).toBe(true);
    expect(c.extraContactsCount).toBe(1);
    expect(c.phones).toHaveLength(2);
    expect(c.emails).toHaveLength(1);
    expect(c.completedBookings).toBe(2);
    expect(c.totalSpend).toBe(1000);
  });

  it("merges 2 different emails sharing 1 phone number (including synthetic SMS email) into a single customer", () => {
    const bookings: RawCustomerBooking[] = [
      makeBooking({
        id: 10,
        startTime: new Date("2026-11-01T10:00:00.000Z"),
        endTime: new Date("2026-11-01T10:45:00.000Z"),
        attendees: [
          {
            name: "Mehmet Kaya",
            email: "mehmet.home@example.com",
            phoneNumber: "+905351234567",
            noShow: false,
          },
        ],
      }),
      makeBooking({
        id: 11,
        startTime: new Date("2026-11-15T10:00:00.000Z"),
        endTime: new Date("2026-11-15T10:45:00.000Z"),
        attendees: [
          {
            name: "Mehmet Kaya",
            email: "mehmet.work@company.com",
            phoneNumber: "05351234567",
            noShow: false,
          },
        ],
      }),
      makeBooking({
        id: 12,
        startTime: new Date("2026-12-01T10:00:00.000Z"),
        endTime: new Date("2026-12-01T10:45:00.000Z"),
        attendees: [
          { name: "Mehmet K.", email: "905351234567@sms.rondevu.org", phoneNumber: null, noShow: false },
        ],
      }),
    ];

    const customers = buildCustomerCrmRecords({
      bookings,
      ledgerEntries: [],
      notes: [],
      loyaltySettings: {
        enabled: true,
        targetVisits: 3,
        rewardTitle: "Ücretsiz bakım",
        discountPercent: 100,
      },
      now,
      formatDateKey,
      canViewFinance: true,
    });

    expect(customers).toHaveLength(1);
    const c = customers[0];
    expect(c.hasMergedIdentities).toBe(true);
    expect(c.phones).toHaveLength(1);
    // Synthetic @sms.rondevu.org email should NOT pollute real emails list
    expect(c.emails).toHaveLength(2);
    expect(c.completedBookings).toBe(3);
    expect(c.loyalty.isRewardReady).toBe(true);
    expect(c.loyalty.rewardsEarned).toBe(1);
    expect(c.loyalty.remainingVisits).toBe(0);
  });

  it("transitively merges A(e1,p1) + B(e1,p2) + C(e2,p2) and aggregates open credit", () => {
    const bookings: RawCustomerBooking[] = [
      makeBooking({
        id: 21,
        startTime: new Date("2026-11-01T10:00:00.000Z"),
        endTime: new Date("2026-11-01T10:45:00.000Z"),
        attendees: [{ name: "Zeynep", email: "z1@test.com", phoneNumber: "+905321000001", noShow: false }],
      }),
      makeBooking({
        id: 22,
        startTime: new Date("2026-11-10T10:00:00.000Z"),
        endTime: new Date("2026-11-10T10:45:00.000Z"),
        attendees: [{ name: "Zeynep", email: "z1@test.com", phoneNumber: "+905321000002", noShow: false }],
      }),
      makeBooking({
        id: 23,
        startTime: new Date("2026-11-20T10:00:00.000Z"),
        endTime: new Date("2026-11-20T10:45:00.000Z"),
        attendees: [{ name: "Zeynep", email: "z2@test.com", phoneNumber: "+905321000002", noShow: true }],
      }),
    ];

    const ledgerEntries: LedgerEntryDto[] = [
      {
        id: "cred-1",
        kind: "credit",
        status: "open",
        amount: 350,
        title: "Saç Kesimi",
        category: "Alacak",
        note: null,
        dateKey: "2026-11-10",
        occurredAt: "2026-11-10T10:00:00.000Z",
        settledAt: null,
        settledDateKey: null,
        bookingId: 22,
        bookingUid: "uid-22",
        clientName: "Zeynep",
        clientPhone: "+905321000002",
      },
    ];

    const customers = buildCustomerCrmRecords({
      bookings,
      ledgerEntries,
      notes: [],
      loyaltySettings: DEFAULT_LOYALTY_SETTINGS,
      now,
      formatDateKey,
      canViewFinance: true,
    });

    expect(customers).toHaveLength(1);
    expect(customers[0].phones).toHaveLength(2);
    expect(customers[0].emails).toHaveLength(2);
    expect(customers[0].extraContactsCount).toBe(2);
    expect(customers[0].noShowCount).toBe(1);
    expect(customers[0].openCreditTotal).toBe(350);
    expect(customers[0].openCreditCount).toBe(1);
  });

  it("computes loyalty cycle progress accurately", () => {
    const settings = { enabled: true, targetVisits: 5, rewardTitle: "%20 indirim", discountPercent: 20 };
    expect(computeLoyaltyProgress(0, settings)).toMatchObject({
      cycleProgress: 0,
      remainingVisits: 5,
      rewardsEarned: 0,
      isRewardReady: false,
      tier: "new",
    });
    expect(computeLoyaltyProgress(3, settings)).toMatchObject({
      cycleProgress: 3,
      remainingVisits: 2,
      rewardsEarned: 0,
      isRewardReady: false,
      tier: "loyal",
    });
    expect(computeLoyaltyProgress(5, settings)).toMatchObject({
      cycleProgress: 5,
      remainingVisits: 0,
      rewardsEarned: 1,
      isRewardReady: true,
      tier: "loyal",
    });
    expect(computeLoyaltyProgress(7, settings, 1)).toMatchObject({
      cycleProgress: 2,
      remainingVisits: 3,
      rewardsEarned: 1,
      availableRewards: 0,
      isRewardReady: false,
    });
    expect(computeLoyaltyProgress(7, settings, 0)).toMatchObject({
      rewardsEarned: 1,
      availableRewards: 1,
      isRewardReady: true,
    });
  });

  it("hides synthetic @sms.rondevu.com.tr emails and extracts phone number instead", () => {
    const bookings: RawCustomerBooking[] = [
      makeBooking({
        id: 31,
        attendees: [
          {
            name: "Caner Öz",
            email: "905521191987@sms.rondevu.com.tr",
            phoneNumber: null,
            noShow: false,
          },
        ],
      }),
    ];

    const customers = buildCustomerCrmRecords({
      bookings,
      ledgerEntries: [],
      notes: [],
      loyaltySettings: DEFAULT_LOYALTY_SETTINGS,
      now,
      formatDateKey,
      canViewFinance: true,
    });

    expect(customers).toHaveLength(1);
    expect(customers[0].emails).toHaveLength(0);
    expect(customers[0].primaryEmail).toBeNull();
    expect(customers[0].phones).toHaveLength(1);
    expect(customers[0].phones[0].normalizedKey).toBe("5521191987");
  });

  it("calculates fixed TL and percentage loyalty discounts and filters by eligible services", () => {
    const fixedSettings = normalizeLoyaltySettings({
      enabled: true,
      targetVisits: 2,
      rewardTitle: "2. randevuda 150 TL indirim",
      discountType: "amount",
      discountValue: 150,
      eventTypeIds: [101],
    });

    expect(calculateLoyaltyDiscount(500, fixedSettings)).toMatchObject({
      discountType: "amount",
      discountValue: 150,
      originalAmount: 500,
      discountAmount: 150,
      netAmount: 350,
    });

    // Fixed discount should never exceed original price
    expect(calculateLoyaltyDiscount(100, fixedSettings)).toMatchObject({
      discountAmount: 100,
      netAmount: 0,
    });

    const bookings: RawCustomerBooking[] = [
      makeBooking({ id: 41, eventTypeId: 101 }),
      makeBooking({ id: 42, eventTypeId: 202 }), // non-eligible service
      makeBooking({ id: 43, eventTypeId: 101 }),
    ];

    const customers = buildCustomerCrmRecords({
      bookings,
      ledgerEntries: [],
      notes: [],
      loyaltySettings: fixedSettings,
      now,
      formatDateKey,
      canViewFinance: true,
    });

    expect(customers).toHaveLength(1);
    expect(customers[0].completedBookings).toBe(3);
    expect(customers[0].loyalty.completedCount).toBe(2);
    expect(customers[0].loyalty.isRewardReady).toBe(true);
    expect(customers[0].loyalty.discountType).toBe("amount");
    expect(customers[0].loyalty.discountValue).toBe(150);
  });
});
