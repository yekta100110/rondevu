"use client";

import type { PlanContactConfig } from "@rondevu/lib/planContactConfig";
import { FeatureTour } from "./components/FeatureTour";
import { Hero } from "./components/Hero";
import { MarketingFooter } from "./components/MarketingFooter";
import { MarketingHeader } from "./components/MarketingHeader";
import { MotionProvider, Reveal } from "./components/motion";
import { PricingPlans, signupHref } from "./components/Pricing";
import { BookingShowcase, Closing, Faq, Flow } from "./components/Sections";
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
  // Every "Get started" lands on the plan picker first; the plan card then opens signup.
  const planPickerHref = "#fiyat";

  return (
    <MotionProvider>
      <div className="min-h-screen overflow-x-clip bg-background text-foreground">
        <MarketingHeader locale={locale} isLoggedIn={isLoggedIn} ctaHref={planPickerHref} />

        <main>
          <Hero content={c} locale={locale} ctaHref={planPickerHref} />
          <BookingShowcase content={c.booking} locale={locale} />
          <FeatureTour content={c.features} locale={locale} />
          <Flow content={c.how} />

          <section
            id="fiyat"
            className="mx-auto max-w-6xl scroll-mt-24 px-4 py-24 sm:px-6 lg:py-32"
            aria-labelledby="fiyat-title">
            <Reveal onView className="mb-12 grid max-w-2xl gap-4">
              <h2 id="fiyat-title" className="text-balance font-semibold text-4xl tracking-[-0.04em] sm:text-5xl">
                {c.pricing.title}
              </h2>
              <p className="text-lg text-muted-foreground">{c.pricing.subtitle}</p>
            </Reveal>
            <PricingPlans
              content={c.pricing}
              prices={t.pricing}
              features={c.pricing.included}
              chooseHref={signupHref}
              headingId="home-plan"
              detailHref={pricingHref}
            />
          </section>

          <Faq content={c.faq} />
          <Closing content={c.cta} pricingHref={pricingHref} ctaHref={planPickerHref} />
        </main>

        <MarketingFooter locale={locale} initialContact={initialContact} />
      </div>
    </MotionProvider>
  );
}
