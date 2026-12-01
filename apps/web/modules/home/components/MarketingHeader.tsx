"use client";

import {
  FluidSheet,
  REDUCED_TRANSITION,
  SPRINGS,
  ScrollEdgeBar,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { motion, useMotionValueEvent, useScroll } from "framer-motion";
import { ArrowRightIcon, MenuIcon, MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useState } from "react";
import { homeContent } from "../home-content";
import { homeTranslations, type Locale } from "../i18n/home-translations";
import { Wordmark } from "./BrandLogo";

export interface MarketingHeaderProps {
  locale: Locale;
  isLoggedIn?: boolean;
  /** Where "Get started" leads; the button is hidden when omitted (legal pages). */
  ctaHref?: string;
  /** Section anchors only make sense on the home page. */
  withAnchors?: boolean;
}

export const primaryButtonClass =
  "tactile group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 type-callout font-medium text-primary-foreground shadow-[var(--elev-sm)] transition-[background-color,box-shadow] duration-150 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
export const outlineButtonClass =
  "tactile inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card/80 px-4 type-callout font-medium text-foreground transition-[background-color,border-color] duration-150 hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function ThemeButton({ label }: { label: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        triggerHaptic("selection");
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
      }}
      className="tactile relative flex size-9 items-center justify-center rounded-xl text-muted-foreground transition-colors duration-150 hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <SunIcon className="size-4 rotate-0 scale-100 transition-transform duration-300 dark:-rotate-90 dark:scale-0" />
      <MoonIcon className="absolute size-4 rotate-90 scale-0 transition-transform duration-300 dark:rotate-0 dark:scale-100" />
    </button>
  );
}

export function MarketingHeader({
  locale,
  isLoggedIn = false,
  ctaHref,
  withAnchors = true,
}: MarketingHeaderProps) {
  const c = homeContent[locale];
  const t = homeTranslations[locale];
  const homeHref = locale === "en" ? "/en" : "/";
  const base = withAnchors ? "" : homeHref;
  const pricingHref = locale === "en" ? "/en/pricing" : "/pricing";
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { reducedMotion } = useAccessibilityPrefs();

  useMotionValueEvent(scrollY, "change", (v) => setScrolled(v > 14));

  const links = [
    { href: `${base}#urun`, label: c.nav.product },
    { href: `${base}#nasil`, label: c.nav.how },
    { href: pricingHref, label: c.nav.pricing },
    { href: `${base}#sss`, label: c.nav.faq },
  ];

  const tr = locale === "tr";

  return (
    <>
      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { y: -12, opacity: 0 }}
        animate={reducedMotion ? { opacity: 1 } : { y: 0, opacity: 1 }}
        transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
        className="fixed inset-x-0 top-0 z-40">
        <ScrollEdgeBar as="header" scrolled={scrolled}>
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-7 px-4 sm:px-6">
            <Link
              href={homeHref}
              aria-label="rOndevu"
              className="tactile rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
              <Wordmark />
            </Link>

            <nav
              aria-label={tr ? "Ana menü" : "Main menu"}
              className="hidden items-center gap-1 md:flex">
              {links.map((link) => (
                <Link
                  key={link.label}
                  href={link.href}
                  onClick={() => triggerHaptic("selection")}
                  className="tactile type-callout rounded-lg px-3 py-1.5 text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground">
                  {link.label}
                </Link>
              ))}
            </nav>

            <div className="ml-auto flex items-center gap-1.5">
              <ThemeButton label={c.nav.theme} />
              <Link
                href={isLoggedIn ? "/bugun" : "/auth/login"}
                className="tactile type-callout hidden h-9 items-center rounded-xl px-3 font-medium text-foreground transition-colors hover:bg-foreground/[0.06] sm:inline-flex">
                {isLoggedIn ? t.nav.dashboard : t.nav.login}
              </Link>
              {ctaHref ? (
                <a
                  href={ctaHref}
                  onClick={() => triggerHaptic("selection")}
                  className={`${primaryButtonClass} hidden h-9 sm:inline-flex`}>
                  {c.hero.primary}
                </a>
              ) : null}
              <button
                type="button"
                aria-label={tr ? "Menüyü aç" : "Open menu"}
                onClick={() => {
                  triggerHaptic("light");
                  setMenuOpen(true);
                }}
                className="tactile flex size-9 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-foreground/[0.06] md:hidden">
                <MenuIcon className="size-5" />
              </button>
            </div>
          </div>
        </ScrollEdgeBar>
      </motion.div>

      <FluidSheet
        open={menuOpen}
        onOpenChange={setMenuOpen}
        side="bottom"
        title={tr ? "Gezinme" : "Navigation"}
        description={
          tr
            ? "Aşağı sürükleyerek veya dışarı dokunarak kapatabilirsiniz."
            : "Drag down or tap outside to dismiss."
        }>
        <nav className="grid gap-1" aria-label={tr ? "Mobil gezinme" : "Mobile navigation"}>
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              onClick={() => {
                triggerHaptic("selection");
                setMenuOpen(false);
              }}
              className="tactile type-callout flex items-center justify-between rounded-xl px-3.5 py-3 font-medium text-foreground transition-colors hover:bg-foreground/[0.06]">
              <span>{link.label}</span>
              <ArrowRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </nav>
        <div className="mt-5 grid grid-cols-2 gap-2.5 border-border border-t pt-4">
          <Link
            href={isLoggedIn ? "/bugun" : "/auth/login"}
            onClick={() => setMenuOpen(false)}
            className={`${outlineButtonClass} w-full`}>
            {isLoggedIn ? t.nav.dashboard : t.nav.login}
          </Link>
          {ctaHref ? (
            <a
              href={ctaHref}
              onClick={() => {
                triggerHaptic("selection");
                setMenuOpen(false);
              }}
              className={`${primaryButtonClass} w-full`}>
              {c.hero.primary}
            </a>
          ) : null}
        </div>
      </FluidSheet>
    </>
  );
}
