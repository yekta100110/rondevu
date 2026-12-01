"use client";

import React, { Suspense } from "react";

import classNames from "@rondevu/ui/classNames";
import { Button } from "@rondevu/ui/components/button";
import { LoaderIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";

type HeaderPropsBase = {
  children: React.ReactNode;
  title?: string;
  description?: string;
  CTA?: React.ReactNode;
  ctaClassName?: string;
  borderInShellHeader?: boolean;
};

type HeaderPropsWithBackButton = HeaderPropsBase & {
  backButton: true;
  onBackButtonClick: () => void;
};

type HeaderPropsWithoutBackButton = HeaderPropsBase & {
  backButton?: false;
  onBackButtonClick?: never;
};

type HeaderProps = HeaderPropsWithBackButton | HeaderPropsWithoutBackButton;

export default function Header({
  children,
  title,
  description,
  CTA,
  ctaClassName,
  borderInShellHeader,
  backButton,
  onBackButtonClick,
}: HeaderProps) {
  const { t } = useLocale();

  return (
    <div>
      <header
        className={classNames(
          "mx-auto flex justify-between",
          borderInShellHeader && "rounded-t-2xl border border-[var(--hairline)] border-b-0 bg-card px-4 pt-6 pb-2 sm:px-6",
          borderInShellHeader === undefined && "mb-6"
        )}>
        <div className="flex w-full items-start justify-between gap-3">
          <div className="flex min-w-0 items-start">
            {backButton && onBackButtonClick && (
              <Button
                variant="icon"
                size="sm"
                color="minimal"
                onClick={onBackButtonClick}
                className="tactile rounded-xl ltr:mr-2 rtl:ml-2"
                StartIcon="arrow-left"
                aria-label={t("go_back")}
              />
            )}
            <div className="min-w-0">
              {title ? (
                <h2
                  className={classNames(
                    "text-balance text-foreground",
                    borderInShellHeader ? "type-title-3" : "type-title-2"
                  )}>
                  {title}
                </h2>
              ) : (
                <div className="mb-1 h-5 w-24 animate-pulse rounded-md bg-muted" />
              )}
              {description ? (
                <p className="type-footnote mt-0.5 text-muted-foreground">{description}</p>
              ) : (
                <div className="h-5 w-32 animate-pulse rounded-md bg-muted" />
              )}
            </div>
          </div>
          <div className={classNames("shrink-0", ctaClassName)}>{CTA}</div>
        </div>
      </header>
      <Suspense fallback={<LoaderIcon className="mx-auto my-5 animate-spin" />}>{children}</Suspense>
    </div>
  );
}
