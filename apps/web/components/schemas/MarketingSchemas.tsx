import { APP_NAME, RONDEVU_URL } from "@rondevu/lib/constants";
import type {
  BreadcrumbList,
  FAQPage,
  Graph,
  Offer,
  Organization,
  SoftwareApplication,
  Thing,
  WebPage,
  WebSite,
  WithContext,
} from "schema-dts";
import { homeContent } from "~/home/home-content";

interface MarketingContactInfo {
  phone?: string;
  email?: string;
  whatsapp?: string;
}

interface MarketingSchemaProps {
  locale?: "tr" | "en";
  contact?: MarketingContactInfo;
}

interface PlanBilgiSchemaProps extends MarketingSchemaProps {
  plan?: "monthly" | "yearly" | null;
}

const DEFAULT_SUPPORT_PHONE = "0552 119 19 87";
const DEFAULT_SUPPORT_EMAIL = "destek@rondevu.org";
const PLACEHOLDER_PHONE_DIGITS = new Set(["08500000000", "908500000000"]);

function getBaseUrl(): string {
  return (RONDEVU_URL || "https://rondevu.org").replace(/\/+$/, "");
}

function normalizeTelephone(rawPhone?: string): string {
  const candidate = rawPhone?.trim();
  const digitsOnly = candidate ? candidate.replace(/\D/g, "") : "";
  const effectivePhone =
    candidate && digitsOnly && !PLACEHOLDER_PHONE_DIGITS.has(digitsOnly) ? candidate : DEFAULT_SUPPORT_PHONE;

  const cleaned = effectivePhone.replace(/[^\d+]/g, "");
  if (cleaned.startsWith("+")) {
    return cleaned;
  }
  if (cleaned.startsWith("90") && cleaned.length === 12) {
    return `+${cleaned}`;
  }
  if (cleaned.startsWith("0") && cleaned.length === 11) {
    return `+90${cleaned.slice(1)}`;
  }
  if (cleaned.length === 10) {
    return `+90${cleaned}`;
  }
  return cleaned;
}

function resolveContact(contact?: MarketingContactInfo): { email: string; telephone: string } {
  const email = contact?.email?.trim() || DEFAULT_SUPPORT_EMAIL;
  const telephone = normalizeTelephone(contact?.phone);
  return { email, telephone };
}

function buildOrganizationNode(baseUrl: string, contact?: MarketingContactInfo): Organization {
  const { email, telephone } = resolveContact(contact);
  return {
    "@type": "Organization",
    "@id": `${baseUrl}/#org`,
    name: APP_NAME || "rOndevu",
    alternateName: "Rondevu",
    url: baseUrl,
    logo: {
      "@type": "ImageObject",
      url: `${baseUrl}/android-chrome-512x512.png`,
    },
    email,
    telephone,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      telephone,
      email,
      availableLanguage: ["Turkish", "English"],
      areaServed: "TR",
    },
  };
}

function buildPlanOffers(baseUrl: string, isEn: boolean, plan?: "monthly" | "yearly" | null): Offer[] {
  const pricingUrl = isEn ? `${baseUrl}/en/pricing` : `${baseUrl}/pricing`;

  const monthlyOffer: Offer = {
    "@type": "Offer",
    name: isEn ? "Monthly Plan" : "Aylık Plan",
    description: isEn
      ? "Monthly plan with a 7-day free trial (card required), unlimited appointments, and all features included."
      : "7 gün ücretsiz deneme (kart gerekir), sınırsız randevu ve tüm özelliklere tam erişim içeren aylık plan.",
    price: 990,
    priceCurrency: "TRY",
    availability: "https://schema.org/InStock",
    url: pricingUrl,
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: 990,
      priceCurrency: "TRY",
      billingIncrement: 1,
      unitCode: "MON",
    },
  };

  const yearlyOffer: Offer = {
    "@type": "Offer",
    name: isEn ? "Yearly Plan" : "Yıllık Plan",
    description: isEn
      ? "Yearly plan with a 7-day free trial (card required), 2 months free, and all features included."
      : "7 gün ücretsiz deneme (kart gerekir), 2 ay ücretsiz avantajı ve tüm özelliklere tam erişim içeren yıllık plan.",
    price: 9900,
    priceCurrency: "TRY",
    availability: "https://schema.org/InStock",
    url: pricingUrl,
    priceSpecification: {
      "@type": "UnitPriceSpecification",
      price: 9900,
      priceCurrency: "TRY",
      billingIncrement: 1,
      unitCode: "ANN",
    },
  };

  if (plan === "monthly") return [monthlyOffer];
  if (plan === "yearly") return [yearlyOffer];
  return [monthlyOffer, yearlyOffer];
}

