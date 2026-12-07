import { APP_NAME, WEBSITE_URL } from "@rondevu/lib/constants";
import { getPlanContactConfig } from "@rondevu/lib/planContactConfig";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { TosView } from "~/legal/tos-view";

const SITE_URL = WEBSITE_URL.replace(/\/+$/, "");

export const generateMetadata = async (): Promise<Metadata> => {
  const title = `Kullanım Koşulları | ${APP_NAME}`;
  const description =
    "rOndevu Kullanım Koşulları: abonelik ve 7 günlük deneme süreci, randevu kuralları, SMS/takvim entegrasyonları ve kullanım ilkeleri.";
  const ogImage = {
    url: `${SITE_URL}/og-image.png`,
    width: 1200,
    height: 630,
    alt: `${APP_NAME} — Kullanım Koşulları`,
  };

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    "/tos",
    undefined,
    "tr_TR"
  );

  return {
    ...baseMetadata,
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      ...baseMetadata.openGraph,
      title,
      description:
        "rOndevu abonelik süreci, randevu kuralları, takvim ve SMS entegrasyonları ile kabul edilebilir kullanım ilkeleri.",
      locale: "tr_TR",
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: "rOndevu Kullanım Koşulları ve abonelik ilkeleri.",
      images: [ogImage.url],
    },
  };
};

export default async function TosPage() {
  const initialContact = await getPlanContactConfig();
  return <TosView initialContact={initialContact} />;
}
