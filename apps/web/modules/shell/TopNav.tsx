"use client";

import { CheckIcon, CopyIcon, MenuIcon } from "@coss/ui/icons";
import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { FluidDrawer, ScrollEdgeBar, triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "./components/Wordmark";
import { KBarSearchField, KBarTrigger } from "./Kbar";
import { MobileNavigationMoreItems } from "./navigation/Navigation";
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

export function TopNavContainer() {
  const { status } = useSession();
  const isStandalone = useIsStandalone();
  if (status !== "authenticated" || isStandalone) return null;
  return <TopNav />;
}

function TopNav() {
  const isEmbed = useIsEmbed();
  const pathname = usePathname();
  const { t } = useLocale();
  const { data: user } = useMeQuery();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const mobileBarRef = useRef<HTMLDivElement>(null);
  const scrolled = useScrolledState(mobileBarRef);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const isTeamMode = user?.accountMode === "team" && Boolean(user?.teamSummary);
  const activeTeamName = user?.teamSummary?.name;

  return (
    <>
      <div
        ref={mobileBarRef}
        style={isEmbed ? { display: "none" } : {}}
        className="sticky top-0 z-40 w-full md:hidden">
        <ScrollEdgeBar as="nav" scrolled={scrolled} className="flex h-14 w-full items-center gap-2 px-3">
          <button
            type="button"
            aria-label={t("navigation")}
            onClick={() => {
              triggerHaptic("light");
              setDrawerOpen(true);
            }}
            className="tactile flex size-10 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            <MenuIcon className="size-5 shrink-0" />
          </button>
          <Link
            href="/bugun"
            aria-label="rOndevu"
            className="tactile flex h-10 items-center rounded-xl px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Wordmark className="h-[23px] w-auto" />
          </Link>
          {isTeamMode && activeTeamName && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                setDrawerOpen(true);
              }}
              className="tactile max-w-[104px] truncate rounded-full bg-foreground/[0.06] px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground dark:bg-white/[0.06]">
              {activeTeamName}
            </button>
          )}
          <div className="ml-auto flex items-center gap-1">
            <KBarTrigger />
            <UserDropdown small />
          </div>
        </ScrollEdgeBar>
      </div>

      <FluidDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        side="left"
        title={<Wordmark className="h-[23px] w-auto" />}
        closeLabel={t("close")}>
        <div className="py-1">
          <MobileNavigationMoreItems includePrimary onNavigate={() => setDrawerOpen(false)} />
        </div>
      </FluidDrawer>
    </>
  );
}

function resolveDesktopContextKey(pathname: string | null): string | null {
  if (!pathname) return null;
  if (pathname === "/bugun") return "dash_nav_home";
  if (pathname.startsWith("/bookings")) return "bookings";
  if (pathname === "/musteriler") return "dash_nav_customers";
  if (pathname === "/istatistik") return "dash_nav_stats";
  if (pathname === "/kasa") return "dash_nav_cash";
  if (pathname.startsWith("/event-types")) return "event_types_page_title";
  if (pathname.startsWith("/availability")) return "availability";
  if (pathname.startsWith("/ekip")) return "team";
  if (pathname.startsWith("/settings")) return "settings";
  return null;
}

export function DesktopTopBarContainer() {
  const { status } = useSession();
  const isStandalone = useIsStandalone();
  const isEmbed = useIsEmbed();
  const pathname = usePathname();
  const { t } = useLocale();
  const { data: me } = useMeQuery();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const desktopBarRef = useRef<HTMLDivElement>(null);
  const scrolled = useScrolledState(desktopBarRef);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (status !== "authenticated" || isStandalone || isEmbed) return null;

  const isTeamMode = me?.accountMode === "team" && Boolean(me?.teamSummary?.slug);
  const publicUrl = isTeamMode
    ? `${WEBAPP_URL}/${me?.teamSummary?.slug}`
    : me?.username
      ? `${WEBAPP_URL}/${me.username}`
      : "";
  const contextKey = resolveDesktopContextKey(pathname);

  const handleCopyPublicLink = () => {
    if (!publicUrl) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(publicUrl);
    }
    triggerHaptic("success");
    showToast(t("link_copied"), "success");
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div ref={desktopBarRef} className="sticky top-0 z-30 hidden md:block md:rounded-t-[14px]">
      <ScrollEdgeBar
        as="header"
        scrolled={scrolled}
        className="flex h-14 shrink-0 items-center justify-between gap-3 px-6 md:rounded-t-[14px] lg:px-8">
        <div className="flex min-w-0 items-center gap-2">
          {contextKey && (
            <span className="type-footnote truncate font-medium text-muted-foreground">{t(contextKey)}</span>
          )}
          {isTeamMode && me?.teamSummary?.name && (
            <span className="type-micro max-w-[160px] truncate rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 text-muted-foreground">
              {me.teamSummary.name}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <KBarSearchField />
          {publicUrl && (
            <button
              type="button"
              onClick={handleCopyPublicLink}
              className="tactile type-caption inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border/70 bg-muted/40 px-2.5 font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {copied ? (
                <CheckIcon className="size-3.5 text-[var(--signal-ok)]" aria-hidden="true" />
              ) : (
                <CopyIcon className="size-3.5" aria-hidden="true" />
              )}
              <span className="hidden lg:inline">{t("copy_public_page_link")}</span>
            </button>
          )}
        </div>
      </ScrollEdgeBar>
    </div>
  );
}
