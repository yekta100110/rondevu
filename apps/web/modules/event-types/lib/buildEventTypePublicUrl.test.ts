import { describe, expect, it } from "vitest";
import { buildEventTypePublicPath, buildEventTypePublicUrl } from "./buildEventTypePublicUrl";

describe("buildEventTypePublicPath", () => {
  it("builds valid /team/[slug]?service=[eventSlug] path for team event types", () => {
    expect(
      buildEventTypePublicPath({
        profileSlug: "salon-zen",
        eventSlug: "sac-kesimi",
        isTeam: true,
      })
    ).toBe("team/salon-zen?service=sac-kesimi");
  });

  it("does not duplicate team/ prefix when profileSlug already starts with team/", () => {
    expect(
      buildEventTypePublicPath({
        profileSlug: "team/salon-zen",
        eventSlug: "sac-kesimi",
        isTeam: true,
      })
    ).toBe("team/salon-zen?service=sac-kesimi");
  });

  it("returns team/[slug] without query when eventSlug is empty", () => {
    expect(
      buildEventTypePublicPath({
        profileSlug: "salon-zen",
        eventSlug: "",
        isTeam: true,
      })
    ).toBe("team/salon-zen");
  });

  it("keeps [username]/[eventSlug] path for individual event types", () => {
    expect(
      buildEventTypePublicPath({
        profileSlug: "ahmet",
        eventSlug: "danismanlik",
        isTeam: false,
      })
    ).toBe("ahmet/danismanlik");
  });
});

describe("buildEventTypePublicUrl", () => {
  it("builds full team service permalink without 404 /team/[slug]/[type] path", () => {
    const url = buildEventTypePublicUrl({
      bookerUrl: "https://rondevu.org",
      profileSlug: "salon-zen",
      eventSlug: "sac-kesimi",
      isTeam: true,
    });

    expect(url).toBe("https://rondevu.org/team/salon-zen?service=sac-kesimi");
    expect(url).not.toContain("/team/salon-zen/sac-kesimi");
  });

  it("builds full individual event permalink", () => {
    expect(
      buildEventTypePublicUrl({
        bookerUrl: "https://rondevu.org/",
        profileSlug: "ahmet",
        eventSlug: "danismanlik",
        isTeam: false,
      })
    ).toBe("https://rondevu.org/ahmet/danismanlik");
  });
});
