import {
  createBookingScenario,
  getBooker,
  getGoogleCalendarCredential,
  getOrganizer,
  getScenarioData,
  mockCalendarToHaveNoBusySlots,
  TestData,
} from "@rondevu/testing/lib/bookingScenario/bookingScenario";
import {
  parseAppliedLoyaltyFromMetadata,
  serializeAppliedLoyalty,
} from "@rondevu/features/dashboard-home/lib/customerCrmMath";
import { HttpError } from "@rondevu/lib/http-error";
import { BookingStatus } from "@rondevu/prisma/enums";
import { getMockRequestDataForBooking } from "@rondevu/testing/lib/bookingScenario/getMockRequestDataForBooking";
import { setupAndTeardown } from "@rondevu/testing/lib/bookingScenario/setupAndTeardown";
import { test } from "@rondevu/testing/lib/fixtures/fixtures";
import { describe, expect, vi } from "vitest";
import { getNewBookingHandler } from "./getNewBookingHandler";

vi.mock("@rondevu/features/auth/lib/verifyCodeUnAuthenticated", () => ({
  verifyCodeUnAuthenticated: vi.fn(),
}));

async function setupIndividualEvent(options?: { omitLocationField?: boolean }) {
  const organizer = getOrganizer({
    name: "Bireysel Uzman",
    email: "bireysel@example.com",
    id: 301,
    schedules: [TestData.schedules.IstWorkHours],
    credentials: [getGoogleCalendarCredential()],
    selectedCalendars: [TestData.selectedCalendars.google],
  });

  const bookingFields = options?.omitLocationField
    ? [
        {
          name: "name",
          type: "name",
          required: true,
          editable: "system",
          defaultLabel: "your_name",
          sources: [{ id: "default", type: "default", label: "Default" }],
        },
        {
          name: "email",
          type: "email",
          required: true,
          editable: "system",
          defaultLabel: "email_address",
          sources: [{ id: "default", type: "default", label: "Default" }],
        },
      ]
    : undefined;

  await createBookingScenario(
    getScenarioData({
      eventTypes: [
        {
          id: 31,
          slotInterval: 30,
          length: 30,
          users: [{ id: 301 }],
          ...(bookingFields ? { bookingFields } : {}),
        },
      ],
      organizer,
      apps: [TestData.apps["google-calendar"]],
    })
  );
  await mockCalendarToHaveNoBusySlots("googlecalendar", {});
  const booker = getBooker({ email: "musteri@example.com", name: "Müşteri" });
  return { organizer, booker };
}

describe("Individual account booking 500 regression (YEK-162 #5)", () => {
  setupAndTeardown();

  test("creates an individual booking without 500 when bookingFields omits location", async () => {
    const { booker } = await setupIndividualEvent({ omitLocationField: true });
    const bookingData = getMockRequestDataForBooking({
      data: {
        eventTypeId: 31,
        responses: {
          email: booker.email,
          name: booker.name,
        },
      },
    });

    const booking = await getNewBookingHandler()({ bookingData });
    expect(booking).toEqual(expect.objectContaining({ status: BookingStatus.ACCEPTED }));
  });

  test("creates an individual booking with JSON-stringified appliedLoyalty metadata and parses it back", async () => {
    const { booker } = await setupIndividualEvent();
    const loyaltyPayload = serializeAppliedLoyalty({
      discountType: "percent",
      discountValue: 20,
      originalAmount: 500,
      discountAmount: 100,
      netAmount: 400,
      rewardTitle: "Sadakat İndirimi",
      targetVisits: 5,
    });
    const serialized = JSON.stringify(loyaltyPayload);

    const bookingData = getMockRequestDataForBooking({
      data: {
        eventTypeId: 31,
        metadata: {
          appliedLoyalty: serialized,
        },
        responses: {
          email: booker.email,
          name: booker.name,
          location: { optionValue: "", value: "Ofis" },
        },
      },
    });

    const booking = await getNewBookingHandler()({ bookingData });
    expect(booking).toEqual(expect.objectContaining({ status: BookingStatus.ACCEPTED }));
    expect(parseAppliedLoyaltyFromMetadata(booking.metadata)).toEqual(loyaltyPayload);
  });

  test("returns HttpError 400 instead of 500 when whatsappConsent is true without a valid phone number", async () => {
    const { booker } = await setupIndividualEvent();
    const bookingData = getMockRequestDataForBooking({
      data: {
        eventTypeId: 31,
        whatsappConsent: true,
        responses: {
          email: booker.email,
          name: booker.name,
          location: { optionValue: "", value: "Ofis" },
        },
      },
    });

    await expect(getNewBookingHandler()({ bookingData })).rejects.toSatisfy(
      (err: unknown) => err instanceof HttpError && err.statusCode === 400
    );
  });
});
