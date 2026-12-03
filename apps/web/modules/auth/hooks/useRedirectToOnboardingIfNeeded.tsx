"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import dayjs from "@rondevu/dayjs";
import { useFlagMap } from "@rondevu/features/flags/context/provider";
import type { User } from "@rondevu/prisma/client";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";

const shouldShowOnboarding = (
  user: Pick<User, "createdDate" | "completedOnboarding"> & {
    organizationId: number | null;
  }
) => {
  return (
    !user.completedOnboarding &&
    !user.organizationId &&
    dayjs(user.createdDate).isAfter(ONBOARDING_INTRODUCED_AT)
  );
};

export const ONBOARDING_INTRODUCED_AT = dayjs("September 1 2021").toISOString();

export const ONBOARDING_NEXT_REDIRECT = {
  redirect: {
    permanent: false,
    destination: "/getting-started",
  },
} as const;

export function useRedirectToOnboardingIfNeeded() {
  const router = useRouter();
  const pathname = usePathname();
  const { data: user, isLoading } = useMeQuery();
  const flags = useFlagMap();

  const needsEmailVerification =
    !user?.emailVerified && user?.identityProvider === "CAL" && flags["email-verification"];

  const shouldRedirectToOnboarding = user && shouldShowOnboarding(user) && !user.hasTeam;
  // Don't redirect if already on an onboarding or billing/paywall page (prevents paywall <-> onboarding loop).
  const isOnOnboardingPage = pathname?.startsWith("/onboarding/") || pathname?.startsWith("/getting-started");
  const isOnBillingPage =
    pathname?.startsWith("/settings/my-account/billing") ||
    pathname?.startsWith("/billing/") ||
    pathname?.startsWith("/plan-bilgi");
  const canRedirect =
    !isLoading &&
    shouldRedirectToOnboarding &&
    !needsEmailVerification &&
    !isOnOnboardingPage &&
    !isOnBillingPage;

  useEffect(() => {
    if (canRedirect) {
      const gettingStartedPath = flags["onboarding-v3"] ? "/onboarding/getting-started" : "/getting-started";
      router.replace(gettingStartedPath);
    }
  }, [canRedirect, router, flags, pathname]);

  return {
    isLoading,
    shouldRedirectToOnboarding,
  };
}
