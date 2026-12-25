"use client";

import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  MotionProvider,
  REDUCED_TRANSITION,
  ScrollEdgeBar,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  GlobeIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Wordmark } from "../home/components/BrandLogo";
import { MarketingFooter } from "../home/components/MarketingFooter";
import { outlineButtonClass, primaryButtonClass } from "../home/components/MarketingHeader";
import type { Locale } from "../home/i18n/home-translations";

interface PlanBilgiViewProps {
  initialContact?: PlanContactInfo;
  initialLocale?: Locale;
}

export interface PlanContactInfo {
  phone: string;
  email: string;
  whatsapp: string;
}

type PlanPeriod = "monthly" | "yearly";

export function PlanBilgiView({ initialContact, initialLocale = "tr" }: PlanBilgiViewProps = {}) {
  const searchParams = useSearchParams();
  const planParam = searchParams?.get("plan");
  const upgradeReason = searchParams?.get("upgrade");
  const limitReason = searchParams?.get("reason");
  const langParam = searchParams?.get("lang");
  const locale: Locale = langParam === "en" ? "en" : langParam === "tr" ? "tr" : initialLocale;
  const isEn = locale === "en";

  const initialPeriod: PlanPeriod =
    planParam === "monthly" || planParam === "pro-monthly" ? "monthly" : "yearly";
  const [period, setPeriod] = useState<PlanPeriod>(initialPeriod);

  const isYearly = period === "yearly";
  const isTeamUpgradePaywall = upgradeReason === "team";
  const isTeamLimitPaywall = limitReason === "team-limit";
  const { reducedMotion } = useAccessibilityPrefs();

  const homeHref = isEn ? "/en" : "/";
  const pricingHref = isEn ? "/en/pricing" : "/pricing";
  const switchLocaleHref = (() => {
    const params = new URLSearchParams();
    if (planParam) params.set("plan", planParam);
    const basePath = isEn ? "/plan-bilgi" : "/en/plan-bilgi";
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  })();

  const { data: contactConfig } = trpc.viewer.public.getPlanContact.useQuery(undefined, {
    staleTime: 30000,
  });

  const resolvedContact = contactConfig ?? initialContact;
  const rawPhone = resolvedContact?.phone;
  const phone = rawPhone && rawPhone !== "0850 000 00 00" ? rawPhone : "0552 119 19 87";
  const rawEmail = resolvedContact?.email?.trim();
  const email = rawEmail && rawEmail.toLowerCase() !== "info@rondevu.org" ? rawEmail : "destek@rondevu.org";
  const rawWhatsapp = resolvedContact?.whatsapp;
  const whatsapp = rawWhatsapp && rawWhatsapp !== "908500000000" ? rawWhatsapp : "905521191987";

  const cleanPhone = phone.replace(/[^\d+]/g, "");
  const cleanWhatsapp = whatsapp.replace(/[^\d]/g, "");

  const planTitle = isEn
    ? isYearly
      ? "rOndevu Full Plan (Yearly)"
      : "rOndevu Full Plan (Monthly)"
    : isYearly
      ? "rOndevu Tam Paket (Yıllık)"
      : "rOndevu Tam Paket (Aylık)";

  const priceDisplay = isEn
    ? isYearly
      ? "₺9,900 / yr"
      : "₺990 / mo"
    : isYearly
      ? "₺9.900 / yıl"
      : "₺990 / ay";

  const whatsappMessage = isEn
    ? `Hello, I am reaching out regarding ${planTitle}.`
    : `Merhaba, ${planTitle} hakkında yazıyorum.`;

  const emailSubject = isEn
    ? `rOndevu Account Activation (${planTitle})`
    : `rOndevu Hesap Aktivasyonu (${planTitle})`;

  return (
    <MotionProvider strict>
      <div className="flex min-h-screen flex-col overflow-x-clip bg-background text-foreground">
        <div className="sticky top-0 z-20">
          <ScrollEdgeBar as="header">
            <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
              <Link
                href={homeHref}
                aria-label={isEn ? "rOndevu Home" : "rOndevu Ana Sayfa"}
                className="tactile rounded-lg py-1">
                <Wordmark />
              </Link>

              <nav
                aria-label={isEn ? "Page Menu" : "Sayfa Menüsü"}
                className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <Link
                  href={switchLocaleHref}
                  hrefLang={isEn ? "tr" : "en"}
                  lang={isEn ? "tr" : "en"}
                  onClick={() => triggerHaptic("selection")}
                  className="tactile type-callout inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                  <GlobeIcon className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>{isEn ? "Türkçe" : "English"}</span>
                </Link>
                <Link
                  href={pricingHref}
                  className="tactile type-callout hidden h-9 items-center gap-1.5 rounded-xl px-2.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground sm:inline-flex">
                  <ArrowLeftIcon className="size-3.5" aria-hidden="true" />
                  <span>{isEn ? "Pricing" : "Fiyatlandırma"}</span>
                </Link>
                <Link href="/auth/login" className={`${primaryButtonClass} h-9 px-3.5 text-xs`}>
                  {isEn ? "Sign In" : "Giriş Yap"}
                </Link>
              </nav>
            </div>
          </ScrollEdgeBar>
        </div>

        <main className="mx-auto w-full max-w-xl flex-1 px-4 pt-12 pb-20 sm:px-6 sm:pt-16">
          <m.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
            <article className="overflow-hidden rounded-2xl border border-[var(--hairline)] bg-card shadow-[var(--elev-sm)]">
              {/* Paywall / Team Limit Context Notice (Monochrome surface + semantic dot) */}
              {(isTeamUpgradePaywall || isTeamLimitPaywall) && (
                <div
                  data-testid={isTeamLimitPaywall ? "plan-team-limit-banner" : "plan-team-upgrade-banner"}
                  className="border-[var(--hairline)] border-b bg-foreground/[0.03] px-6 py-4 sm:px-8">
                  <div className="flex items-center gap-2">
                    <span className="size-1.5 shrink-0 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                    <p className="font-semibold text-foreground text-sm">
                      {isTeamLimitPaywall
                        ? isEn
                          ? "Team limit reached (1/1)"
                          : "Ekip sınırına ulaştınız (1/1)"
                        : isEn
                          ? "Active plan required to create a team"
                          : "Ekip oluşturmak için aktif plan gerekir"}
                    </p>
                  </div>
                  <p className="mt-1 text-muted-foreground text-xs leading-relaxed">
                    {isTeamLimitPaywall
                      ? isEn
                        ? "Your plan includes 1 team workspace. If you run multiple branches, reach out directly below."
                        : "Planınızda 1 ekip çalışma alanı yer alır. Birden fazla şubeniz varsa aşağıdan doğrudan bize ulaşın."
                      : isEn
                        ? "Continue below to start your 7-day free trial and invite staff to your shared calendar."
                        : "Ortak ekip takvimi açmak ve personel davet etmek için aşağıdan 7 günlük ücretsiz denemenizi başlatın."}
                  </p>
                </div>
              )}

              {/* Focused Plan Summary & Checkout CTA */}
              <div className="p-6 sm:p-8">
                <h1 className="type-title-1 text-foreground">
                  {isTeamLimitPaywall
                    ? isEn
                      ? "Additional Team Request"
                      : "Ek Ekip Talebi"
                    : isEn
                      ? "Account Activation"
                      : "Hesap Aktivasyonu"}
                </h1>
                <p className="type-footnote mt-2 text-muted-foreground">
                  {isEn
                    ? "Every feature is unlocked in one plan. Start online or reach us directly."
                    : "Tek planda tüm özellikler açık. Hemen çevrimiçi başlayabilir ya da doğrudan bize ulaşabilirsiniz."}
                </p>

                {!isTeamLimitPaywall && (
                  <div className="mt-6 grid gap-5 rounded-xl border border-[var(--hairline)] bg-background p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <FluidSegmentedControl<PlanPeriod>
                        id="plan-bilgi-period"
                        ariaLabel={isEn ? "Billing period" : "Ödeme dönemi"}
                        value={period}
                        onChange={setPeriod}
                        options={[
                          { value: "monthly", label: isEn ? "Monthly" : "Aylık" },
                          { value: "yearly", label: isEn ? "Yearly" : "Yıllık" },
                        ]}
                      />
                      <span className="font-mono font-semibold text-foreground text-lg tabular-nums">
                        {priceDisplay}
                      </span>
                    </div>

                    {isYearly && (
                      <p className="text-muted-foreground text-xs">
                        {isEn
                          ? "2 months free on yearly billing · Unlimited bookings, WhatsApp/SMS & team calendar included."
                          : "Yıllık ödemede 2 ay ücretsiz · Sınırsız randevu, WhatsApp/SMS bildirimleri ve ekip takvimi dahil."}
                      </p>
                    )}

                    <div className="grid gap-2">
                      <Link
                        href={`/billing/checkout?plan=${period}`}
                        onClick={() => triggerHaptic("selection")}
                        className={`${primaryButtonClass} h-11 w-full`}>
                        <span>{isEn ? "Continue" : "Devam Et"}</span>
                        <ArrowRightIcon className="size-4" aria-hidden="true" />
                      </Link>
                      <p className="text-center text-muted-foreground text-[11px]">
                        {isEn
                          ? "First 7 days free. Card required; cancel before trial ends and pay nothing."
                          : "İlk 7 gün ücretsiz. Kart bilgisi gerekir; deneme bitmeden iptal ederseniz ücret alınmaz."}
                      </p>
                    </div>
                  </div>
                )}

                {/* Direct Contact Channels */}
                <section aria-labelledby="contact-heading" className="mt-6">
                  <h2 id="contact-heading" className="font-semibold text-foreground text-xs">
                    {isEn ? "Direct contact" : "Doğrudan iletişim"}
                  </h2>
                  <div className="mt-3 divide-y divide-[var(--hairline)] overflow-hidden rounded-xl border border-[var(--hairline)] bg-background">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div>
                        <p className="text-muted-foreground text-[11px]">
                          {isEn ? "Phone & WhatsApp" : "Telefon & WhatsApp"}
                        </p>
                        <p className="font-mono font-medium text-foreground text-sm tabular-nums">{phone}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <a href={`tel:${cleanPhone}`} className={`${outlineButtonClass} h-9 px-3 text-xs`}>
                          <PhoneIcon className="size-3.5" aria-hidden="true" />
                          <span>{isEn ? "Call" : "Ara"}</span>
                        </a>
                        <a
                          href={`https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(whatsappMessage)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={`${outlineButtonClass} h-9 px-3 text-xs`}>
                          <MessageCircleIcon className="size-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-muted-foreground text-[11px]">{isEn ? "Email" : "E-posta"}</p>
                        <p className="truncate font-mono font-medium text-foreground text-sm">{email}</p>
                      </div>
                      <a
                        href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(emailSubject)}`}
                        className={`${outlineButtonClass} h-9 px-3 text-xs`}>
                        <MailIcon className="size-3.5" aria-hidden="true" />
                        <span>{isEn ? "Send Email" : "E-posta"}</span>
                      </a>
                    </div>
                  </div>
                </section>
              </div>
            </article>
          </m.div>
        </main>

        <MarketingFooter locale={locale} initialContact={resolvedContact} />
      </div>
    </MotionProvider>
  );
}
