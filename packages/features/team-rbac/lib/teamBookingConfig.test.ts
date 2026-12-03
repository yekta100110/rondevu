import { describe, expect, it } from "vitest";
import {
  readTeamBookingConfig,
  resolveServiceConfirmationChannel,
  TEAM_BOOKING_CONFIG_KEY,
  writeTeamBookingConfig,
} from "./teamBookingConfig";

describe("teamBookingConfig", () => {
  it("defaults allowAnyStaff to true when metadata is empty", () => {
    expect(readTeamBookingConfig(null)).toEqual({ allowAnyStaff: true });
    expect(readTeamBookingConfig({})).toEqual({ allowAnyStaff: true });
  });

  it("writes allowAnyStaff without clobbering existing Team.metadata keys", () => {
    const existing = {
      rondevuTeam: { bookingOrder: "staff", staffTitles: { "1": "Uzman" } },
      customFlag: 42,
    };
    const next = writeTeamBookingConfig(existing, { allowAnyStaff: false });

    expect(next).toEqual({
      rondevuTeam: { bookingOrder: "staff", staffTitles: { "1": "Uzman" } },
      customFlag: 42,
      [TEAM_BOOKING_CONFIG_KEY]: { allowAnyStaff: false },
    });
    expect(readTeamBookingConfig(next)).toEqual({ allowAnyStaff: false });
  });

  it("reads legacy rondevuTeam.allowAnyStaff when dedicated key is absent", () => {
    expect(readTeamBookingConfig({ rondevuTeam: { allowAnyStaff: false } })).toEqual({
      allowAnyStaff: false,
    });
  });
});

describe("resolveServiceConfirmationChannel", () => {
  it("prioritizes explicit metadata.confirmationOption over bookingFields", () => {
    const phoneOnlyFields = [
      { name: "email", hidden: true, required: false },
      { name: "attendeePhoneNumber", hidden: false, required: true },
    ];
    expect(resolveServiceConfirmationChannel(phoneOnlyFields, { confirmationOption: "email" })).toBe("email");
    expect(resolveServiceConfirmationChannel([], { confirmationOption: "phone" })).toBe("phone");
  });

  it("defaults to email when neither metadata nor phone-only fields request phone", () => {
    expect(resolveServiceConfirmationChannel(null, null)).toBe("email");
    expect(
      resolveServiceConfirmationChannel(
        [
          { name: "email", hidden: false, required: true },
          { name: "attendeePhoneNumber", hidden: true, required: false },
        ],
        {}
      )
    ).toBe("email");
  });

  it("detects phone confirmation from bookingFields when metadata has no explicit option", () => {
    expect(
      resolveServiceConfirmationChannel(
        [
          { name: "email", hidden: true, required: false },
          { name: "attendeePhoneNumber", hidden: false, required: true },
        ],
        {}
      )
    ).toBe("phone");
  });
});
