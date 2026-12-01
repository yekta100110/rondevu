"use client";

import { REDUCED_TRANSITION, SPRINGS, useAccessibilityPrefs } from "@rondevu/ui/components/fluid";
import { Logo } from "@rondevu/ui/components/logo";
import { motion } from "framer-motion";
import Link from "next/link";
import type { ReactNode } from "react";

export function AuthShell({
  title,
  description,
  footer,
  children,
  wide = false,
}: {
  title?: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  const { reducedMotion } = useAccessibilityPrefs();

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
        <Link
          href="/"
          aria-label="rOndevu"
          className="tactile inline-flex items-center rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
          <Logo className="h-[26px] w-auto" />
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pt-10 pb-16 sm:items-center sm:pt-0">
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985, filter: "blur(6px)" }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
          className={`grid w-full gap-6 ${wide ? "max-w-md" : "max-w-sm"}`}>
          {(title || description) && (
            <div className="grid gap-2 text-center">
              {title && <h1 className="type-title-2 text-balance text-foreground">{title}</h1>}
              {description && <p className="type-footnote text-muted-foreground">{description}</p>}
            </div>
          )}
          <div className="rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-[var(--elev-md)] sm:p-8">
            {children}
          </div>
          {footer && <div className="type-footnote text-center text-muted-foreground">{footer}</div>}
        </motion.div>
      </main>
    </div>
  );
}
