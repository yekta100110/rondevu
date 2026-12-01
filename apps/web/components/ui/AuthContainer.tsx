"use client";

import Loader from "@components/Loader";
import { Reveal } from "@rondevu/ui/components/fluid";
import { Logo } from "@rondevu/ui/components/logo";
import classNames from "classnames";
import Link from "next/link";

interface Props {
  footerText?: React.ReactNode | string;
  showLogo?: boolean;
  heading?: string;
  loading?: boolean;
}

export default function AuthContainer(props: React.PropsWithChildren<Props>) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {props.showLogo && (
        <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-4 sm:px-6">
          <Link
            href="/"
            aria-label="rOndevu"
            className="tactile inline-flex items-center rounded-lg py-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <Logo className="h-[26px] w-auto" />
          </Link>
        </header>
      )}
      {props.loading && (
        <div className="material-regular absolute inset-0 z-50 flex items-center justify-center">
          <Loader />
        </div>
      )}
      <main className="flex flex-1 items-start justify-center px-4 pt-10 pb-16 sm:items-center sm:pt-0">
        <Reveal className="grid w-full max-w-sm gap-6">
          {props.heading && (
            <h1 className={classNames("type-title-2 text-balance text-center", !props.showLogo && "mt-8")}>
              {props.heading}
            </h1>
          )}
          <div className="rounded-2xl border border-border bg-card p-6 shadow-[var(--elev-md)] sm:p-8">
            {props.children}
          </div>
          {props.footerText && (
            <div className="type-footnote text-center text-muted-foreground">{props.footerText}</div>
          )}
        </Reveal>
      </main>
    </div>
  );
}
