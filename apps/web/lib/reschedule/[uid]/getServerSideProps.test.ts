import { describe, expect, it } from "vitest";
import { resolveRescheduleDestinationUrls } from "./getServerSideProps";

describe("resolveRescheduleDestinationUrls", () => {
  it("routes team bookings to /team/[slug] with service and staffId query params instead of /team/[slug]/[type]", () => {
    const result = resolveRescheduleDestinationUrls({
      eventUrl: "https://rondevu.org/team/salon-zen/sac-kesimi",
      teamSlug: "salon-zen",
      dynamicGroupSlugRef: null,
      eventTypeSlug: "sac-kesimi",
      bookingUserId: 42,
    });

    expect(result).toEqual({
      isTeamBooking: true,
      destinationBaseUrl: "/team/salon-zen",
      preventionEventUrl: "/team/salon-zen?service=sac-kesimi&staffId=42",
    });
    expect(result.preventionEventUrl).not.toContain("/team/salon-zen/sac-kesimi");
  });

  it("omits empty optional query params for team bookings", () => {
    const result = resolveRescheduleDestinationUrls({
      eventUrl: "https://rondevu.org/team/salon-zen/sac-kesimi",
      teamSlug: "salon-zen",
      dynamicGroupSlugRef: null,
      eventTypeSlug: null,
      bookingUserId: null,
    });

    expect(result).toEqual({
      isTeamBooking: true,
      destinationBaseUrl: "/team/salon-zen",
      preventionEventUrl: "/team/salon-zen",
    });
  });

  it("keeps original eventUrl for individual bookings", () => {
    const result = resolveRescheduleDestinationUrls({
      eventUrl: "https://rondevu.org/ali/sac-kesimi",
      teamSlug: null,
      dynamicGroupSlugRef: null,
      eventTypeSlug: "sac-kesimi",
      bookingUserId: 7,
    });

    expect(result).toEqual({
      isTeamBooking: false,
      destinationBaseUrl: "https://rondevu.org/ali/sac-kesimi",
      preventionEventUrl: "https://rondevu.org/ali/sac-kesimi",
    });
  });

  it("keeps original eventUrl for dynamic group bookings even when teamSlug is present", () => {
    const result = resolveRescheduleDestinationUrls({
      eventUrl: "https://rondevu.org/ali+veli/30min",
      teamSlug: "salon-zen",
      dynamicGroupSlugRef: "ali+veli",
      eventTypeSlug: "30min",
      bookingUserId: 7,
    });

    expect(result).toEqual({
      isTeamBooking: false,
      destinationBaseUrl: "https://rondevu.org/ali+veli/30min",
      preventionEventUrl: "https://rondevu.org/ali+veli/30min",
    });
  });
});
