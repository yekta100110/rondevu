"use client";

import { cn } from "@coss/ui/lib/utils";
import {
  FluidSheet,
  REDUCED_TRANSITION,
  ScrollEdgeBar,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { m, useMotionValueEvent, useScroll } from "framer-motion";
import { ArrowRightIcon, MenuIcon } from "lucide-react";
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
  "tactile group inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 type-callout font-medium text-primary-foreground shadow-[inset_0_0.5px_0_oklch(1_0_0/22%),var(--elev-sm)] transition-[transform,background-color,box-shadow] duration-150 hover:bg-primary/92 hover:shadow-[inset_0_0.5px_0_oklch(1_0_0/26%),var(--elev-md)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
export const outlineButtonClass =
  "tactile surface-interactive inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-card/85 px-4 type-callout font-medium text-foreground backdrop-blur-md transition-[transform,background-color,border-color,box-shadow] duration-150 hover:bg-accent active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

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
    { href: `${base}#ozellikler`, label: c.nav.product },
    { href: `${base}#nasil`, label: c.nav.how },
    { href: pricingHref, label: c.nav.pricing },
    { href: `${base}#sss`, label: c.nav.faq },
  ];

  const tr = locale === "tr";

  return (
    <>
      <m.div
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

            <nav aria-label={tr ? "Ana menü" : "Main menu"} className="hidden items-center gap-1 md:flex">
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
              <Link
                href={isLoggedIn ? "/bugun" : "/auth/login"}
                className="tactile type-callout hidden h-9 items-center rounded-xl px-3 font-medium text-foreground transition-colors hover:bg-foreground/[0.06] sm:inline-flex">
                {isLoggedIn ? t.nav.dashboard : t.nav.login}
              </Link>
              {ctaHref ? (
                <a
                  href={ctaHref}
                  onClick={() => triggerHaptic("selection")}
                  className={cn(primaryButtonClass, "hidden h-9 sm:inline-flex")}>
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
                className="tactile flex size-11 items-center justify-center rounded-xl text-foreground transition-colors hover:bg-foreground/[0.06] md:hidden">
                <MenuIcon className="size-5" />
              </button>
            </div>
          </div>
        </ScrollEdgeBar>
      </m.div>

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
        <div
          className={cn(
            "mt-5 grid gap-2.5 border-border border-t pt-4",
            ctaHref ? "grid-cols-2" : "grid-cols-1"
          )}>
          <Link
            href={isLoggedIn ? "/bugun" : "/auth/login"}
            onClick={() => setMenuOpen(false)}
            className={cn(outlineButtonClass, "h-11 w-full")}>
            {isLoggedIn ? t.nav.dashboard : t.nav.login}
          </Link>
          {ctaHref ? (
            <a
              href={ctaHref}
              onClick={() => {
                triggerHaptic("selection");
                setMenuOpen(false);
              }}
              className={cn(primaryButtonClass, "h-11 w-full")}>
              {c.hero.primary}
            </a>
          ) : null}
        </div>
      </FluidSheet>
    </>
  );
}
