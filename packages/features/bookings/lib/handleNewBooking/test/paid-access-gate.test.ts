import prismaMock from "@rondevu/testing/lib/__mocks__/prisma";
import {
  createBookingScenario,
  getBooker,
  getGoogleCalendarCredential,
  getOrganizer,
  getScenarioData,
  mockCalendarToHaveNoBusySlots,
  TestData,
} from "@rondevu/testing/lib/bookingScenario/bookingScenario";
import { BookingStatus, MembershipRole, SchedulingType } from "@rondevu/prisma/enums";
import { getMockRequestDataForBooking } from "@rondevu/testing/lib/bookingScenario/getMockRequestDataForBooking";
import { setupAndTeardown } from "@rondevu/testing/lib/bookingScenario/setupAndTeardown";
import { test } from "@rondevu/testing/lib/fixtures/fixtures";
import { describe, expect, vi } from "vitest";
import { getNewBookingHandler } from "./getNewBookingHandler";

vi.mock("@rondevu/features/auth/lib/verifyCodeUnAuthenticated", () => ({
  verifyCodeUnAuthenticated: vi.fn(),
}));

async function setUpOrganizerEvent() {
  const organizer = getOrganizer({
    name: "Organizer",
    email: "organizer@example.com",
    id: 101,
    schedules: [TestData.schedules.IstWorkHours],
    credentials: [getGoogleCalendarCredential()],
    selectedCalendars: [TestData.selectedCalendars.google],
  });
  await createBookingScenario(
    getScenarioData({
      eventTypes: [{ id: 1, slotInterval: 30, length: 30, users: [{ id: 101 }] }],
      organizer,
      apps: [TestData.apps["google-calendar"]],
    })
  );
  await mockCalendarToHaveNoBusySlots("googlecalendar", {});
  const booker = getBooker({ email: "booker@example.com", name: "Booker" });
  return getMockRequestDataForBooking({
    data: {
      eventTypeId: 1,
      responses: { email: booker.email, name: booker.name, location: { optionValue: "", value: "Ofis" } },
    },
  });
}

describe("New bookings require the organizer's paid access", () => {
  setupAndTeardown();

  test("refuses a new booking when the organizer has no access", async () => {
    const bookingData = await setUpOrganizerEvent();
    await prismaMock.billingManualAccess.deleteMany({ where: { userId: 101 } });

    await expect(getNewBookingHandler()({ bookingData })).rejects.toThrow("organizer_not_accepting_bookings");
    expect(await prismaMock.booking.count()).toBe(0);
  });

  test("accepts the booking while the organizer has access", async () => {
    const bookingData = await setUpOrganizerEvent();

    const booking = await getNewBookingHandler()({ bookingData });
    expect(booking).toEqual(expect.objectContaining({ status: BookingStatus.ACCEPTED }));
  });

  test("accepts a team booking for a managed staff member without personal access when the team owner has access", async () => {
    const teamOwner = getOrganizer({
      name: "Team Owner",
      email: "owner@example.com",
      id: 201,
      schedules: [TestData.schedules.IstWorkHours],
      credentials: [getGoogleCalendarCredential()],
      selectedCalendars: [TestData.selectedCalendars.google],
      teams: [
        {
          membership: { accepted: true, role: MembershipRole.OWNER },
          team: { id: 501, name: "Salon", slug: "salon" },
        },
      ],
    });
    const managedStaff = getOrganizer({
      name: "Managed Staff",
      email: "staff-1@managed.rondevu.invalid",
      id: 202,
      schedules: [TestData.schedules.IstWorkHours],
      credentials: [getGoogleCalendarCredential()],
      selectedCalendars: [TestData.selectedCalendars.google],
      teams: [
        {
          membership: { accepted: true, role: MembershipRole.MEMBER },
          team: { id: 501, name: "Salon", slug: "salon" },
        },
      ],
    });

    await createBookingScenario(
      getScenarioData({
        eventTypes: [
          {
            id: 2,
            slotInterval: 30,
            length: 30,
            teamId: 501,
            schedulingType: SchedulingType.ROUND_ROBIN,
            hosts: [{ userId: 202, isFixed: false }],
          },
        ],
        organizer: teamOwner,
        usersApartFromOrganizer: [managedStaff],
        apps: [TestData.apps["google-calendar"]],
      })
    );
    await mockCalendarToHaveNoBusySlots("googlecalendar", {});
    // Strip personal manual access from the managed staff member while keeping the team owner's access.
    await prismaMock.billingManualAccess.deleteMany({ where: { userId: 202 } });

    const booker = getBooker({ email: "booker@example.com", name: "Booker" });
    const bookingData = getMockRequestDataForBooking({
      data: {
        eventTypeId: 2,
        responses: { email: booker.email, name: booker.name, location: { optionValue: "", value: "Ofis" } },
      },
    });

    const booking = await getNewBookingHandler()({ bookingData });
    expect(booking).toEqual(expect.objectContaining({ status: BookingStatus.ACCEPTED, userId: 202 }));
  });

  test("refuses a team booking when neither the staff member nor the team owner has access", async () => {
    const teamOwner = getOrganizer({
      name: "Team Owner",
      email: "owner2@example.com",
      id: 301,
      schedules: [TestData.schedules.IstWorkHours],
      credentials: [getGoogleCalendarCredential()],
      selectedCalendars: [TestData.selectedCalendars.google],
      teams: [
        {
          membership: { accepted: true, role: MembershipRole.OWNER },
          team: { id: 601, name: "Salon 2", slug: "salon-2" },
        },
      ],
    });
    const managedStaff = getOrganizer({
      name: "Managed Staff",
      email: "staff-2@managed.rondevu.invalid",
      id: 302,
      schedules: [TestData.schedules.IstWorkHours],
      credentials: [getGoogleCalendarCredential()],
      selectedCalendars: [TestData.selectedCalendars.google],
      teams: [
        {
          membership: { accepted: true, role: MembershipRole.MEMBER },
          team: { id: 601, name: "Salon 2", slug: "salon-2" },
        },
      ],
    });

    await createBookingScenario(
      getScenarioData({
        eventTypes: [
          {
            id: 3,
            slotInterval: 30,
            length: 30,
            teamId: 601,
            schedulingType: SchedulingType.ROUND_ROBIN,
            hosts: [{ userId: 302, isFixed: false }],
          },
        ],
        organizer: teamOwner,
        usersApartFromOrganizer: [managedStaff],
        apps: [TestData.apps["google-calendar"]],
      })
    );
    await mockCalendarToHaveNoBusySlots("googlecalendar", {});
    await prismaMock.billingManualAccess.deleteMany({ where: { userId: { in: [301, 302] } } });

    const booker = getBooker({ email: "booker@example.com", name: "Booker" });
    const bookingData = getMockRequestDataForBooking({
      data: {
        eventTypeId: 3,
        responses: { email: booker.email, name: booker.name, location: { optionValue: "", value: "Ofis" } },
      },
    });

    await expect(getNewBookingHandler()({ bookingData })).rejects.toThrow("organizer_not_accepting_bookings");
    expect(await prismaMock.booking.count()).toBe(0);
  });
});