function buildSoftwareNode(
  baseUrl: string,
  isEn: boolean,
  plan?: "monthly" | "yearly" | null
): SoftwareApplication {
  return {
    "@type": "SoftwareApplication",
    "@id": `${baseUrl}/#software`,
    name: APP_NAME || "rOndevu",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: isEn ? `${baseUrl}/en` : baseUrl,
    inLanguage: isEn ? "en-US" : "tr-TR",
    description: isEn
      ? "rOndevu is a commission-free online booking, client CRM, loyalty, and income-expense management platform built for clinics, beauty centers, salons, and consultants."
      : "rOndevu; klinikler, güzellik merkezleri, salonlar ve danışmanlar için geliştirilmiş komisyonsuz online randevu, müşteri takibi, sadakat ve gelir-gider yönetim platformudur.",
    featureList: isEn
      ? [
          "Unlimited appointment types and bookings",
          "Client CRM history, private notes, and no-show tracking",
          "Service-based loyalty program and discount coupons",
          "Daily cash register, fixed expenses, and net profit tracking",
          "Google Calendar, Apple Calendar, and Outlook Calendar sync",
          "Automated SMS and email reminders with phone OTP protection",
        ]
      : [
          "Sınırsız randevu ve hizmet türü",
          "Müşteri geçmişi, özel notlar ve gelmeme takibi (CRM)",
          "Hizmete özel sadakat programı ve indirim kuponları",
          "Günlük kasa, sabit giderler ve net kâr takibi",
          "Google Takvim, Apple Calendar ve Outlook Calendar eşitleme",
          "Otomatik hatırlatmalar ve sahte randevuya karşı tek adımlı telefon onayı",
        ],
    publisher: { "@id": `${baseUrl}/#org` },
    offers: buildPlanOffers(baseUrl, isEn, plan),
  };
}

function JsonLdScript({ data }: { data: Graph | WithContext<Thing> }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return (
    <script
      type="application/ld+json"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD serialized with < escaped to \u003c
      dangerouslySetInnerHTML={{ __html: json }}
    />
  );
}

function HomeSchema({ locale = "tr", contact }: MarketingSchemaProps) {
  const baseUrl = getBaseUrl();
  const isEn = locale === "en";
  const inLanguage = isEn ? "en-US" : "tr-TR";
  const faqItems = homeContent[locale].faq.items;

  const organization = buildOrganizationNode(baseUrl, contact);
  const homeUrl = isEn ? `${baseUrl}/en` : baseUrl;
  const website: WebSite = {
    "@type": "WebSite",
    "@id": `${baseUrl}/#website`,
    name: APP_NAME || "rOndevu",
    alternateName: "Rondevu",
    url: homeUrl,
    inLanguage,
    publisher: { "@id": `${baseUrl}/#org` },
  };
  const softwareApplication = buildSoftwareNode(baseUrl, isEn);
  const faqPage: FAQPage = {
    "@type": "FAQPage",
    "@id": `${baseUrl}/#faq`,
    inLanguage,
    mainEntity: faqItems.map((item) => ({
      "@type": "Question" as const,
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer" as const,
        text: item.a,
      },
    })),
  };

  const graph: Graph = {
    "@context": "https://schema.org",
    "@graph": [organization, website, softwareApplication, faqPage],
  };

  return <JsonLdScript data={graph} />;
}

