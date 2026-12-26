import type { Metadata } from "next";
import { PublicAnnouncementView } from "~/waitlist/views/public-announcement-view";

type PageProps = {
  params: Promise<{ token: string }>;
};

export const metadata: Metadata = {
  title: "Boşalan Randevu | rOndevu",
  robots: { index: false, follow: false },
};

export default async function BosRandevuPage({ params }: PageProps) {
  const { token } = await params;
  return <PublicAnnouncementView token={token} />;
}
