import type { Metadata } from "next";
import { WaitlistOfferView } from "~/waitlist/views/waitlist-offer-view";

type PageProps = {
  params: Promise<{ token: string }>;
};

export const metadata: Metadata = {
  title: "Randevu Onayı | rOndevu",
  robots: { index: false, follow: false },
};

export default async function WaitlistOfferTokenPage({ params }: PageProps) {
  const { token } = await params;
  return <WaitlistOfferView token={token} />;
}
