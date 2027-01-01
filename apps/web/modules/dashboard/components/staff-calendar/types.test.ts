import type { TeamDailyScheduleBookingDto } from "@rondevu/features/voice-confirmation/types";
import { describe, expect, it } from "vitest";
import {
  findNextOpenMinute,
  formatFreeHoursShort,
  getInitials,
  shiftDateKey,
  toWhatsAppDigits,
} from "./types";

function makeBooking(
  startMinute: number,
  durationMinutes: number,
  bookingStatus = "ACCEPTED"
): TeamDailyScheduleBookingDto {
  return {
    bookingId: startMinute,
    bookingUid: `b-${startMinute}`,
    start: "2026-12-29T07:00:00.000Z",
    end: "2026-12-29T07:45:00.000Z",
    startMinute,
    durationMinutes,
    bookingStatus,
    serviceTitle: "Kesim",
    customerName: "Test",
    customerEmail: null,
    customerPhone: null,
    normalizedPhone: null,
    isTrustedPhone: false,
    voiceCall: null,
  };
}

describe("staff-calendar helpers", () => {
  it("shifts date keys cleanly across month/year boundaries", () => {
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("formats free hours with half-hour precision for TR and EN", () => {
    expect(formatFreeHoursShort(0, true)).toBe("0 sa");
    expect(formatFreeHoursShort(90, true)).toBe("1,5 sa");
    expect(formatFreeHoursShort(180, false)).toBe("3 h");
  });

  it("finds next 15-min aligned open slot skipping active bookings and ignoring cancelled ones", () => {
    const bookings = [
      makeBooking(10 * 60, 45, "ACCEPTED"), // 10:00–10:45
      makeBooking(10 * 60 + 45, 30, "CANCELLED"), // cancelled -> available
      makeBooking(11 * 60 + 15, 30, "PENDING"), // 11:15–11:45
    ];
    // At 10:05 today -> candidate starts at 10:15, overlaps 10:00-10:45 -> picks 10:45
    expect(findNextOpenMinute(bookings, 9, 18, true, 10 * 60 + 5)).toBe(10 * 60 + 45);
    // Non-today starts at startHour (09:00)
    expect(findNextOpenMinute(bookings, 9, 18, false, 14 * 60)).toBe(9 * 60);
  });

  it("normalizes Turkish phone numbers for WhatsApp and computes initials", () => {
    expect(toWhatsAppDigits("0532 111 22 33")).toBe("905321112233");
    expect(toWhatsAppDigits("5321112233")).toBe("905321112233");
    expect(getInitials("Ahmet Yılmaz")).toBe("AY");
    expect(getInitials("Zeynep")).toBe("ZE");
  });
});
