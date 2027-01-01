import type { Metadata } from "next";
import { VerifiedReviewPageView } from "@rondevu/web/modules/reviews/VerifiedReviewPageView";

type PageProps = {
  params: Promise<{ token: string }>;
};

export const metadata: Metadata = {
  title: "Randevu Değerlendirme | rOndevu",
  robots: { index: false, follow: false },
};

export default async function VerifiedReviewTokenPage({ params }: PageProps) {
  const { token } = await params;
  return <VerifiedReviewPageView token={token} />;
}
