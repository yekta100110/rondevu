import { assignLanes } from "@rondevu/features/dashboard/lib/viewUtils";
import type { TeamDailyScheduleBookingDto } from "@rondevu/features/voice-confirmation/types";
import { describe, expect, it } from "vitest";
import {
  computeBlockHeightPx,
  computeFitHourHeight,
  computeVisualEndMinute,
  findNextOpenMinute,
  formatFreeHoursShort,
  getCardTier,
  getInitials,
  getMinBlockHeightPx,
  MIN_FIT_HOUR_PX,
  shiftDateKey,
  toWhatsAppDigits,
  ZOOM_HOUR_HEIGHT_PX,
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
    expect(findNextOpenMinute(bookings, 9, 18, true, 10 * 60 + 5)).toBe(10 * 60 + 45);
    expect(findNextOpenMinute(bookings, 9, 18, false, 14 * 60)).toBe(9 * 60);
  });

  it("normalizes Turkish phone numbers for WhatsApp and computes initials", () => {
    expect(toWhatsAppDigits("0532 111 22 33")).toBe("905321112233");
    expect(toWhatsAppDigits("5321112233")).toBe("905321112233");
    expect(getInitials("Ahmet Yılmaz")).toBe("AY");
    expect(getInitials("Zeynep")).toBe("ZE");
  });

  it("computes dynamic fit hour heights for 1440x900 and 1366x768 without exceeding MIN_FIT_HOUR_PX floor", () => {
    // 1440x900 individual: 758px track / 13 hours (08:00-21:00) = ~58.3px/h
    expect(computeFitHourHeight(758, 13)).toBeCloseTo(58.31, 1);
    // 1366x768 team: 590px track / 13 hours = ~45.38px/h
    expect(computeFitHourHeight(590, 13)).toBeCloseTo(45.38, 1);
    // Extreme 20-hour day in small container clamps at MIN_FIT_HOUR_PX (36px)
    expect(computeFitHourHeight(400, 20)).toBe(MIN_FIT_HOUR_PX);
  });

  it("classifies 4 adaptive card tiers cleanly", () => {
    expect(getCardTier(20)).toBe("T0");
    expect(getCardTier(25)).toBe("T0");
    expect(getCardTier(26)).toBe("T1");
    expect(getCardTier(39)).toBe("T1");
    expect(getCardTier(40)).toBe("T2");
    expect(getCardTier(61)).toBe("T2");
    expect(getCardTier(62)).toBe("T3");
  });

  it("prevents vertical pixel overlap for back-to-back 15-min bookings across fit and zoom heights", () => {
    const bookings = [
      makeBooking(10 * 60, 15, "ACCEPTED"), // 10:00–10:15
      makeBooking(10 * 60 + 15, 15, "ACCEPTED"), // 10:15–10:30
      makeBooking(10 * 60 + 30, 15, "ACCEPTED"), // 10:30–10:45
    ];

    const scenarios: Array<{ hourHeightPx: number; minHeightPx: number }> = [
      { hourHeightPx: MIN_FIT_HOUR_PX, minHeightPx: getMinBlockHeightPx("fit") },
      { hourHeightPx: 45.4, minHeightPx: getMinBlockHeightPx("fit") },
      { hourHeightPx: 58.3, minHeightPx: getMinBlockHeightPx("fit") },
      { hourHeightPx: ZOOM_HOUR_HEIGHT_PX, minHeightPx: getMinBlockHeightPx("zoom") },
    ];

    for (const { hourHeightPx, minHeightPx } of scenarios) {
      const laned = assignLanes(
        bookings.map((b) => ({
          booking: b,
          start: b.startMinute,
          end: computeVisualEndMinute(b.startMinute, b.durationMinutes, hourHeightPx, minHeightPx),
        }))
      );

      for (let i = 0; i < laned.length; i += 1) {
        for (let j = i + 1; j < laned.length; j += 1) {
          if (laned[i].lane !== laned[j].lane) continue;
          const topA = (laned[i].booking.startMinute / 60) * hourHeightPx + 1;
          const bottomA =
            topA + computeBlockHeightPx(laned[i].booking.durationMinutes, hourHeightPx, minHeightPx);
          const topB = (laned[j].booking.startMinute / 60) * hourHeightPx + 1;
          expect(bottomA).toBeLessThanOrEqual(topB);
        }
      }
    }
  });

  it("keeps consecutive 30-min bookings in a single lane at fit 1366x768 (11h) and zoom density", () => {
    const scenarios = [
      { hourHeightPx: 53.6, minHeightPx: getMinBlockHeightPx("fit") }, // 30m = 26.8px >= 22px
      { hourHeightPx: ZOOM_HOUR_HEIGHT_PX, minHeightPx: getMinBlockHeightPx("zoom") }, // 30m = 36px >= 30px
    ];

    for (const { hourHeightPx, minHeightPx } of scenarios) {
      const bookings = [makeBooking(10 * 60, 30, "ACCEPTED"), makeBooking(10 * 60 + 30, 30, "ACCEPTED")];
      const laned = assignLanes(
        bookings.map((b) => ({
          booking: b,
          start: b.startMinute,
          end: computeVisualEndMinute(b.startMinute, b.durationMinutes, hourHeightPx, minHeightPx),
        }))
      );
      expect(laned[0].lanes).toBe(1);
      expect(laned[1].lanes).toBe(1);
    }
  });
});
