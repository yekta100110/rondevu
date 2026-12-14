"use client";

import classNames from "@rondevu/ui/classNames";
import { useEffect, useState } from "react";

interface BookingCoverBannerProps {
  bannerUrl?: string | null;
  alt: string;
  className?: string;
}

export function getCoverAvatarClass(hasActiveBanner: boolean): string {
  return hasActiveBanner
    ? "relative z-10 -mt-10 size-[72px] shrink-0 bg-card ring-4 ring-card shadow-[var(--elev-md)] sm:-mt-12 sm:size-24"
    : "relative z-10 -mt-8 size-16 shrink-0 bg-card ring-4 ring-card sm:-mt-10 sm:size-20";
}

export function BookingCoverBanner({ bannerUrl, alt, className }: BookingCoverBannerProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [bannerUrl]);

  const activeUrl = bannerUrl && !failed ? bannerUrl : null;

  if (!activeUrl) {
    return (
      <div
        className={classNames(
          "relative z-0 h-20 border-border border-b bg-[color-mix(in_oklab,var(--brand)_14%,var(--card))] sm:h-24",
          className
        )}
        aria-hidden="true">
        <div className="absolute inset-0 opacity-[0.08] [background-image:radial-gradient(var(--foreground)_1px,transparent_1px)] [background-size:14px_14px]" />
      </div>
    );
  }

  return (
    <div
      className={classNames(
        "relative z-0 aspect-[16/7] min-h-[132px] max-h-[180px] w-full overflow-hidden bg-[var(--brand)] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] sm:aspect-[16/5] sm:min-h-[180px] sm:max-h-[248px]",
        className
      )}>
      <img
        src={activeUrl}
        alt={alt}
        loading="eager"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover object-center"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-card/85 via-card/25 to-transparent"
      />
    </div>
  );
}
