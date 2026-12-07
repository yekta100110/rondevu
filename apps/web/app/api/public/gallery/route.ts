import { prisma } from "@rondevu/prisma";
import { MembershipRole } from "@rondevu/prisma/enums";
import {
  businessGalleryPhotosSchema,
  type GalleryPhoto,
  serviceGalleryPhotosSchema,
} from "@rondevu/prisma/zod-utils";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const teamIdRaw = request.nextUrl.searchParams.get("teamId");
  const teamId = teamIdRaw ? Number.parseInt(teamIdRaw, 10) : Number.NaN;
  if (!Number.isInteger(teamId) || teamId <= 0) {
    return NextResponse.json({ galleryPhotos: [], servicePhotosById: {} }, { status: 400 });
  }

  const team = await prisma.team.findFirst({
    where: { id: teamId, parentId: null, isOrganization: false },
    select: {
      members: {
        where: { accepted: true, role: MembershipRole.OWNER },
        take: 1,
        select: {
          user: {
            select: { metadata: true },
          },
        },
      },
      eventTypes: {
        where: { hidden: false },
        select: {
          id: true,
          metadata: true,
        },
      },
    },
  });

  if (!team) {
    return NextResponse.json({ galleryPhotos: [], servicePhotosById: {} }, { status: 404 });
  }

  const ownerMeta = team.members[0]?.user?.metadata as { galleryPhotos?: unknown } | null | undefined;
  const parsedBusiness = businessGalleryPhotosSchema.safeParse(ownerMeta?.galleryPhotos);
  const galleryPhotos: GalleryPhoto[] = parsedBusiness.success ? parsedBusiness.data : [];

  const servicePhotosById: Record<number, GalleryPhoto[]> = {};
  for (const evt of team.eventTypes) {
    const raw = (evt.metadata as { galleryPhotos?: unknown } | null)?.galleryPhotos;
    const parsed = serviceGalleryPhotosSchema.safeParse(raw);
    if (parsed.success && parsed.data.length > 0) {
      servicePhotosById[evt.id] = parsed.data;
    }
  }

  return NextResponse.json(
    { galleryPhotos, servicePhotosById },
    {
      headers: {
        "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
      },
    }
  );
}
