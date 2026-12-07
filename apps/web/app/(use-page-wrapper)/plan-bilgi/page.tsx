import { PlanBilgiSchema } from "@components/schemas/MarketingSchemas";
import { APP_NAME, WEBSITE_URL } from "@rondevu/lib/constants";
import { getPlanContactConfig } from "@rondevu/lib/planContactConfig";
import { _generateMetadata } from "app/_utils";
import type { Metadata } from "next";
import type { Locale } from "~/home/i18n/home-translations";
import { PlanBilgiView } from "~/plan-bilgi/plan-bilgi-view";

const SITE_URL = WEBSITE_URL.replace(/\/+$/, "");

interface PlanBilgiPageProps {
  searchParams?: Promise<{ lang?: string; plan?: string }>;
}

function resolvePlan(rawPlan?: string): "monthly" | "yearly" | null {
  if (rawPlan === "monthly" || rawPlan === "yearly") return rawPlan;
  return null;
}

export const generateMetadata = async ({ searchParams }: PlanBilgiPageProps = {}): Promise<Metadata> => {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const locale: Locale = resolvedParams?.lang === "en" ? "en" : "tr";
  const isEn = locale === "en";

  const title = isEn
    ? `Account Activation & Contact | ${APP_NAME}`
    : `Hesap Aktivasyonu ve İletişim | ${APP_NAME}`;
  const description = isEn
    ? "Reach us directly by phone, WhatsApp, or email for rOndevu monthly and yearly plans, your 7-day free trial, or account activation."
    : "rOndevu aylık ve yıllık paketler, 7 gün ücretsiz deneme veya kurulum sorularınız için telefon, WhatsApp ve e-posta üzerinden bize doğrudan ulaşın.";
  const ogDescription = isEn
    ? "Questions about rOndevu plans or account activation? Reach us directly by phone, WhatsApp, or email."
    : "rOndevu planları ve hesap aktivasyonu için telefon, WhatsApp veya e-posta üzerinden ekibimize doğrudan ulaşın.";
  const twitterDescription = isEn
    ? "Reach us directly by phone, WhatsApp, or email for plans, 7-day trial, and activation."
    : "Planlar, 7 günlük deneme ve hesap aktivasyonu için telefon, WhatsApp veya e-posta ile bize ulaşın.";
  const ogImage = {
    url: `${SITE_URL}/${isEn ? "og-image-en.png" : "og-image.png"}`,
    width: 1200,
    height: 630,
    alt: isEn ? `${APP_NAME} — Account Activation & Contact` : `${APP_NAME} — Hesap Aktivasyonu ve İletişim`,
  };

  const canonicalPath = isEn ? "/plan-bilgi?lang=en" : "/plan-bilgi";
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;
  const languages = {
    tr: `${SITE_URL}/plan-bilgi`,
    en: `${SITE_URL}/plan-bilgi?lang=en`,
    "x-default": `${SITE_URL}/plan-bilgi`,
  };

  const baseMetadata = await _generateMetadata(
    () => title,
    () => description,
    true,
    SITE_URL,
    canonicalPath,
    languages,
    isEn ? "en_US" : "tr_TR"
  );

  return {
    ...baseMetadata,
    alternates: {
      canonical: canonicalUrl,
      languages,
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
      locale: isEn ? "en_US" : "tr_TR",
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

export default async function PlanBilgiPage({ searchParams }: PlanBilgiPageProps = {}) {
  const resolvedParams = searchParams ? await searchParams : undefined;
  const locale: Locale = resolvedParams?.lang === "en" ? "en" : "tr";
  const plan = resolvePlan(resolvedParams?.plan);
  const initialContact = await getPlanContactConfig();

  return (
    <>
      <PlanBilgiSchema contact={initialContact} locale={locale} plan={plan} />
      <PlanBilgiView initialContact={initialContact} initialLocale={locale} />
    </>
  );
}
