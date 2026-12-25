"use client";

import type { PlanContactConfig } from "@rondevu/lib/planContactConfig";
import { Hero } from "./components/Hero";
import { MarketingFooter } from "./components/MarketingFooter";
import { MarketingHeader } from "./components/MarketingHeader";
import { MotionProvider, Reveal } from "./components/motion";
import { PricingPlans, signupHref } from "./components/Pricing";
import { ProductChapters } from "./components/ProductChapters";
import { ClosingBand, Faq } from "./components/Sections";
import { homeContent } from "./home-content";
import { homeTranslations, type Locale } from "./i18n/home-translations";

interface HomeViewProps {
  isLoggedIn?: boolean;
  initialContact?: PlanContactConfig;
  initialLocale: Locale;
}

export function HomeView({ isLoggedIn = false, initialContact, initialLocale }: HomeViewProps) {
  const locale = initialLocale;
  const c = homeContent[locale];
  const t = homeTranslations[locale];
  const pricingHref = locale === "en" ? "/en/pricing" : "/pricing";
  const planPickerHref = "#fiyat";

  return (
    <MotionProvider strict>
      <div className="min-h-screen overflow-x-clip bg-background text-foreground">
        <MarketingHeader locale={locale} isLoggedIn={isLoggedIn} ctaHref={planPickerHref} />

        <main>
          <Hero content={c} locale={locale} ctaHref={planPickerHref} />
          <ProductChapters content={c.chapters} />

          <section
            id="fiyat"
            className="scroll-mt-20 border-[var(--hairline)] border-t"
            aria-labelledby="fiyat-title">
            <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
              <Reveal onView className="mb-10 grid max-w-2xl gap-3">
                <h2 id="fiyat-title" className="type-title-1 text-foreground">
                  {c.pricing.title}
                </h2>
                <p className="type-body text-muted-foreground sm:text-lg">{c.pricing.subtitle}</p>
              </Reveal>
              <PricingPlans
                content={c.pricing}
                prices={t.pricing}
                features={c.pricing.included}
                chooseHref={signupHref}
                headingId="home-plan"
                detailHref={pricingHref}
              />
            </div>
          </section>

          <Faq content={c.faq} />
          <ClosingBand
            content={c.closing}
            ctaHref={planPickerHref}
            whatsappNumber={initialContact?.whatsapp}
          />
        </main>

        <MarketingFooter locale={locale} initialContact={initialContact} />
      </div>
    </MotionProvider>
  );
}
