import { PlanBilgiSchema } from "@components/schemas/MarketingSchemas";
import { APP_NAME, WEBSITE_URL } from "@rondevu/lib/constants";
import { getPlanContactConfig } from "@rondevu/lib/planContactConfig";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import { PlanBilgiView } from "~/plan-bilgi/plan-bilgi-view";

const SITE_URL = WEBSITE_URL.replace(/\/+$/, "");
const PLAN_BILGI_LANGUAGES = {
  tr: `${SITE_URL}/plan-bilgi`,
  en: `${SITE_URL}/en/plan-bilgi`,
  "x-default": `${SITE_URL}/plan-bilgi`,
};

interface EnglishPlanBilgiPageProps {
  searchParams?: Promise<{ plan?: string }>;
}

function resolvePlan(rawPlan?: string): "monthly" | "yearly" | null {
  if (rawPlan === "monthly" || rawPlan === "yearly") return rawPlan;
  return null;
}

export const generateMetadata = async (): Promise<Metadata> => {
  const title = `Account Activation & Contact | ${APP_NAME}`;
  const description =
    "Reach us directly by phone, WhatsApp, or email for rOndevu monthly and yearly plans, your 7-day free trial, or account activation.";
  const ogDescription =
    "Questions about rOndevu plans or account activation? Reach us directly by phone, WhatsApp, or email.";
  const twitterDescription =
    "Reach us directly by phone, WhatsApp, or email for plans, 7-day trial, and activation.";
  const ogImage = {
    url: `${SITE_URL}/og-image-en.png`,
    width: 1200,
    height: 630,
    alt: `${APP_NAME} — Account Activation & Contact`,
  };
  const canonicalUrl = `${SITE_URL}/en/plan-bilgi`;

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    "/en/plan-bilgi",
    PLAN_BILGI_LANGUAGES,
    "en_US"
  );

  return {
    ...baseMetadata,
    alternates: {
      canonical: canonicalUrl,
      languages: PLAN_BILGI_LANGUAGES,
    },
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      ...baseMetadata.openGraph,
      title,
      description: ogDescription,
      url: canonicalUrl,
      locale: "en_US",
      type: "website",
      images: [ogImage],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: twitterDescription,
      images: [ogImage.url],
    },
  };
};

export default async function EnglishPlanBilgiPage({ searchParams }: EnglishPlanBilgiPageProps = {}) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const plan = resolvePlan(resolvedParams?.plan);
  const initialContact = await getPlanContactConfig();

  return (
    <>
      <PlanBilgiSchema contact={initialContact} locale="en" plan={plan} />
      <PlanBilgiView initialContact={initialContact} initialLocale="en" />
    </>
  );
}
