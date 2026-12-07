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
  const title = `Pricing | ${APP_NAME} — One Plan, Zero Commissions`;
  const description =
    "rOndevu Full Plan: ₺990/mo or ₺9,900/yr (2 months free). Zero booking fees, 7-day free trial, and every feature included for solo pros and teams.";
  const ogImage = {
    url: `${SITE_URL}/og-image-en.png`,
    width: 1200,
    height: 630,
    alt: `${APP_NAME} — Appointment scheduling for everyone`,
  };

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
      description:
        "₺990/mo or ₺9,900/yr with a 7-day free trial. Unlimited bookings, SMS verification, and calendar sync in one plan.",
      locale: "en_US",
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title: `Pricing | ${APP_NAME}`,
      description:
        "One complete plan: ₺990/mo or ₺9,900/yr with 2 months free. Start with a 7-day free trial.",
      images: [ogImage.url],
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
      <PricingView isLoggedIn={isLoggedIn} initialContact={initialContact} initialLocale={initialLocale} />
    </>
  );
};

export { generateMetadata };
export default EnglishPricingPage;
