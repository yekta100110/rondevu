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
  const title = `Pricing - ${APP_NAME}`;
  const description =
    "rOndevu pricing: Plus (Individual) 990 ₺/mo or 9,900 ₺/yr, Pro (Team/Business) 1,990 ₺/mo or 19,900 ₺/yr. Both start with a 7-day free trial.";

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    "/en/pricing",
    PRICING_LANGUAGES,
    "en_US"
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
      locale: "en_US",
      type: "website",
    },
  };
};

const EnglishPricingPage = async () => {
  const requestHeaders = await headers();
  const session = await getServerSession({ req: buildLegacyRequest(requestHeaders, await cookies()) });
  const isLoggedIn = !!session?.user?.id;
  const initialContact = await getPlanContactConfig();
  const initialLocale: Locale = "en";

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
export default EnglishPricingPage;
