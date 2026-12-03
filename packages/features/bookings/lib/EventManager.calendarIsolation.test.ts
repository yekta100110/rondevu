import { describe, expect, it, vi } from "vitest";

vi.mock("@rondevu/features/calendars/lib/CalendarManager", () => ({
  createEvent: vi.fn(async (credential: { id: number; type: string; userId?: number | null }) => ({
    type: credential.type,
    success: true,
    uid: `evt-${credential.id}`,
    credentialId: credential.id,
    createdEvent: { id: `evt-${credential.id}` },
  })),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));

vi.mock("@rondevu/features/conferencing/lib/videoClient", () => ({
  createMeeting: vi.fn(),
  updateMeeting: vi.fn(),
  deleteMeeting: vi.fn(),
}));

vi.mock("@rondevu/app-store/utils", () => ({
  default: vi.fn((credentials: Array<Record<string, unknown>>) => [
    { name: "Calendar", credentials },
  ]),
}));

vi.mock("@rondevu/features/credentials/repositories/CredentialRepository", () => ({
  CredentialRepository: {
    findCredentialForCalendarServiceById: vi.fn(async ({ id }: { id: number }) => ({
      id,
      type: "google_calendar",
      key: {},
      userId: 202,
      teamId: null,
      invalid: false,
      appId: "google-calendar",
      user: { email: "other@example.com" },
      encryptedKey: null,
      delegatedToId: null,
      delegatedTo: null,
      delegationCredentialId: null,
    })),
  },
}));

import { createEvent } from "@rondevu/features/calendars/lib/CalendarManager";
import type { CalendarEvent } from "@rondevu/types/Calendar";
import type { CredentialForCalendarService } from "@rondevu/types/Credential";
import EventManager from "./EventManager";

function makeCredential(overrides: Partial<CredentialForCalendarService> & { id: number; type: string; userId: number }): CredentialForCalendarService {
  return {
    key: {},
    teamId: null,
    invalid: false,
    appId: overrides.type.replace("_", "-"),
    user: { email: `user${overrides.userId}@example.com` },
    delegatedToId: null,
    delegatedTo: null,
    delegationCredentialId: null,
    ...overrides,
  };
}

describe("EventManager calendar sync isolation", () => {
  it("filters out other staff members' Google, Apple, Outlook and CalDAV credentials", () => {
    const staffACred = makeCredential({ id: 1, type: "google_calendar", userId: 101 });
    const staffBCredGoogle = makeCredential({ id: 2, type: "google_calendar", userId: 202 });
    const staffBCredApple = makeCredential({ id: 3, type: "apple_calendar", userId: 202 });
    const staffBCredOutlook = makeCredential({ id: 4, type: "office365_calendar", userId: 202 });
    const staffBCredCaldav = makeCredential({ id: 5, type: "caldav_calendar", userId: 202 });

    const manager = new EventManager({
      id: 101,
      allowedCalendarUserIds: [101],
      destinationCalendar: null,
      credentials: [staffACred, staffBCredGoogle, staffBCredApple, staffBCredOutlook, staffBCredCaldav],
    });

    expect(manager.calendarCredentials.map((c) => c.id)).toEqual([1]);
    expect(manager.calendarCredentials.every((c) => c.userId === 101)).toBe(true);
  });

  it("never writes a booking to another staff member's destinationCalendar", async () => {
    vi.mocked(createEvent).mockClear();

    const staffACred = makeCredential({ id: 11, type: "google_calendar", userId: 101 });
    const manager = new EventManager({
      id: 101,
      allowedCalendarUserIds: [101],
      destinationCalendar: null,
      credentials: [staffACred],
    });

    const event = {
      type: "team-service",
      title: "Saç Kesimi",
      startTime: "2026-12-03T10:00:00Z",
      endTime: "2026-12-03T10:30:00Z",
      organizer: {
        id: 101,
        name: "Personel A",
        email: "a@example.com",
        timeZone: "Europe/Istanbul",
        language: { translate: (k: string) => k, locale: "tr" },
      },
      attendees: [],
      location: "inPerson",
      destinationCalendar: [
        {
          id: 99,
          integration: "google_calendar",
          externalId: "staff-b@gmail.com",
          primaryEmail: "staff-b@gmail.com",
          userId: 202,
          eventTypeId: null,
          credentialId: 22,
          delegationCredentialId: null,
          domainWideDelegationCredentialId: null,
        },
        {
          id: 88,
          integration: "google_calendar",
          externalId: "staff-a@gmail.com",
          primaryEmail: "staff-a@gmail.com",
          userId: 101,
          eventTypeId: null,
          credentialId: 11,
          delegationCredentialId: null,
          domainWideDelegationCredentialId: null,
        },
      ],
    } as unknown as CalendarEvent;

    await manager.create(event);

    expect(createEvent).toHaveBeenCalledTimes(1);
    const [usedCredential, , externalId] = vi.mocked(createEvent).mock.calls[0];
    expect(usedCredential.userId).toBe(101);
    expect(usedCredential.id).toBe(11);
    expect(externalId).toBe("staff-a@gmail.com");
  });
});
