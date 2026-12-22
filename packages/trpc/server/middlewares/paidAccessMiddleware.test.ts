import { describe, expect, it, vi } from "vitest";
import { assertPaidAccessForMutation } from "./paidAccessMiddleware";

const checkerWith = (hasAccess: boolean) => {
  const checker = { hasAccess: vi.fn().mockResolvedValue(hasAccess) };
  return { checker, getChecker: async () => checker };
};

describe("assertPaidAccessForMutation", () => {
  it("lets mutations through for users with access", async () => {
    const { checker, getChecker } = checkerWith(true);
    await expect(
      assertPaidAccessForMutation({ type: "mutation", userId: 7 }, getChecker)
    ).resolves.toBeUndefined();
    expect(checker.hasAccess).toHaveBeenCalledWith(7);
  });

  it("refuses mutations for users without access", async () => {
    const { getChecker } = checkerWith(false);
    await expect(
      assertPaidAccessForMutation({ type: "mutation", userId: 7 }, getChecker)
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
  });

  it("keeps queries readable so the billing page and redirects still work", async () => {
    const { checker, getChecker } = checkerWith(false);
    await expect(
      assertPaidAccessForMutation({ type: "query", userId: 7 }, getChecker)
    ).resolves.toBeUndefined();
    expect(checker.hasAccess).not.toHaveBeenCalled();
  });

  it("rejects a mutation without a signed-in user", async () => {
    const { getChecker } = checkerWith(true);
    await expect(
      assertPaidAccessForMutation({ type: "mutation", userId: undefined }, getChecker)
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("allows team-workspace mutations when team owner covers access", async () => {
    const checker = {
      hasAccess: vi.fn().mockResolvedValue(false),
      hasTeamAccess: vi.fn().mockResolvedValue(true),
      findFirstCoveredTeamId: vi.fn().mockResolvedValue(42),
    };
    await expect(
      assertPaidAccessForMutation(
        { type: "mutation", userId: 7, workspaceCookie: "team:42" },
        async () => checker
      )
    ).resolves.toBeUndefined();
    expect(checker.hasTeamAccess).toHaveBeenCalledWith(7, 42);
  });

  it("blocks personal-workspace mutations even if user belongs to a covered team", async () => {
    const checker = {
      hasAccess: vi.fn().mockResolvedValue(false),
      hasTeamAccess: vi.fn().mockResolvedValue(true),
      findFirstCoveredTeamId: vi.fn().mockResolvedValue(42),
    };
    await expect(
      assertPaidAccessForMutation(
        { type: "mutation", userId: 7, workspaceCookie: "personal" },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
    expect(checker.hasTeamAccess).not.toHaveBeenCalled();
  });

  it("blocks personal-only mutations (e.g. viewer.teams.create, viewer.eventTypes.create) for unpaid staff even inside a team workspace", async () => {
    const checker = {
      hasAccess: vi.fn().mockResolvedValue(false),
      hasTeamAccess: vi.fn().mockResolvedValue(true),
      findFirstCoveredTeamId: vi.fn().mockResolvedValue(42),
    };
    await expect(
      assertPaidAccessForMutation(
        { type: "mutation", path: "viewer.teams.create", userId: 7, workspaceCookie: "team:42" },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
    await expect(
      assertPaidAccessForMutation(
        { type: "mutation", path: "viewer.eventTypes.create", userId: 7, workspaceCookie: "team:42" },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
  });

  it("blocks mutations when workspace cookie is missing (prevents personal paywall bypass)", async () => {
    const checker = {
      hasAccess: vi.fn().mockResolvedValue(false),
      hasTeamAccess: vi.fn().mockResolvedValue(true),
      findFirstCoveredTeamId: vi.fn().mockResolvedValue(42),
    };
    await expect(
      assertPaidAccessForMutation(
        { type: "mutation", path: "viewer.bookings.confirm", userId: 7 },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
  });

  it("blocks personal resource mutations (availability, eventTypes.update) even with team cookie", async () => {
    const checker = {
      hasAccess: vi.fn().mockResolvedValue(false),
      hasTeamAccess: vi.fn().mockResolvedValue(true),
      findFirstCoveredTeamId: vi.fn().mockResolvedValue(42),
    };
    await expect(
      assertPaidAccessForMutation(
        {
          type: "mutation",
          path: "viewer.availability.schedule.update",
          userId: 7,
          workspaceCookie: "team:42",
        },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
    await expect(
      assertPaidAccessForMutation(
        { type: "mutation", path: "viewer.eventTypes.update", userId: 7, workspaceCookie: "team:42" },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
  });

  it("blocks team-covered mutations when rawInput targets null or a different teamId", async () => {
    const checker = {
      hasAccess: vi.fn().mockResolvedValue(false),
      hasTeamAccess: vi.fn().mockResolvedValue(true),
      isBookingInTeam: vi.fn().mockResolvedValue(false),
    };
    await expect(
      assertPaidAccessForMutation(
        {
          type: "mutation",
          path: "viewer.noShowPolicy.updateSettings",
          userId: 7,
          workspaceCookie: "team:42",
          rawInput: { teamId: null, loyaltyEnabled: true },
        },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });

    await expect(
      assertPaidAccessForMutation(
        {
          type: "mutation",
          path: "viewer.teams.update",
          userId: 7,
          workspaceCookie: "team:42",
          rawInput: { id: 99 },
        },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });

    await expect(
      assertPaidAccessForMutation(
        {
          type: "mutation",
          path: "viewer.bookings.confirm",
          userId: 7,
          workspaceCookie: "team:42",
          rawInput: { bookingId: 123 },
        },
        async () => checker
      )
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      message: "billing_access_required",
    });
    expect(checker.isBookingInTeam).toHaveBeenCalledWith({ id: 123, uid: undefined }, 42);
  });
});
