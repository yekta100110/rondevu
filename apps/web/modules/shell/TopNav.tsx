"use client";

import { PlusIcon } from "@coss/ui/icons";
import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { ScrollEdgeBar, triggerHaptic } from "@rondevu/ui/components/fluid";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "./components/Wordmark";
import { KBarTrigger } from "./Kbar";
import { UserDropdown } from "./user-dropdown/UserDropdown";

function useScrolledState(ref: React.RefObject<HTMLElement | null>, threshold = 8) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const findScrollParent = (node: HTMLElement | null): HTMLElement | null => {
      let cur = node?.parentElement ?? null;
      while (cur && cur !== document.body && cur !== document.documentElement) {
        const overflowY = window.getComputedStyle(cur).overflowY;
        if (overflowY === "auto" || overflowY === "scroll") return cur;
        cur = cur.parentElement;
      }
      return null;
    };

    const scrollParent = findScrollParent(ref.current);
    const sync = () => {
      const parentY = scrollParent ? scrollParent.scrollTop : 0;
      setScrolled(window.scrollY > threshold || parentY > threshold);
    };

    sync();
    window.addEventListener("scroll", sync, { passive: true });
    scrollParent?.addEventListener("scroll", sync, { passive: true });
    return () => {
      window.removeEventListener("scroll", sync);
      scrollParent?.removeEventListener("scroll", sync);
    };
  }, [ref, threshold]);

  return scrolled;
}

function resolveMobileContextKey(pathname: string | null): string | null {
  if (!pathname || pathname === "/bugun") return null;
  if (pathname.startsWith("/bookings")) return "bookings";
  if (pathname === "/musteriler") return "dash_nav_customers";
  if (pathname.startsWith("/kasa")) return "dash_nav_cash";
  if (pathname.startsWith("/indirim-yorum")) return "dash_nav_incentives_reviews";
  if (pathname === "/istatistik") return "dash_nav_stats";
  if (pathname.startsWith("/event-types")) return "event_types_page_title";
  if (pathname.startsWith("/availability")) return "availability";
  if (pathname.startsWith("/ekip")) return "team";
  if (pathname.startsWith("/settings")) return "settings";
  return null;
}

export function TopNavContainer() {
  const { status } = useSession();
  const isStandalone = useIsStandalone();
  if (status !== "authenticated" || isStandalone) return null;
  return <TopNav />;
}

function TopNav() {
  const isEmbed = useIsEmbed();
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLocale();
  const { data: user } = useMeQuery();
  const mobileBarRef = useRef<HTMLDivElement>(null);
  const scrolled = useScrolledState(mobileBarRef);

  const isTeamMode = user?.accountMode === "team" && Boolean(user?.teamSummary);
  const activeTeamName = user?.teamSummary?.name;
  const contextKey = resolveMobileContextKey(pathname);

  const handleQuickBooking = () => {
    triggerHaptic("light");
    if (pathname === "/bugun") {
      window.dispatchEvent(new CustomEvent("rondevu:quick-booking"));
    } else {
      router.push("/bugun?new=1");
    }
  };

  return (
    <div
      ref={mobileBarRef}
      style={isEmbed ? { display: "none" } : {}}
      className="sticky top-0 z-40 w-full md:hidden">
      <ScrollEdgeBar as="nav" scrolled={scrolled} className="flex h-12 w-full items-center gap-2 px-3.5">
        {contextKey ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="type-callout truncate font-semibold text-foreground">{t(contextKey)}</span>
            {isTeamMode && activeTeamName && (
              <span className="type-micro max-w-[96px] truncate text-muted-foreground">{activeTeamName}</span>
            )}
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/bugun"
              aria-label="rOndevu"
              className="tactile flex h-9 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Wordmark className="h-[21px] w-auto" />
            </Link>
            {isTeamMode && activeTeamName && (
              <span className="type-micro max-w-[110px] truncate text-muted-foreground">
                {activeTeamName}
              </span>
            )}
          </div>
        )}
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={handleQuickBooking}
            aria-label={t("dash_add_manual_booking")}
            className="tactile flex size-9 items-center justify-center rounded-xl bg-foreground text-background transition-opacity hover:opacity-90 active:scale-95">
            <PlusIcon className="size-4 shrink-0" aria-hidden="true" />
          </button>
          <KBarTrigger />
          <UserDropdown small />
        </div>
      </ScrollEdgeBar>
    </div>
  );
}
