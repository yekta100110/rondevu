"use client";

import { MenuIcon } from "@coss/ui/icons";
import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { FluidDrawer, ScrollEdgeBar, triggerHaptic } from "@rondevu/ui/components/fluid";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { ThemeToggle } from "./components/ThemeToggle";
import { Wordmark } from "./components/Wordmark";
import { KBarSearchField, KBarTrigger } from "./Kbar";
import { MobileNavigationMoreItems } from "./navigation/Navigation";
import { UserDropdown } from "./user-dropdown/UserDropdown";

export function TopNavContainer() {
  const { status } = useSession();
  const isStandalone = useIsStandalone();
  if (status !== "authenticated" || isStandalone) return null;
  return <TopNav />;
}

function TopNav() {
  const isEmbed = useIsEmbed();
  const { t } = useLocale();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <div style={isEmbed ? { display: "none" } : {}} className="sticky top-0 z-40 w-full md:hidden">
        <ScrollEdgeBar as="nav" className="flex h-14 w-full items-center gap-2 px-3">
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
          <div className="ml-auto flex items-center gap-1">
            <KBarTrigger />
            <ThemeToggle />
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
        <div className="py-1" onClick={() => setDrawerOpen(false)}>
          <MobileNavigationMoreItems includePrimary />
        </div>
      </FluidDrawer>
    </>
  );
}

export function DesktopTopBarContainer() {
  const { status } = useSession();
  const isStandalone = useIsStandalone();
  const isEmbed = useIsEmbed();
  if (status !== "authenticated" || isStandalone || isEmbed) return null;
  return (
    <div className="sticky top-0 z-30 hidden md:block md:rounded-t-[14px]">
      <ScrollEdgeBar as="header" className="flex h-14 shrink-0 items-center gap-2.5 px-4 md:rounded-t-[14px]">
        <KBarSearchField />
        <div className="ml-auto flex items-center gap-1.5">
          <ThemeToggle />
        </div>
      </ScrollEdgeBar>
    </div>
  );
}
