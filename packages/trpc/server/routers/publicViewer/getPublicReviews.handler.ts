import prisma from "@rondevu/prisma";
import type { TGetPublicReviewsInputSchema } from "./getPublicReviews.schema";

function maskCustomerName(rawName: string): string {
  const parts = rawName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Müşteri";
  if (parts.length === 1) {
    const first = parts[0];
    return first.length <= 2 ? `${first[0]}.` : `${first[0]}. ${first.slice(1, 2)}***`;
  }
  const firstInitial = parts[0][0]?.toLocaleUpperCase("tr-TR") ?? "M";
  const last = parts[parts.length - 1];
  return `${firstInitial}. ${last}`;
}

export default async function getPublicReviewsHandler({ input }: { input: TGetPublicReviewsInputSchema }) {
  let ownerUserId: number | null = null;
  let teamId: number | null = null;
  let reviewMode: "PUBLIC_REVIEW" | "INTERNAL_FEEDBACK" = "PUBLIC_REVIEW";
  let reviewScope: "BUSINESS" | "STAFF" | "BOTH" = "BOTH";

  if (input.teamSlug) {
    const team = await prisma.team.findFirst({
      where: { slug: input.teamSlug, isOrganization: false },
      select: {
        id: true,
        reviewMode: true,
        reviewScope: true,
      },
    });
    if (!team) {
      return {
        enabled: false,
        mode: "INTERNAL_FEEDBACK" as const,
        scope: "BOTH" as const,
        averageRating: 0,
        totalCount: 0,
        distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        staffSummaries: [] as { staffUserId: number; name: string; averageRating: number; count: number }[],
        reviews: [] as {
          id: number;
          rating: number;
          comment: string | null;
          customerName: string;
          serviceTitle: string | null;
          staffUserId: number | null;
          staffName: string | null;
          createdAt: string;
        }[],
      };
    }
    teamId = team.id;
    reviewMode = team.reviewMode;
    reviewScope = team.reviewScope;
  } else if (input.username) {
    const user = await prisma.user.findFirst({
      where: { username: input.username },
      select: {
        id: true,
        reviewMode: true,
        reviewScope: true,
      },
    });
    if (!user) {
      return {
        enabled: false,
        mode: "INTERNAL_FEEDBACK" as const,
        scope: "BOTH" as const,
        averageRating: 0,
        totalCount: 0,
        distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        staffSummaries: [] as { staffUserId: number; name: string; averageRating: number; count: number }[],
        reviews: [] as {
          id: number;
          rating: number;
          comment: string | null;
          customerName: string;
          serviceTitle: string | null;
          staffUserId: number | null;
          staffName: string | null;
          createdAt: string;
        }[],
      };
    }
    ownerUserId = user.id;
    reviewMode = user.reviewMode;
    reviewScope = user.reviewScope;
  }

  if (reviewMode !== "PUBLIC_REVIEW") {
    return {
      enabled: false,
      mode: reviewMode,
      scope: reviewScope,
      averageRating: 0,
      totalCount: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      staffSummaries: [] as { staffUserId: number; name: string; averageRating: number; count: number }[],
      reviews: [] as {
        id: number;
        rating: number;
        comment: string | null;
        customerName: string;
        serviceTitle: string | null;
        staffUserId: number | null;
        staffName: string | null;
        createdAt: string;
      }[],
    };
  }

  const allPublic = await prisma.businessReview.findMany({
    where: {
      ...(teamId ? { teamId } : { ownerUserId: ownerUserId ?? -1 }),
      isPublic: true,
      mode: "PUBLIC_REVIEW",
    },
    select: {
      id: true,
      rating: true,
      comment: true,
      customerName: true,
      serviceTitle: true,
      staffUserId: true,
      createdAt: true,
      staffUser: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const staffMap = new Map<number, { name: string; sum: number; count: number }>();
  for (const row of allPublic) {
    if (row.staffUserId && row.staffUser) {
      const existing = staffMap.get(row.staffUserId);
      if (existing) {
        existing.sum += row.rating;
        existing.count += 1;
      } else {
        staffMap.set(row.staffUserId, {
          name: row.staffUser.name ?? "Uzman",
          sum: row.rating,
          count: 1,
        });
      }
    }
  }

  const staffSummaries = Array.from(staffMap.entries()).map(([staffUserId, info]) => ({
    staffUserId,
    name: info.name,
    averageRating: Math.round((info.sum / info.count) * 10) / 10,
    count: info.count,
  }));

  const filtered = input.staffUserId
    ? allPublic.filter((r) => r.staffUserId === input.staffUserId)
    : allPublic;

  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let ratingSum = 0;
  for (const row of filtered) {
    const clamped = Math.min(5, Math.max(1, row.rating)) as 1 | 2 | 3 | 4 | 5;
    distribution[clamped] += 1;
    ratingSum += clamped;
  }

  const totalCount = filtered.length;
  const averageRating = totalCount > 0 ? Math.round((ratingSum / totalCount) * 10) / 10 : 0;

  return {
    enabled: true,
    mode: reviewMode,
    scope: reviewScope,
    averageRating,
    totalCount,
    distribution,
    staffSummaries,
    reviews: filtered.slice(0, 60).map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      customerName: maskCustomerName(r.customerName),
      serviceTitle: r.serviceTitle,
      staffUserId: r.staffUserId,
      staffName: r.staffUser?.name ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}
