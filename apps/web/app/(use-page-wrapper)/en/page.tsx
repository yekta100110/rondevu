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
  const title = `${APP_NAME} | Phone-Verified Online Appointment Scheduling`;
  const description =
    "Let clients pick a time without installing an app and verify their number via SMS. Calendar sync, reminders, and team scheduling in one plan.";
  const ogImage = {
    url: `${SITE_URL}/og-image-en.png`,
    width: 1200,
    height: 630,
    alt: `${APP_NAME} — Phone-Verified Online Appointment Scheduling`,
  };

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    "/en",
    HOME_LANGUAGES,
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
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description:
        "Phone-verified online booking without app downloads. Prevent double-bookings and send automatic SMS reminders.",
      images: [ogImage.url],
    },
  };
};

const EnglishHomePage = async () => {
  const requestHeaders = await headers();
  const [session, contact] = await Promise.all([
    getServerSession({ req: buildLegacyRequest(requestHeaders, await cookies()) }),
    getPlanContactConfig(),
  ]);
  const isLoggedIn = !!session?.user?.id;
  const initialLocale: Locale = "en";

  return (
    <>
      <HomeSchema contact={contact} locale={initialLocale} />
      <HomeView isLoggedIn={isLoggedIn} initialContact={contact} initialLocale={initialLocale} />
    </>
  );
};

export { generateMetadata };
export default EnglishHomePage;
