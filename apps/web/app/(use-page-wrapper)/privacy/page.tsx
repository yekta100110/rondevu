import { APP_NAME, WEBSITE_URL } from "@rondevu/lib/constants";
import { getPlanContactConfig } from "@rondevu/lib/planContactConfig";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { PrivacyView } from "~/legal/privacy-view";

const SITE_URL = WEBSITE_URL.replace(/\/+$/, "");

export const generateMetadata = async (): Promise<Metadata> => {
  const title = `Gizlilik Politikası ve KVKK Aydınlatma Metni | ${APP_NAME}`;
  const description =
    "rOndevu KVKK aydınlatma metni: hesap, randevu, SMS doğrulama ve takvim verilerinizin nasıl işlendiğini, saklandığını ve haklarınızı inceleyin.";
  const ogImage = {
    url: `${SITE_URL}/og-image.png`,
    width: 1200,
    height: 630,
    alt: `${APP_NAME} — Gizlilik Politikası ve KVKK Aydınlatma Metni`,
  };

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    "/privacy",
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
        "Hesap, randevu ve SMS doğrulama verilerinin KVKK kapsamında işlenmesi, saklanması ve başvuru haklarınız.",
      locale: "tr_TR",
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: `Gizlilik Politikası ve KVKK | ${APP_NAME}`,
      description: "rOndevu Gizlilik Politikası ve KVKK aydınlatma metni.",
      images: [ogImage.url],
    },
  };
};

export default async function PrivacyPage() {
  const initialContact = await getPlanContactConfig();
  return <PrivacyView initialContact={initialContact} />;
}
