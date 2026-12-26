import { WaitlistChannel } from "@rondevu/prisma/enums";
import { describe, expect, it } from "vitest";
import {
  buildPublicAnnouncementWhatsAppText,
  channelDisplayLabel,
  computeQuickDateRange,
  formatCountdownMmSs,
  formatDisplayPhone,
  formatMinutesAsClock,
  formatTimeRangesSummary,
  formatTrMobileInput,
  formatWeekdaysSummary,
  maskTrPhone,
} from "./waitlistFormatters";

describe("waitlistFormatters", () => {
  it("formats Turkish mobile phone input and display values cleanly", () => {
    expect(formatTrMobileInput("5321234567")).toBe("532 123 45 67");
    expect(formatTrMobileInput("05321234567")).toBe("532 123 45 67");
    expect(formatTrMobileInput("+905321234567")).toBe("532 123 45 67");
    expect(formatDisplayPhone("+905321234567")).toBe("0532 123 45 67");
    expect(maskTrPhone("+905321234567")).toBe("0532 ••• 45 67");
  });

  it("formats countdown strings in mm:ss and hh:mm:ss", () => {
    expect(formatCountdownMmSs(0)).toBe("00:00");
    expect(formatCountdownMmSs(522_000)).toBe("08:42");
    expect(formatCountdownMmSs(3_665_000)).toBe("01:01:05");
  });

  it("formats clock minutes, time ranges, and weekdays", () => {
    expect(formatMinutesAsClock(9 * 60 + 30)).toBe("09:30");
    expect(formatTimeRangesSummary([])).toBe("Tüm gün");
    expect(
      formatTimeRangesSummary([
        { startMinute: 9 * 60, endMinute: 12 * 60 },
        { startMinute: 15 * 60, endMinute: 18 * 60 },
      ])
    ).toBe("09:00–12:00, 15:00–18:00");
    expect(formatWeekdaysSummary([1, 3, 5], "tr")).toBe("Pzt, Çar, Cum");
    expect(formatWeekdaysSummary([], "tr")).toBe("Her gün");
  });

  it("computes quick date ranges accurately", () => {
    const base = new Date("2026-12-26T10:00:00Z");
    const next7 = computeQuickDateRange("next_7_days", base);
    expect(next7.dateTo.getTime()).toBeGreaterThan(next7.dateFrom.getTime());

    const exact = computeQuickDateRange("today", base, "2026-12-29");
    expect(exact.dateFrom.getDate()).toBe(29);
    expect(exact.dateTo.getDate()).toBe(29);
  });

  it("builds natural Turkish WhatsApp share text without technical leaks", () => {
    const text = buildPublicAnnouncementWhatsAppText({
      startTime: "2026-12-27T13:00:00Z",
      endTime: "2026-12-27T13:45:00Z",
      timeZone: "Europe/Istanbul",
      serviceTitle: "Saç Kesimi",
      staffName: "Ahmet Kaya",
      shareUrl: "https://rondevu.org/bos-randevu/wls_abc123",
      note: "Son dakika boşluğu",
      locale: "tr",
    });
    expect(text).toContain("Saç Kesimi (Ahmet Kaya)");
    expect(text).toContain("https://rondevu.org/bos-randevu/wls_abc123");
    expect(text).toContain("Son dakika boşluğu");
    expect(text).not.toContain("altyapı");
    expect(channelDisplayLabel(WaitlistChannel.BOTH, "tr")).toBe("WhatsApp + Arama");
  });
});
