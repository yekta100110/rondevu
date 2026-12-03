"use client";

import { MenuIcon } from "@coss/ui/icons";
import { useIsEmbed } from "@rondevu/embed-core/embed-iframe";
import { useIsStandalone } from "@rondevu/lib/hooks/useIsStandalone";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import { FluidDrawer, ScrollEdgeBar, triggerHaptic } from "@rondevu/ui/components/fluid";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { ThemeToggle } from "./components/ThemeToggle";
import { Wordmark } from "./components/Wordmark";
import { WorkspaceSwitcher } from "./components/WorkspaceSwitcher";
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
  const { data: user } = useMeQuery();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const isTeamMode = user?.accountMode === "team" && Boolean(user?.teamSummary);
  const activeTeamName = user?.teamSummary?.name;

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
        <div className="py-1">
          <WorkspaceSwitcher
            collapsed={false}
            variant="inline"
            onNavigate={() => setDrawerOpen(false)}
          />
          <MobileNavigationMoreItems includePrimary onNavigate={() => setDrawerOpen(false)} />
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
