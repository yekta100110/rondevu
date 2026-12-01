"use client";

import { Reveal } from "@rondevu/ui/components/fluid";
import { SkeletonText } from "@rondevu/ui/components/skeleton";
import type { ReactNode } from "react";

type OnboardingCardProps = {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
  isLoading?: boolean;
};

export const OnboardingCard = ({ title, subtitle, children, footer, isLoading }: OnboardingCardProps) => {
  return (
    <Reveal className="relative rounded-2xl border border-border bg-card p-1 shadow-[var(--elev-md)]">
      <div className="rounded-inherit flex w-full flex-col items-start overflow-clip">
        {/* Card Header */}
        <div className="flex w-full gap-1.5 px-5 py-4">
          <div className="flex w-full flex-col gap-1.5">
            <h1 className="type-title-2 text-foreground">{title}</h1>
            <p className="type-footnote text-muted-foreground">{subtitle}</p>
          </div>
        </div>

        {/* Content */}
        <div className="flex w-full flex-col gap-4">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SkeletonText className="h-40 w-full" />
              <SkeletonText className="h-40 w-full" />
            </div>
          ) : (
            children
          )}
        </div>

        {/* Footer */}
        <div className="flex w-full items-center justify-end gap-1.5 px-5 py-4">{footer}</div>
      </div>
    </Reveal>
  );
};
