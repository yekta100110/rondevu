import { PricingSchema } from "@components/schemas/MarketingSchemas";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { APP_NAME, WEBSITE_URL } from "@rondevu/lib/constants";
import { getPlanContactConfig } from "@rondevu/lib/planContactConfig";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import type { Locale } from "~/home/i18n/home-translations";
import { PricingView } from "~/pricing/pricing-view";

const SITE_URL = WEBSITE_URL.replace(/\/+$/, "");
const PRICING_LANGUAGES = {
  tr: `${SITE_URL}/pricing`,
  en: `${SITE_URL}/en/pricing`,
  "x-default": `${SITE_URL}/pricing`,
};

const generateMetadata = async (): Promise<Metadata> => {
  const title = `Fiyatlandırma | ${APP_NAME} — Tek Paket, Komisyonsuz`;
  const description =
    "rOndevu Tam Paket: Aylık 990 TL veya yıllık 9.900 TL (2 ay ücretsiz). Randevu başı komisyon yok, bireysel ve ekip kullanımında tüm özellikler dahil.";
  const ogImage = {
    url: `${SITE_URL}/og-image.png`,
    width: 1200,
    height: 630,
    alt: `${APP_NAME} — Herkes için randevu sistemi`,
  };

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    "/pricing",
    PRICING_LANGUAGES,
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
        "Aylık 990 TL veya yıllık 9.900 TL. 7 gün ücretsiz deneyin; sınırsız randevu, SMS doğrulama ve takvim eşitleme tek pakette.",
      locale: "tr_TR",
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: `Fiyatlandırma | ${APP_NAME}`,
      description: "Tek paket, sürpriz kısıt yok: Aylık 990 TL, yıllık 9.900 TL. İlk 7 gün ücretsiz deneyin.",
      images: [ogImage.url],
    },
  };
};

const PricingPage = async () => {
  const requestHeaders = await headers();
  const session = await getServerSession({ req: buildLegacyRequest(requestHeaders, await cookies()) });
  const isLoggedIn = !!session?.user?.id;
  const initialContact = await getPlanContactConfig();
  const initialLocale: Locale = "tr";

  return (
    <>
      <PricingSchema contact={initialContact} locale={initialLocale} />
      <PricingView isLoggedIn={isLoggedIn} initialContact={initialContact} initialLocale={initialLocale} />
    </>
  );
};

export { generateMetadata };
export default PricingPage;
