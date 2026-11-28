import { getBillingService } from "@rondevu/features/billing-polar/di/BillingService.container";
import { getTranslate } from "app/_utils";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BookingsPausedNotice } from "~/billing/bookings-paused-notice";
import { TeamPublicBookingView } from "~/team/views/team-public-booking-view";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export const generateMetadata = async ({ params }: PageProps): Promise<Metadata> => {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const { getTeamService } = await import("@rondevu/features/teams/di/TeamService.container");
  const team = await getTeamService().getPublicBySlug(decodedSlug);

  if (!team) {
    return { title: "rOndevu" };
  }

  return {
    title: `${team.name} | rOndevu`,
    description: team.bio || "",
  };
};

const Page = async ({ params }: PageProps) => {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const { getTeamService } = await import("@rondevu/features/teams/di/TeamService.container");
  const team = await getTeamService().getPublicBySlug(decodedSlug);

  if (!team) {
    notFound();
  }

  if (typeof team.ownerId === "number" && !(await getBillingService().hasAccess(team.ownerId))) {
    const t = await getTranslate();
    return (
      <BookingsPausedNotice
        title={t("bookings_paused_title")}
        description={t("organizer_not_accepting_bookings")}
      />
    );
  }

  return <TeamPublicBookingView team={team} />;
};

export default Page;
