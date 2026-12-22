"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import {
  FluidSegmentedControl,
  REDUCED_TRANSITION,
  SPRINGS,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { FeedbackTabView } from "@rondevu/web/modules/reviews/FeedbackTabView";
import { motion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";
import { CouponsSection } from "../components/coupons-section";
import { LoyaltyRestrictionTab } from "../components/loyalty-restriction-tab";

type IncentivesTab = "kuponlar" | "sadakat" | "yorumlar";

function parseTab(raw: string | null): IncentivesTab {
  if (raw === "sadakat" || raw === "yorumlar" || raw === "kuponlar") return raw;
  return "kuponlar";
}

export default function IncentivesReviewsView() {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeTab = parseTab(searchParams?.get("tab") ?? null);

  const { data: me } = trpc.viewer.me.get.useQuery(undefined, { staleTime: 60_000 });
  const reviewsBadgeQuery = trpc.viewer.dashboardHome.listReviews.useQuery(undefined, {
    staleTime: 60_000,
  });

  const isTeamMode = me?.accountMode === "team";
  const permissions = me?.teamPermissions ?? null;
  const isTeamAdmin = me?.teamRole === "OWNER" || me?.teamRole === "ADMIN";
  const canViewFinance = !isTeamMode || !permissions || permissions.canViewFinance;
  const canManageFinance = !isTeamMode || isTeamAdmin || Boolean(permissions?.canManageFinance);

  const handleTabChange = useCallback(
    (next: IncentivesTab) => {
      router.replace(`/indirim-yorum?tab=${next}`, { scroll: false });
    },
    [router]
  );

  const unreadCount = reviewsBadgeQuery.data?.unreadCount ?? 0;

  return (
    <motion.div
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
      className="mx-auto flex w-full max-w-7xl flex-col gap-5 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="type-title-2 text-foreground">{t("dash_nav_incentives_reviews")}</h1>
          <p className="type-footnote mt-0.5 text-muted-foreground">{t("incentives_page_desc")}</p>
        </div>

        <FluidSegmentedControl<IncentivesTab>
          size="sm"
          value={activeTab}
          onChange={handleTabChange}
          ariaLabel={t("dash_nav_incentives_reviews")}
          options={[
            { value: "kuponlar", label: t("incentives_tab_coupons") },
            { value: "sadakat", label: t("incentives_tab_loyalty") },
            {
              value: "yorumlar",
              label: t("incentives_tab_reviews"),
              badge: unreadCount > 0 ? unreadCount : undefined,
            },
          ]}
        />
      </div>

      {activeTab === "kuponlar" && (
        <CouponsSection canViewFinance={canViewFinance} canManageFinance={canManageFinance} />
      )}

      {activeTab === "sadakat" && <LoyaltyRestrictionTab canManage={canManageFinance} />}

      {activeTab === "yorumlar" && (
        <FeedbackTabView
          onNavigateCustomer={(q) => {
            router.push(`/musteriler?q=${encodeURIComponent(q)}`);
          }}
        />
      )}
    </motion.div>
  );
}
