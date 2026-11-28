import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { APP_NAME, WEBSITE_URL } from "@rondevu/lib/constants";
import { getPlanContactConfig } from "@rondevu/lib/planContactConfig";
import { PricingSchema } from "@components/schemas/MarketingSchemas";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { PricingView } from "~/pricing/pricing-view";
import type { Locale } from "~/home/i18n/home-translations";


const SITE_URL = WEBSITE_URL.replace(/\/+$/, "");
const PRICING_LANGUAGES = {
  tr: `${SITE_URL}/pricing`,
  en: `${SITE_URL}/en/pricing`,
  "x-default": `${SITE_URL}/pricing`,
};

const generateMetadata = async (): Promise<Metadata> => {
  const baseMetadata = await _generateMetadata(
    () => `Fiyatlandırma - ${APP_NAME}`,
    () =>
      "rOndevu fiyatları: aylık 990 TL ya da yıllık 9.900 TL, iki planda da aynı özellikler ve 7 gün ücretsiz deneme. SMS ve e-posta hatırlatmaları, SMS ile numara doğrulama, takvim eşitleme.",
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
      title: `Fiyatlandırma - ${APP_NAME}`,
      description:
        "rOndevu fiyatları: aylık 990 TL ya da yıllık 9.900 TL, iki planda da aynı özellikler ve 7 gün ücretsiz deneme. SMS ve e-posta hatırlatmaları, SMS ile numara doğrulama, takvim eşitleme.",
      locale: "tr_TR",
      type: "website",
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
      <PricingView
        isLoggedIn={isLoggedIn}
        initialContact={initialContact}
        initialLocale={initialLocale}
      />
    </>
  );
};

export { generateMetadata };
export default PricingPage;
