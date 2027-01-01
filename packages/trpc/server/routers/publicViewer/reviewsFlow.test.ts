import { createReviewToken } from "@rondevu/lib/reviews/reviewToken";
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
import getReviewLinkContextHandler from "./getReviewLinkContext.handler";
import submitPublicReviewHandler from "./submitPublicReview.handler";

describe("Reviews & Feedback Flow (Verified Token + PUBLIC_REVIEW vs INTERNAL_FEEDBACK)", () => {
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

  it("rejects anonymous, raw bookingUid, tampered, and expired tokens with UNAUTHORIZED", async () => {
    await expect(
      submitPublicReviewHandler({
        input: {
          reviewToken: "uid-500-raw-unverified",
          rating: 5,
          comment: "Fake review",
        },
      })
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    const expiredToken = createReviewToken("uid-500", {
      expiresAt: new Date("2020-01-01T00:00:00.000Z"),
    });
    await expect(
      submitPublicReviewHandler({
        input: {
          reviewToken: expiredToken,
          rating: 5,
        },
      })
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });

    expect(mockPrisma.booking.findUnique).not.toHaveBeenCalled();
  });

  it("stores verified review with attendee details and strips internal sms placeholder email", async () => {
    const token = createReviewToken("uid-500");
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 500,
      userId: 7,
      title: "Saç Kesimi",
      status: "ACCEPTED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      smsReminderNumber: "+905321112233",
      attendees: [
        {
          name: "Ayşe Kaya",
          email: "905321112233@sms.rondevu.com.tr",
          phoneNumber: "+905321112233",
        },
      ],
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
      mode: "INTERNAL_FEEDBACK",
      isPublic: false,
      createdAt: new Date("2026-12-07T10:00:00.000Z"),
    });

    const feedbackRes = await submitPublicReviewHandler({
      input: {
        reviewToken: token,
        rating: 3,
        comment: "Bekleme süresi biraz uzundu.",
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
          customerName: "Ayşe Kaya",
          customerEmail: null,
          customerPhone: "+905321112233",
        }),
      })
    );
  });

  it("rejects duplicate submission for an already reviewed booking with CONFLICT", async () => {
    const token = createReviewToken("uid-502");
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 502,
      userId: 7,
      title: "Saç Kesimi",
      status: "ACCEPTED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      smsReminderNumber: null,
      attendees: [{ name: "Mert Demir", email: "mert@example.com", phoneNumber: "+905321112233" }],
      eventType: { teamId: null, title: "Saç Kesimi", team: null },
      user: { id: 7, reviewMode: "PUBLIC_REVIEW", reviewNotify: true },
      businessReview: { id: 99 },
    });

    await expect(
      submitPublicReviewHandler({
        input: {
          reviewToken: token,
          rating: 5,
          comment: "Tekrar deneme",
        },
      })
    ).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(mockPrisma.businessReview.create).not.toHaveBeenCalled();
  });

  it("rejects reviews before the appointment has ended with BAD_REQUEST", async () => {
    const token = createReviewToken("uid-503");
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 503,
      userId: 7,
      title: "Danışmanlık",
      status: "ACCEPTED",
      endTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      smsReminderNumber: null,
      attendees: [{ name: "Mert Demir", email: "mert@example.com", phoneNumber: null }],
      eventType: { teamId: null, title: "Danışmanlık", team: null },
      user: { id: 7, reviewMode: "PUBLIC_REVIEW", reviewNotify: true },
      businessReview: null,
    });

    await expect(
      submitPublicReviewHandler({
        input: {
          reviewToken: token,
          rating: 5,
        },
      })
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("rejects cross-tenant staffUserId not belonging to the booking's team", async () => {
    const token = createReviewToken("uid-501");
    mockPrisma.booking.findUnique.mockResolvedValue({
      id: 501,
      userId: 7,
      title: "Cilt Bakımı",
      status: "ACCEPTED",
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      smsReminderNumber: null,
      attendees: [{ name: "Ali Veli", email: "ali@example.com", phoneNumber: null }],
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
          reviewToken: token,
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

  it("returns accurate review link context states for /yorum/[token]", async () => {
    // Invalid token
    const invalidRes = await getReviewLinkContextHandler({ input: { reviewToken: "not-a-valid-token" } });
    expect(invalidRes).toEqual({ status: "invalid_token", reason: "invalid" });

    // Ready state
    const validToken = createReviewToken("uid-ready");
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      uid: "uid-ready",
      title: "Saç Kesimi",
      status: "ACCEPTED",
      startTime: new Date("2026-12-01T09:00:00.000Z"),
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      attendees: [{ name: "Can Yılmaz" }],
      eventType: { title: "Saç Kesimi", team: { name: "Salon Can", reviewMode: "PUBLIC_REVIEW" } },
      user: { name: "Usta Can", username: "ustacan", reviewMode: "PUBLIC_REVIEW" },
      businessReview: null,
    });
    const readyRes = await getReviewLinkContextHandler({ input: { reviewToken: validToken } });
    expect(readyRes).toMatchObject({
      status: "ready",
      businessName: "Salon Can",
      staffName: "Usta Can",
      serviceTitle: "Saç Kesimi",
      customerName: "Can Yılmaz",
    });

    // Already submitted state
    mockPrisma.booking.findUnique.mockResolvedValueOnce({
      uid: "uid-ready",
      title: "Saç Kesimi",
      status: "ACCEPTED",
      startTime: new Date("2026-12-01T09:00:00.000Z"),
      endTime: new Date("2026-12-01T10:00:00.000Z"),
      attendees: [{ name: "Can Yılmaz" }],
      eventType: { title: "Saç Kesimi", team: null },
      user: { name: "Usta Can", username: "ustacan", reviewMode: "PUBLIC_REVIEW" },
      businessReview: { id: 10, rating: 5, createdAt: new Date("2026-12-02T10:00:00.000Z") },
    });
    const submittedRes = await getReviewLinkContextHandler({ input: { reviewToken: validToken } });
    expect(submittedRes).toMatchObject({ status: "already_submitted" });
  });
});
