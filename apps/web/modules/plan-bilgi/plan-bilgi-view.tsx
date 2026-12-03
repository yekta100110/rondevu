"use client";

import { APP_NAME } from "@rondevu/lib/constants";
import { trpc } from "@rondevu/trpc/react";
import { Button } from "@rondevu/ui/components/button";
import {
  REDUCED_TRANSITION,
  ScrollEdgeBar,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { Logo } from "@rondevu/ui/components/logo";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Globe, Mail, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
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

export function PlanBilgiView({ initialContact, initialLocale = "tr" }: PlanBilgiViewProps = {}) {
  const searchParams = useSearchParams();
  const plan = searchParams?.get("plan");
  const upgradeReason = searchParams?.get("upgrade");
  const limitReason = searchParams?.get("reason");
  const langParam = searchParams?.get("lang");
  const locale: Locale = langParam === "en" ? "en" : langParam === "tr" ? "tr" : initialLocale;
  const isEn = locale === "en";
  const isPro =
    plan === "pro-monthly" ||
    plan === "pro-yearly" ||
    upgradeReason === "team" ||
    limitReason === "team-limit";
  const isYearly = plan === "yearly" || plan === "pro-yearly";
  const isTeamUpgradePaywall = upgradeReason === "team";
  const isTeamLimitPaywall = limitReason === "team-limit";
  const { reducedMotion } = useAccessibilityPrefs();

  const homeHref = isEn ? "/en" : "/";
  const pricingHref = isEn ? "/en/pricing" : "/pricing";
  const switchLocaleHref = (() => {
    const params = new URLSearchParams();
    if (!isEn) params.set("lang", "en");
    if (plan === "monthly" || plan === "yearly" || plan === "pro-monthly" || plan === "pro-yearly") {
      params.set("plan", plan);
    }
    const qs = params.toString();
    return qs ? `/plan-bilgi?${qs}` : "/plan-bilgi";
  })();

  const { data: contactConfig } = trpc.viewer.public.getPlanContact.useQuery(undefined, {
    staleTime: 30000,
  });

  const resolvedContact = contactConfig ?? initialContact;
  const rawPhone = resolvedContact?.phone;
  const phone = rawPhone && rawPhone !== "0850 000 00 00" ? rawPhone : "0552 119 19 87";
  const email = resolvedContact?.email || "destek@rondevu.org";
  const rawWhatsapp = resolvedContact?.whatsapp;
  const whatsapp = rawWhatsapp && rawWhatsapp !== "908500000000" ? rawWhatsapp : "905521191987";

  const cleanPhone = phone.replace(/[^\d+]/g, "");
  const cleanWhatsapp = whatsapp.replace(/[^\d]/g, "");

  const planTitle = isEn
    ? isPro
      ? isYearly
        ? "Pro (Team / Business) Yearly Plan"
        : "Pro (Team / Business) Monthly Plan"
      : isYearly
        ? "Plus (Individual) Yearly Plan"
        : "Plus (Individual) Monthly Plan"
    : isPro
      ? isYearly
        ? "Pro (Ekip / İşletme) Yıllık Plan"
        : "Pro (Ekip / İşletme) Aylık Plan"
      : isYearly
        ? "Plus (Bireysel) Yıllık Plan"
        : "Plus (Bireysel) Aylık Plan";

  const whatsappMessage = isEn
    ? `Hello, I am reaching out to activate my rOndevu ${planTitle} account.`
    : `Merhaba, rOndevu ${planTitle} hesap aktivasyonu için yazıyorum.`;

  const emailSubject = isEn
    ? `rOndevu Account Activation (${planTitle})`
    : `rOndevu Hesap Aktivasyonu (${planTitle})`;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-background text-foreground">
      {/* Header / Navbar */}
      <div className="sticky top-0 z-20">
        <ScrollEdgeBar as="header">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
            <Link
              href={homeHref}
              aria-label={isEn ? "rOndevu Home" : "rOndevu Ana Sayfa"}
              className="tactile flex shrink-0 items-center gap-2 transition-opacity hover:opacity-85">
              <Logo />
            </Link>

            <nav
              aria-label={isEn ? "Page Menu" : "Sayfa Menüsü"}
              className="flex shrink-0 items-center gap-1.5 sm:gap-3">
              <Link
                href={switchLocaleHref}
                hrefLang={isEn ? "tr" : "en"}
                lang={isEn ? "tr" : "en"}
                onClick={() => triggerHaptic("selection")}
                className="tactile type-callout inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-2 py-2 font-medium text-subtle transition-colors hover:bg-foreground/[0.06] hover:text-emphasis sm:px-2.5">
                <Globe className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{isEn ? "Türkçe" : "English"}</span>
              </Link>
              <Button
                href={homeHref}
                color="minimal"
                className="hidden whitespace-nowrap rounded-xl px-2.5 py-2 font-medium text-xs text-subtle hover:text-emphasis sm:inline-flex sm:px-3.5 sm:text-sm">
                <ArrowLeft className="mr-1.5 size-4" aria-hidden="true" />
                {isEn ? "Home" : "Ana Sayfa"}
              </Button>
              <Button
                href="/auth/login"
                color="primary"
                className="whitespace-nowrap rounded-xl px-3 py-2 font-medium text-xs shadow-[var(--elev-sm)] sm:px-4 sm:text-sm">
                {isEn ? "Sign In" : "Giriş Yap"}
              </Button>
            </nav>
          </div>
        </ScrollEdgeBar>
      </div>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-2xl px-4 pt-12 pb-24 sm:px-6 lg:px-8">
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 14, filter: "blur(6px)" }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
          <article className="rounded-2xl border border-border bg-card p-7 shadow-[var(--elev-sm)] sm:p-10">
            {/* Paywall Context Banner */}
            {(isTeamUpgradePaywall || isTeamLimitPaywall) && (
              <div
                data-testid={isTeamLimitPaywall ? "plan-team-limit-banner" : "plan-team-upgrade-banner"}
                className="mb-6 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-4 text-sm">
                <p className="font-semibold text-foreground">
                  {isTeamLimitPaywall
                    ? isEn
                      ? "Pro plan team limit reached (1/1)"
                      : "Pro plan ekip sınırına ulaştınız (1/1)"
                    : isEn
                      ? "Upgrade to Pro to create a team"
                      : "Ekip oluşturmak için Pro plana geçin"}
                </p>
                <p className="mt-1 text-muted-foreground text-xs leading-relaxed">
                  {isTeamLimitPaywall
                    ? isEn
                      ? "The Pro plan includes 1 team workspace. If you run multiple branches or need additional teams, reach out via the channels below so we can set up a multi-team package."
                      : "Pro planda 1 ekip oluşturabilirsiniz. Birden fazla şubeniz varsa veya ek ekip gerekiyorsa aşağıdaki kanallardan bize yazın, çoklu ekip paketi tanımlayalım."
                    : isEn
                      ? "Your Plus plan covers individual scheduling. Switch to Pro to create a team workspace, invite staff with custom roles, and manage shared bookings."
                      : "Plus planı bireysel kullanım içindir. Ekip kurmak, personel davet etmek ve rol bazlı yetkileri yönetmek için Pro plana geçebilirsiniz."}
                </p>
              </div>
            )}

            {/* Header */}
            <div className="mb-6">
              <h1 className="type-title-1 text-foreground">
                {isTeamLimitPaywall
                  ? isEn
                    ? "Additional Team Request"
                    : "Ek Ekip Talebi"
                  : isTeamUpgradePaywall
                    ? isEn
                      ? "Upgrade to Pro Plan"
                      : "Pro Plana Geçiş"
                    : isEn
                      ? "Account Activation"
                      : "Hesap Aktivasyonu"}
              </h1>
              <p className="type-body mt-3 text-muted-foreground">
                {isEn
                  ? "rOndevu is a commission-free online appointment and calendar management platform. Both monthly and yearly plans include every feature without restrictions and start with a 7-day free trial."
                  : "rOndevu, komisyonsuz çalışan çevrimiçi randevu ve takvim yönetim platformudur. Aylık ve yıllık planlarda tüm özellikler kısıtlamasız sunulur ve ilk 7 gün ücretsiz deneme ile başlar."}
              </p>
            </div>

            {/* Plan Summary */}
            <div className="mb-8 rounded-xl border border-border bg-background p-5">
              <div className="mb-3 flex items-baseline justify-between gap-3 border-border border-b pb-3">
                <span className="font-medium text-foreground text-sm">
                  {planTitle}
                  {isYearly ? (isEn ? " (2 Months Free)" : " (2 Ay Ücretsiz)") : ""}
                </span>
                <span className="font-mono font-semibold text-base text-foreground tabular-nums">
                  {isPro
                    ? isEn
                      ? isYearly
                        ? "19.900 ₺ / yr"
                        : "1.990 ₺ / mo"
                      : isYearly
                        ? "19.900 ₺ / yıl"
                        : "1.990 ₺ / ay"
                    : isEn
                      ? isYearly
                        ? "9.900 ₺ / yr"
                        : "990 ₺ / mo"
                      : isYearly
                        ? "9.900 ₺ / yıl"
                        : "990 ₺ / ay"}
                </span>
              </div>
              <ul className="space-y-2 text-muted-foreground text-xs">
                <li className="flex items-center gap-2">
                  <Check className="size-3.5 shrink-0 text-foreground" />
                  <span className="font-medium text-foreground">
                    {isEn
                      ? "Unrestricted access to all scheduling features"
                      : "Tüm özelliklere kısıtlamasız erişim"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>
                    {isEn
                      ? "Google Calendar, Apple Calendar, Outlook & Google Meet, Zoom, Teams, rOndevu Video sync"
                      : "Google Takvim, Apple Calendar, Outlook ve Google Meet, Zoom, Teams, rOndevu Video entegrasyonu"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>
                    {isEn
                      ? "SMS and email notifications with 6-digit SMS OTP verification"
                      : "SMS ve e-posta bildirimleri, SMS koduyla numara doğrulama"}
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>
                    {isEn
                      ? "Personal booking page, staff selection, and website embed"
                      : "Kişisel randevu sayfası, ekip/personel seçimi ve sitenize gömme"}
                  </span>
                </li>
                {isYearly && (
                  <li className="flex items-center gap-2">
                    <Check className="size-3.5 shrink-0 text-muted-foreground" />
                    <span>
                      {isEn
                        ? "2 months free usage and 12-month fixed price guarantee"
                        : "2 ay ücretsiz kullanım ve 12 ay sabit fiyat garantisi"}
                    </span>
                  </li>
                )}
              </ul>
            </div>

            <div className="mb-8 flex flex-col gap-2">
              <Button
                href={`/billing/checkout?plan=${isYearly ? "yearly" : "monthly"}`}
                color="primary"
                className="w-full justify-center rounded-[8px] py-2.5 font-medium text-sm">
                {isEn ? "Start 7-day free trial" : "7 gün ücretsiz dene"}
              </Button>
              <p className="text-center text-muted-foreground text-xs">
                {isEn
                  ? "A card is required; cancel before the 7-day trial ends and you pay nothing. Prefer to talk first? Use the channels below."
                  : "Kart bilgisi gerekir; 7 gün bitmeden iptal ederseniz ücret alınmaz. Önce konuşmak isterseniz aşağıdaki kanallardan ulaşın."}
              </p>
            </div>

            {/* Direct Contact Channels */}
            <section aria-labelledby="contact-heading" className="space-y-4">
              <h2 id="contact-heading" className="font-semibold text-emphasis text-sm">
                {isEn ? "Direct Contact Channels" : "Doğrudan İletişim Kanalları"}
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {/* Phone & WhatsApp */}
                <div className="flex flex-col justify-between rounded-xl border border-subtle bg-default p-5 transition hover:border-subtle/90">
                  <div>
                    <div className="mb-3 flex size-9 items-center justify-center rounded-lg bg-muted/50 text-emphasis">
                      <Phone className="size-4" />
                    </div>
                    <div className="font-semibold text-emphasis text-sm">
                      {isEn ? "Phone & WhatsApp" : "Telefon & WhatsApp"}
                    </div>
                    <p className="mt-0.5 text-xs text-subtle">
                      {isEn ? "Quick call or WhatsApp message" : "Hızlı arama veya WhatsApp mesajı"}
                    </p>
                    <div className="mt-3 font-mono font-medium text-base text-emphasis">{phone}</div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 pt-1">
                    <a
                      href={`tel:${cleanPhone}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[8px] bg-emphasis px-3 py-2 font-medium text-default text-xs transition hover:opacity-90 shadow-sm">
                      <Phone className="size-3.5" />
                      <span>{isEn ? "Call" : "Ara"}</span>
                    </a>
                    <a
                      href={`https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(whatsappMessage)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[8px] border border-subtle bg-default px-3 py-2 font-medium text-emphasis text-xs transition hover:bg-muted/40">
                      <MessageCircle className="size-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>

                {/* Email */}
                <div className="flex flex-col justify-between rounded-xl border border-subtle bg-default p-5 transition hover:border-subtle/90">
                  <div>
                    <div className="mb-3 flex size-9 items-center justify-center rounded-lg bg-muted/50 text-emphasis">
                      <Mail className="size-4" />
                    </div>
                    <div className="font-semibold text-emphasis text-sm">{isEn ? "Email" : "E-posta"}</div>
                    <p className="mt-0.5 text-xs text-subtle">
                      {isEn ? "Send an activation request" : "Aktivasyon talebi iletmek için"}
                    </p>
                    <div className="mt-3 font-mono font-medium text-base text-emphasis break-all">
                      {email}
                    </div>
                  </div>

                  <div className="mt-4 pt-1">
                    <a
                      href={`mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(emailSubject)}`}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-subtle bg-default px-3 py-2 font-medium text-emphasis text-xs transition hover:bg-muted/40">
                      <Mail className="size-3.5" />
                      <span>{isEn ? "Send Email" : "E-posta Gönder"}</span>
                    </a>
                  </div>
                </div>
              </div>
            </section>

            {/* How It Works & Quick FAQ */}
            <section
              aria-labelledby="how-it-works-heading"
              className="mt-8 space-y-5 border-subtle/80 border-t pt-6">
              <div>
                <h2 id="how-it-works-heading" className="font-semibold text-emphasis text-sm">
                  {isEn ? "How It Works" : "Nasıl Çalışır?"}
                </h2>
                <ol className="mt-2.5 space-y-1.5 text-xs text-subtle leading-relaxed">
                  <li>
                    <span className="font-medium text-emphasis">
                      {isEn ? "1. Contact & Plan Selection:" : "1. İletişim ve Plan Seçimi:"}
                    </span>{" "}
                    {isEn
                      ? "Share your preference for the monthly or yearly plan via phone, WhatsApp, or email."
                      : "Telefon, WhatsApp veya e-posta üzerinden aylık ya da yıllık plan tercihinizi iletin."}
                  </li>
                  <li>
                    <span className="font-medium text-foreground">
                      {isEn ? "2. Fast Setup:" : "2. Hızlı Kurulum:"}
                    </span>{" "}
                    {isEn
                      ? "Set your services and working hours; your booking page and calendar sync are ready in minutes."
                      : "Hizmetlerinizi ve çalışma saatlerinizi girersiniz; randevu sayfanız ve takvim bağlantınız birkaç dakikada hazır olur."}
                  </li>
                  <li>
                    <span className="font-medium text-foreground">
                      {isEn ? "3. Commission-Free Scheduling:" : "3. Komisyonsuz Kullanım:"}
                    </span>{" "}
                    {isEn
                      ? "Clients book with SMS verification while SMS and email reminders go out automatically."
                      : "Danışanlarınız SMS doğrulaması ile randevu alır; SMS ve e-posta hatırlatmaları kendiliğinden gider."}
                  </li>
                </ol>
              </div>

              <div>
                <h2 className="font-semibold text-foreground text-sm">
                  {isEn ? "Quick FAQ" : "Kısa Sıkça Sorulan Sorular"}
                </h2>
                <dl className="mt-2.5 space-y-3 text-xs">
                  <div>
                    <dt className="font-medium text-foreground">
                      {isEn
                        ? "Is there any feature difference between monthly and yearly plans?"
                        : "Aylık ve yıllık paket arasında özellik farkı var mı?"}
                    </dt>
                    <dd className="mt-0.5 text-muted-foreground leading-relaxed">
                      {isEn
                        ? "No. Every feature, including SMS OTP verification, SMS and email notifications, calendar sync, and team management, is identical in both plans; the yearly plan gives you 2 months free."
                        : "Hayır. SMS koduyla doğrulama, SMS ve e-posta bildirimleri, takvim eşitleme ve ekip yönetimi dahil tüm özellikler iki planda da aynıdır; yıllık planda 2 ay ücretsiz olur."}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-medium text-emphasis">
                      {isEn
                        ? "Are there any per-booking commissions?"
                        : "Randevu başına komisyon alınıyor mu?"}
                    </dt>
                    <dd className="mt-0.5 text-subtle leading-relaxed">
                      {isEn
                        ? "No. Beyond the flat Plus (990 ₺/mo or 9.900 ₺/yr) or Pro (1.990 ₺/mo or 19.900 ₺/yr) plan, there are zero per-booking fees or commissions."
                        : "Hayır. Sabit Plus (aylık 990 ₺ / yıllık 9.900 ₺) veya Pro (aylık 1.990 ₺ / yıllık 19.900 ₺) planı dışında randevu başına komisyon alınmaz."}
                    </dd>
                  </div>
                </dl>
              </div>
            </section>

            {/* Bottom Note */}
            <div className="mt-8 flex items-center justify-between border-subtle/80 border-t pt-5 text-xs text-subtle">
              <span>{isEn ? "We respond promptly." : "Talebiniz hızla yanıtlanır."}</span>
              <Link href={pricingHref} className="font-medium text-emphasis hover:underline">
                {isEn ? "← Back to pricing" : "← Planlara geri dön"}
              </Link>
            </div>
          </article>
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-subtle/80 border-t bg-default/60 py-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 text-xs text-subtle sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <Logo small />
            <span>
              © {new Date().getFullYear()} {APP_NAME}
            </span>
          </div>
          <Link href={homeHref} className="transition hover:text-emphasis">
            {isEn ? "Home" : "Ana Sayfa"}
          </Link>
        </div>
      </footer>
    </div>
  );
}
