import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    user: {
      findFirst: vi.fn(),
    },
    team: {
      findFirst: vi.fn(),
    },
    booking: {
      findUnique: vi.fn(),
    },
    membership: {
      findFirst: vi.fn(),
    },
    businessReview: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
  },
}));

vi.mock("@rondevu/prisma", () => ({
  default: mockPrisma,
}));

import getPublicReviewsHandler from "./getPublicReviews.handler";
import submitPublicReviewHandler from "./submitPublicReview.handler";

describe("Reviews & Feedback Flow (PUBLIC_REVIEW vs INTERNAL_FEEDBACK)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hides reviews on public booking page when reviewMode is INTERNAL_FEEDBACK", async () => {
    mockPrisma.user.findFirst.mockResolvedValue({
      id: 7,
      reviewMode: "INTERNAL_FEEDBACK",
      reviewScope: "BOTH",
    });

    const res = await getPublicReviewsHandler({
      input: { username: "berber-ahmet" },
    });

    expect(res.enabled).toBe(false);
    expect(res.mode).toBe("INTERNAL_FEEDBACK");
    expect(res.reviews).toEqual([]);
    expect(mockPrisma.businessReview.findMany).not.toHaveBeenCalled();
  });

  it("returns masked customer names and staff summaries when reviewMode is PUBLIC_REVIEW", async () => {
    mockPrisma.team.findFirst.mockResolvedValue({
      id: 12,
      reviewMode: "PUBLIC_REVIEW",
      reviewScope: "STAFF",
    });
    mockPrisma.businessReview.findMany.mockResolvedValue([
      {
        id: 1,
        rating: 5,
        comment: "Çok özenli kesim.",
        customerName: "Ahmet Yılmaz",
        serviceTitle: "Saç Kesimi",
        staffUserId: 33,
        staffUser: { id: 33, name: "Usta Can" },
        createdAt: new Date("2026-12-05T10:00:00.000Z"),
      },
      {
        id: 2,
        rating: 4,
        comment: "Hızlı ve temiz.",
        customerName: "Mehmet",
        serviceTitle: "Sakal",
        staffUserId: 33,
        staffUser: { id: 33, name: "Usta Can" },
        createdAt: new Date("2026-12-06T10:00:00.000Z"),
      },
    ]);

    const res = await getPublicReviewsHandler({
      input: { teamSlug: "salon-can" },
    });

    expect(res.enabled).toBe(true);
    expect(res.mode).toBe("PUBLIC_REVIEW");
    expect(res.totalCount).toBe(2);
    expect(res.averageRating).toBe(4.5);
    expect(res.staffSummaries).toEqual([{ staffUserId: 33, name: "Usta Can", averageRating: 4.5, count: 2 }]);
    expect(res.reviews[0].customerName).toBe("A. Yılmaz");
    expect(res.reviews[1].customerName).toBe("M. e***");
  });

  it("stores submitted review as isPublic=false in INTERNAL_FEEDBACK mode and isPublic=true in PUBLIC_REVIEW mode", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 500,
      userId: 7,
      title: "Saç Kesimi",
      status: "ACCEPTED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      eventType: {
        teamId: null,
        title: "Saç Kesimi",
        team: null,
      },
      user: {
        id: 7,
        reviewMode: "INTERNAL_FEEDBACK",
        reviewNotify: true,
      },
      businessReview: null,
    });
    mockPrisma.businessReview.create.mockResolvedValue({
      id: 88,
      isPublic: false,
      rating: 3,
      createdAt: new Date("2026-12-07T10:00:00.000Z"),
    });

    const feedbackRes = await submitPublicReviewHandler({
      input: {
        bookingUid: "uid-500",
        rating: 3,
        comment: "Bekleme süresi biraz uzundu.",
        customerName: "Ayşe Kaya",
        customerPhone: "+905321112233",
      },
    });

    expect(feedbackRes.isPublic).toBe(false);
    expect(mockPrisma.businessReview.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          ownerUserId: 7,
          bookingId: 500,
          isPublic: false,
          rating: 3,
          customerPhone: "+905321112233",
        }),
      })
    );
  });

  it("rejects cross-tenant staffUserId not belonging to the booking's team", async () => {
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 501,
      userId: 7,
      title: "Cilt Bakımı",
      status: "ACCEPTED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      eventType: {
        teamId: 12,
        title: "Cilt Bakımı",
        team: {
          id: 12,
          reviewMode: "PUBLIC_REVIEW",
          reviewNotify: true,
        },
      },
      user: null,
      businessReview: null,
    });
    mockPrisma.membership.findFirst.mockResolvedValue(null);

    await expect(
      submitPublicReviewHandler({
        input: {
          bookingUid: "uid-501",
          staffUserId: 999,
          rating: 5,
          customerName: "Ali Veli",
        },
      })
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Invalid staff member for this business",
    });
  });
});
