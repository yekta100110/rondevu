import { HomeSchema } from "@components/schemas/MarketingSchemas";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { APP_NAME, WEBSITE_URL } from "@rondevu/lib/constants";
import { getPlanContactConfig } from "@rondevu/lib/planContactConfig";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { HomeView } from "~/home/home-view";
import type { Locale } from "~/home/i18n/home-translations";

const SITE_URL = WEBSITE_URL.replace(/\/+$/, "");
const HOME_LANGUAGES = {
  tr: SITE_URL,
  en: `${SITE_URL}/en`,
  "x-default": SITE_URL,
};

const generateMetadata = async (): Promise<Metadata> => {
  const title = `${APP_NAME} | İşletmeler İçin Online Randevu, Müşteri ve Kasa Yönetimi`;
  const description =
    "Telefon ve DM trafiğini bırakın. Müşteriniz bağlantınızdan randevu alsın; hatırlatmalar, sadakat programı, müşteri geçmişi ve gelir-gider takibi tek yerde çalışsın.";
  const ogImage = {
    url: `${SITE_URL}/og-image.png`,
    width: 1200,
    height: 630,
    alt: `${APP_NAME} — Online Randevu, Müşteri Takibi ve Kasa Yönetimi`,
  };

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    "/",
    HOME_LANGUAGES,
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
      description,
      locale: "tr_TR",
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description:
        "Kağıt defteri ve DM karmaşasını bırakın. Online randevu, otomatik hatırlatma, müşteri geçmişi ve gelir-gider takibi tek pakette.",
      images: [ogImage.url],
    },
  };
};

const HomePage = async () => {
  const requestHeaders = await headers();
  const [session, contact] = await Promise.all([
    getServerSession({ req: buildLegacyRequest(requestHeaders, await cookies()) }),
    getPlanContactConfig(),
  ]);
  const isLoggedIn = !!session?.user?.id;
  const initialLocale: Locale = "tr";

  return (
    <>
      <HomeSchema contact={contact} locale={initialLocale} />
      <HomeView isLoggedIn={isLoggedIn} initialContact={contact} initialLocale={initialLocale} />
    </>
  );
};

export { generateMetadata };
export default HomePage;