function PricingSchema({ locale = "tr", contact }: MarketingSchemaProps) {
  const baseUrl = getBaseUrl();
  const isEn = locale === "en";
  const inLanguage = isEn ? "en-US" : "tr-TR";
  const homeUrl = isEn ? `${baseUrl}/en` : baseUrl;
  const pricingUrl = isEn ? `${baseUrl}/en/pricing` : `${baseUrl}/pricing`;
  const breadcrumbId = `${pricingUrl}#breadcrumb`;

  const organization = buildOrganizationNode(baseUrl, contact);
  const softwareApplication = buildSoftwareNode(baseUrl, isEn);
  const breadcrumb: BreadcrumbList = {
    "@type": "BreadcrumbList",
    "@id": breadcrumbId,
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: isEn ? "Home" : "Ana Sayfa",
        item: homeUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: isEn ? "Pricing" : "Fiyatlandırma",
        item: pricingUrl,
      },
    ],
  };
  const webPage: WebPage = {
    "@type": "WebPage",
    "@id": `${pricingUrl}#webpage`,
    name: isEn ? `Pricing | ${APP_NAME || "rOndevu"}` : `Fiyatlandırma | ${APP_NAME || "rOndevu"}`,
    description: isEn
      ? "Transparent and simple pricing for rOndevu: flexible monthly and yearly plans with unlimited appointments, SMS verification, SMS and email notifications, and calendar sync."
      : "rOndevu şeffaf ve net fiyatlandırma: Aylık ve yıllık esnek paketler, sınırsız randevu, SMS doğrulaması, SMS ve e-posta bildirimleri ve takvim senkronizasyonu.",
    url: pricingUrl,
    inLanguage,
    about: { "@id": `${baseUrl}/#software` },
    publisher: { "@id": `${baseUrl}/#org` },
    breadcrumb: { "@id": breadcrumbId },
  };

  const faqItems = homeContent[locale].faq.items;
  const faqPage: FAQPage = {
    "@type": "FAQPage",
    "@id": `${pricingUrl}#faq`,
    inLanguage,
    mainEntity: faqItems.map((item) => ({
      "@type": "Question" as const,
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer" as const,
        text: item.a,
      },
    })),
  };

  const graph: Graph = {
    "@context": "https://schema.org",
    "@graph": [organization, webPage, softwareApplication, breadcrumb, faqPage],
  };

  return <JsonLdScript data={graph} />;
}

function PlanBilgiSchema({ locale = "tr", contact, plan }: PlanBilgiSchemaProps) {
  const baseUrl = getBaseUrl();
  const isEn = locale === "en";
  const inLanguage = isEn ? "en-US" : "tr-TR";
  const homeUrl = isEn ? `${baseUrl}/en` : baseUrl;
  const pageUrl = isEn ? `${baseUrl}/en/plan-bilgi` : `${baseUrl}/plan-bilgi`;
  const breadcrumbId = `${pageUrl}#breadcrumb`;

  const organization = buildOrganizationNode(baseUrl, contact);
  const softwareApplication = buildSoftwareNode(baseUrl, isEn, plan);
  const breadcrumb: BreadcrumbList = {
    "@type": "BreadcrumbList",
    "@id": breadcrumbId,
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: isEn ? "Home" : "Ana Sayfa",
        item: homeUrl,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: isEn ? "Account Activation" : "Hesap Aktivasyonu",
        item: pageUrl,
      },
    ],
  };
  const webPage: WebPage = {
    "@type": "WebPage",
    "@id": `${pageUrl}#webpage`,
    name: isEn
      ? `Account Activation | ${APP_NAME || "rOndevu"}`
      : `Hesap Aktivasyonu | ${APP_NAME || "rOndevu"}`,
    description: isEn
      ? "Reach us by phone, WhatsApp, or email for rOndevu plans, account activation, and any questions."
      : "rOndevu planları, hesap aktivasyonu ve sorularınız için telefon, WhatsApp veya e-posta üzerinden bize ulaşabilirsiniz.",
    url: pageUrl,
    inLanguage,
    about: { "@id": `${baseUrl}/#software` },
    publisher: { "@id": `${baseUrl}/#org` },
    breadcrumb: { "@id": breadcrumbId },
  };

  const graph: Graph = {
    "@context": "https://schema.org",
    "@graph": [organization, webPage, softwareApplication, breadcrumb],
  };

  return <JsonLdScript data={graph} />;
}

export { HomeSchema, PricingSchema, PlanBilgiSchema };
export type { MarketingContactInfo, MarketingSchemaProps, PlanBilgiSchemaProps };
