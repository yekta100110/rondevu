"use client";

import type { PlanContactConfig } from "@rondevu/lib/planContactConfig";
import { MarketingFooter } from "../home/components/MarketingFooter";
import { MarketingHeader } from "../home/components/MarketingHeader";
import { MotionProvider, Reveal, WordsIn } from "../home/components/motion";
import { PricingPlans, signupHref } from "../home/components/Pricing";
import { ClosingBand, Faq } from "../home/components/Sections";
import { homeContent } from "../home/home-content";
import { homeTranslations, type Locale } from "../home/i18n/home-translations";

interface PricingViewProps {
  isLoggedIn?: boolean;
  initialContact?: PlanContactConfig;
  initialLocale: Locale;
}

const SCOPE_ROWS: Record<Locale, { area: string; monthly: string; yearly: string }[]> = {
  tr: [
    { area: "Randevu, hizmet ve müşteri limiti", monthly: "Sınırsız", yearly: "Sınırsız" },
    { area: "WhatsApp, SMS ve e-posta bildirimleri", monthly: "Dahil", yearly: "Dahil" },
    { area: "6 haneli SMS telefon doğrulaması", monthly: "Dahil", yearly: "Dahil" },
    { area: "Bireysel ve ekip takvimi (uzman sütunları)", monthly: "Dahil", yearly: "Dahil" },
    { area: "Müşteri geçmişi, sadakat, kupon ve kasa", monthly: "Dahil", yearly: "Dahil" },
    { area: "Özel alan adı (CNAME) ve marka rengi", monthly: "Dahil", yearly: "Dahil" },
    { area: "Randevu başı komisyon", monthly: "%0", yearly: "%0" },
    { area: "Fiyatlandırma", monthly: "₺990 / ay", yearly: "₺9.900 / yıl (2 ay ücretsiz)" },
  ],
  en: [
    { area: "Appointments, services, and clients", monthly: "Unlimited", yearly: "Unlimited" },
    { area: "WhatsApp, SMS, and email reminders", monthly: "Included", yearly: "Included" },
    { area: "6-digit SMS phone verification", monthly: "Included", yearly: "Included" },
    { area: "Solo & team schedules (specialist columns)", monthly: "Included", yearly: "Included" },
    { area: "Client history, loyalty, coupons & cash register", monthly: "Included", yearly: "Included" },
    { area: "Custom domain (CNAME) & business accent color", monthly: "Included", yearly: "Included" },
    { area: "Per-booking commission", monthly: "0%", yearly: "0%" },
    { area: "Billing", monthly: "₺990 / mo", yearly: "₺9,900 / yr (2 months free)" },
  ],
};

export function PricingView({ isLoggedIn = false, initialContact, initialLocale }: PricingViewProps) {
  const locale = initialLocale;
  const c = homeContent[locale];
  const t = homeTranslations[locale];
  const isEn = locale === "en";
  const rows = SCOPE_ROWS[locale];

  return (
    <MotionProvider strict>
      <div className="min-h-screen overflow-x-clip bg-background text-foreground">
        <MarketingHeader locale={locale} isLoggedIn={isLoggedIn} withAnchors={false} ctaHref="#planlar" />

        <main>
          <section
            id="planlar"
            className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-28 pb-20 sm:px-6 lg:pt-36 lg:pb-24"
            aria-labelledby="pricing-title">
            <div className="mb-10 grid max-w-3xl gap-4">
              <h1 id="pricing-title" className="type-display text-foreground">
                <WordsIn text={c.pricing.title} delay={0.04} />
              </h1>
              <Reveal delay={0.2}>
                <p className="type-body max-w-[50ch] text-muted-foreground sm:text-lg">
                  {c.pricing.subtitle}
                </p>
              </Reveal>
            </div>

            <Reveal delay={0.28}>
              <PricingPlans
                content={c.pricing}
                prices={t.pricing}
                features={c.pricing.included}
                chooseHref={signupHref}
                headingId="pricing-plan"
              />
            </Reveal>

            {/* Concise Single-Plan Scope Table */}
            <div className="mt-14 overflow-hidden rounded-2xl border border-[var(--hairline)] bg-card">
              <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.9fr)] border-[var(--hairline)] border-b bg-foreground/[0.02] px-5 py-3 font-medium text-muted-foreground text-xs sm:px-6">
                <span>{isEn ? "Included scope" : "Kapsam"}</span>
                <span>{c.pricing.monthlyLabel}</span>
                <span>{c.pricing.yearlyLabel}</span>
              </div>
              <div className="divide-y divide-[var(--hairline)]">
                {rows.map((row) => (
                  <div
                    key={row.area}
                    className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.7fr)_minmax(0,0.9fr)] items-center gap-3 px-5 py-3 text-xs sm:px-6">
                    <span className="text-foreground">{row.area}</span>
                    <span className="font-mono text-muted-foreground tabular-nums">{row.monthly}</span>
                    <span className="font-mono font-medium text-foreground tabular-nums">{row.yearly}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <Faq content={c.faq} />
          <ClosingBand
            content={c.cta}
            ctaHref="#planlar"
            pricingHref={isEn ? "/plan-bilgi?lang=en" : "/plan-bilgi"}
            whatsappNumber={initialContact?.whatsapp}
          />
        </main>

        <MarketingFooter locale={locale} initialContact={initialContact} />
      </div>
    </MotionProvider>
  );
}
