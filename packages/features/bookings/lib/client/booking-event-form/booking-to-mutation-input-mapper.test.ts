import { EventTypeMetaDataSchema, userMetadata } from "@rondevu/prisma/zod-utils";
import { describe, expect, it } from "vitest";
import { bookingCreateBodySchema } from "../../bookingCreateBodySchema";
import { mapBookingToMutationInput } from "./booking-to-mutation-input-mapper";

const baseBookingOptions = {
  date: "2026-12-10T10:00:00.000Z",
  duration: 30,
  timeZone: "Europe/Istanbul",
  language: "tr",
  rescheduleUid: undefined,
  rescheduledBy: undefined,
  username: "test-user",
};

describe("booking verification & WhatsApp phone flow", () => {
  it("reuses the entered phone number for WhatsApp on phone-confirmed events without requiring a second phone input", () => {
    const result = mapBookingToMutationInput({
      ...baseBookingOptions,
      event: {
        id: 1,
        length: 30,
        slug: "telefon-randevu",
        schedulingType: null,
        recurringEvent: null,
        metadata: { confirmationOption: "phone" },
        bookingFields: [
          { name: "name", type: "name", required: true, hidden: false, editable: "system" },
          { name: "email", type: "email", required: false, hidden: true, editable: "system-but-optional" },
          {
            name: "attendeePhoneNumber",
            type: "phone",
            required: true,
            hidden: false,
            editable: "system-but-optional",
          },
        ],
      },
      values: {
        whatsappConsent: true,
        whatsappPhoneNumber: "",
        responses: {
          name: "Ali Veli",
          attendeePhoneNumber: "0555 111 22 33",
        },
      },
    });

    expect(result.whatsappConsent).toBe(true);
    expect(result.whatsappPhoneNumber).toBe("+905551112233");
    expect((result.responses as Record<string, unknown>).attendeePhoneNumber).toBe("+905551112233");
  });

  it("normalizes local Turkish WhatsApp phone numbers (05xx / 5xx) to E.164 on email-confirmed events", () => {
    const resultWithZero = mapBookingToMutationInput({
      ...baseBookingOptions,
      event: {
        id: 2,
        length: 30,
        slug: "eposta-randevu",
        schedulingType: null,
        recurringEvent: null,
        metadata: { confirmationOption: "email" },
        bookingFields: [
          { name: "name", type: "name", required: true, hidden: false, editable: "system" },
          { name: "email", type: "email", required: true, hidden: false, editable: "system-but-optional" },
          {
            name: "attendeePhoneNumber",
            type: "phone",
            required: false,
            hidden: true,
            editable: "system-but-optional",
          },
        ],
      },
      values: {
        whatsappConsent: true,
        whatsappPhoneNumber: "0532 123 45 67",
        responses: {
          name: "Ayse Yilmaz",
          email: "ayse@example.com",
        },
      },
    });

    expect(resultWithZero.whatsappConsent).toBe(true);
    expect(resultWithZero.whatsappPhoneNumber).toBe("+905321234567");

    const resultWithoutZero = mapBookingToMutationInput({
      ...baseBookingOptions,
      event: {
        id: 2,
        length: 30,
        slug: "eposta-randevu",
        schedulingType: null,
        recurringEvent: null,
        metadata: { confirmationOption: "email" },
        bookingFields: [
          { name: "name", type: "name", required: true, hidden: false, editable: "system" },
          { name: "email", type: "email", required: true, hidden: false, editable: "system-but-optional" },
        ],
      },
      values: {
        whatsappConsent: true,
        whatsappPhoneNumber: "5321234567",
        responses: {
          name: "Ayse Yilmaz",
          email: "ayse@example.com",
        },
      },
    });

    expect(resultWithoutZero.whatsappPhoneNumber).toBe("+905321234567");
  });

  it("clears whatsappPhoneNumber when whatsappConsent is false", () => {
    const result = mapBookingToMutationInput({
      ...baseBookingOptions,
      event: {
        id: 3,
        length: 30,
        slug: "eposta-randevu",
        schedulingType: null,
        recurringEvent: null,
        metadata: { confirmationOption: "email" },
        bookingFields: [
          { name: "name", type: "name", required: true, hidden: false, editable: "system" },
          { name: "email", type: "email", required: true, hidden: false, editable: "system-but-optional" },
        ],
      },
      values: {
        whatsappConsent: false,
        whatsappPhoneNumber: "05321234567",
        responses: {
          name: "Ayse Yilmaz",
          email: "ayse@example.com",
        },
      },
    });

    expect(result.whatsappConsent).toBe(false);
    expect(result.whatsappPhoneNumber).toBeUndefined();
  });

  it("normalizes local Turkish whatsappPhoneNumber in bookingCreateBodySchema", () => {
    const parsed = bookingCreateBodySchema.parse({
      eventTypeId: 1,
      start: "2026-12-10T10:00:00.000Z",
      timeZone: "Europe/Istanbul",
      language: "tr",
      metadata: {},
      whatsappConsent: true,
      whatsappPhoneNumber: "0555 222 33 44",
    });

    expect(parsed.whatsappPhoneNumber).toBe("+905552223344");
  });

  it("preserves confirmationOption in EventTypeMetaDataSchema and accountType in userMetadata", () => {
    const parsedPhoneMeta = EventTypeMetaDataSchema.parse({ confirmationOption: "phone" });
    const parsedEmailMeta = EventTypeMetaDataSchema.parse({ confirmationOption: "email" });
    expect(parsedPhoneMeta?.confirmationOption).toBe("phone");
    expect(parsedEmailMeta?.confirmationOption).toBe("email");

    const parsedPersonal = userMetadata.parse({ accountType: "personal" });
    const parsedTeam = userMetadata.parse({ accountType: "team" });
    expect(parsedPersonal?.accountType).toBe("personal");
    expect(parsedTeam?.accountType).toBe("team");
  });
});
