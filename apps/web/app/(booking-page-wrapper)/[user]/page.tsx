import { getBillingService } from "@rondevu/features/billing-polar/di/BillingService.container";
import type { PublicTeamDto } from "@rondevu/features/teams/services/TeamService";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { prisma } from "@rondevu/prisma";
import { ProfileSchema } from "@components/schemas/ProfileSchema";
import { buildLegacyCtx, decodeParams } from "@lib/buildLegacyCtx";
import { getServerSideProps } from "@server/lib/[user]/getServerSideProps";
import type { PageProps } from "app/_types";
import { generateMeetingMetadata, getTranslate } from "app/_utils";
import { withAppDirSsr } from "app/WithAppDirSsr";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import type React from "react";
import { BookingsPausedNotice } from "~/billing/bookings-paused-notice";
import { TeamPublicBookingView } from "~/team/views/team-public-booking-view";
import type { PageProps as LegacyPageProps } from "~/users/views/users-public-view";
import LegacyPage from "~/users/views/users-public-view";

const getData: (ctx: ReturnType<typeof buildLegacyCtx>) => Promise<LegacyPageProps> =
  withAppDirSsr<LegacyPageProps>(getServerSideProps);

const isOutreachDemoMetadata = (metadata: unknown): boolean =>
  typeof metadata === "object" &&
  metadata !== null &&
  !Array.isArray(metadata) &&
  (metadata as Record<string, unknown>).isOutreachDemo === true;

const resolveUserSeoFlags = async (
  props: LegacyPageProps
): Promise<{ isOutreachDemo: boolean; allowSEOIndexing: boolean }> => {
  const { profile, isOrgSEOIndexable, users } = props;
  const isOrg = !!profile?.organization;

  let isOutreachDemo = false;
  if (!isOrg) {
    const firstUserUpId = users?.[0]?.profile?.upId;
    const parsedUserId =
      typeof firstUserUpId === "string" && /^usr-\d+$/.test(firstUserUpId)
        ? Number(firstUserUpId.slice(4))
        : null;

    const userRecord =
      parsedUserId !== null
        ? await prisma.user.findUnique({
            where: { id: parsedUserId },
            select: { metadata: true },
          })
        : profile.username
          ? await prisma.user.findFirst({
              where: { username: profile.username, profiles: { none: {} } },
              select: { metadata: true },
            })
          : null;

    isOutreachDemo = isOutreachDemoMetadata(userRecord?.metadata);
  }

  const allowSEOIndexing = Boolean(
    !isOutreachDemo &&
      ((!isOrg && profile.allowSEOIndexing) || (isOrg && isOrgSEOIndexable && profile.allowSEOIndexing))
  );

  return { isOutreachDemo, allowSEOIndexing };
};

async function findPublicTeamIfNoUser(rawSlug: string | undefined): Promise<PublicTeamDto | null> {
  if (!rawSlug) return null;
  const decoded = decodeURIComponent(rawSlug).trim();
  if (!decoded || decoded.includes("+")) return null;

  const existingUser = await prisma.user.findFirst({
    where: { username: { equals: decoded, mode: "insensitive" } },
    select: { id: true },
  });
  if (existingUser) return null;

  const { getTeamService } = await import("@rondevu/features/teams/di/TeamService.container");
  return getTeamService().getPublicBySlug(decoded);
}

const ServerPage = async ({ params, searchParams }: PageProps): Promise<JSX.Element> => {
  const resolvedParams = await params;
  const publicTeam = await findPublicTeamIfNoUser(
    typeof resolvedParams?.user === "string" ? resolvedParams.user : undefined
  );

  if (publicTeam) {
    if (
      typeof publicTeam.ownerId === "number" &&
      !(await getBillingService().hasAccess(publicTeam.ownerId))
    ) {
      const t = await getTranslate();
      return (
        <BookingsPausedNotice
          title={t("bookings_paused_title")}
          description={t("organizer_not_accepting_bookings")}
        />
      );
    }
    return <TeamPublicBookingView team={publicTeam} />;
  }

  const props = await getData(
    buildLegacyCtx(await headers(), await cookies(), resolvedParams, await searchParams)
  );
  const { isOutreachDemo, allowSEOIndexing } = await resolveUserSeoFlags(props);
  const { profile, markdownStrippedBio, entity, eventTypes } = props;

  return (
    <>
      {allowSEOIndexing && !isOutreachDemo && (
        <ProfileSchema
          allowSEOIndexing={allowSEOIndexing}
          isOutreachDemo={isOutreachDemo}
          username={profile.username}
          name={profile.name}
          image={profile.image}
          description={markdownStrippedBio}
          businessName={entity?.name}
          eventTypes={eventTypes}
        />
      )}
      <LegacyPage {...props} />
    </>
  );
};

export const generateMetadata = async ({ params, searchParams }: PageProps): Promise<Metadata> => {
  const resolvedParams = await params;
  const publicTeam = await findPublicTeamIfNoUser(
    typeof resolvedParams?.user === "string" ? resolvedParams.user : undefined
  );
  if (publicTeam) {
    return {
      title: `${publicTeam.name} | rOndevu`,
      description: publicTeam.bio || "",
    };
  }

  const props = await getData(
    buildLegacyCtx(await headers(), await cookies(), resolvedParams, await searchParams)
  );

  const { profile, markdownStrippedBio } = props;
  const { allowSEOIndexing } = await resolveUserSeoFlags(props);

  const meeting = {
    title: markdownStrippedBio,
    profile: { name: `${profile.name}`, image: profile.image },
    users: [{ username: `${profile.username}`, name: `${profile.name}` }],
  };
  const metadata = await generateMeetingMetadata(
    meeting,
    () => profile.name,
    () => markdownStrippedBio,
    false,
    WEBAPP_URL,
    `/${decodeParams(await params).user}`
  );

  return {
    ...metadata,
    robots: {
      follow: allowSEOIndexing,
      index: allowSEOIndexing,
    },
  };
};

export default ServerPage;
