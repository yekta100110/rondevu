import { describe, expect, it } from "vitest";
import { formatWorkingHoursSummary } from "./team-utils";

const labels: Record<string, string> = {
  team_day_mon: "Pzt",
  team_day_tue: "Sal",
  team_day_wed: "Çar",
  team_day_thu: "Per",
  team_day_fri: "Cum",
  team_day_sat: "Cmt",
  team_day_sun: "Paz",
  team_hours_none: "Çalışma saati yok",
};

const t = (key: string, params?: Record<string, string | number>) => {
  if (key === "team_hours_variable") {
    return `${params?.count} gün · Değişken saatler`;
  }
  return labels[key] ?? key;
};

describe("formatWorkingHoursSummary", () => {
  it("returns empty label when working hours are missing or empty", () => {
    expect(formatWorkingHoursSummary(null, t)).toBe("Çalışma saati yok");
    expect(formatWorkingHoursSummary([], t)).toBe("Çalışma saati yok");
  });

  it("compresses consecutive weekdays with identical hours", () => {
    expect(
      formatWorkingHoursSummary(
        [{ days: [1, 2, 3, 4, 5], startTime: "09:00", endTime: "18:00" }],
        t
      )
    ).toBe("Pzt–Cum 09:00–18:00");
  });

  it("compresses Monday through Saturday correctly", () => {
    expect(
      formatWorkingHoursSummary(
        [{ days: [1, 2, 3, 4, 5, 6], startTime: "10:00", endTime: "19:00" }],
        t
      )
    ).toBe("Pzt–Cmt 10:00–19:00");
  });

  it("formats non-contiguous day groups with identical hours", () => {
    expect(
      formatWorkingHoursSummary(
        [{ days: [1, 2, 3, 5], startTime: "09:00", endTime: "17:00" }],
        t
      )
    ).toBe("Pzt–Çar, Cum 09:00–17:00");
  });

  it("summarizes variable schedules across days", () => {
    expect(
      formatWorkingHoursSummary(
        [
          { days: [1, 2, 3, 4], startTime: "09:00", endTime: "18:00" },
          { days: [5], startTime: "10:00", endTime: "16:00" },
        ],
        t
      )
    ).toBe("5 gün · Değişken saatler");
  });
});
