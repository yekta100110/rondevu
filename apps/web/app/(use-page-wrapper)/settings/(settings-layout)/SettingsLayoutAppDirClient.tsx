"use client";

import type { TeamFeatures } from "@rondevu/features/flags/config";
import { useCompatSearchParams } from "@rondevu/lib/hooks/useCompatSearchParams";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { IdentityProvider, UserPermissionRole } from "@rondevu/prisma/enums";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { ErrorBoundary } from "@rondevu/ui/components/errorBoundary";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { LayoutGroup, m } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import type { ComponentProps } from "react";
import { Suspense, useMemo } from "react";
import Shell from "~/shell/Shell";

type SettingsNavItem = {
  name: string;
  href: string;
  // Holidays live on the out-of-office page behind `?type=holidays`.
  query?: { key: string; value: string | null };
};

type SettingsNavGroup = {
  name: string;
  items: SettingsNavItem[];
};

const OUT_OF_OFFICE_HREF = "/settings/my-account/out-of-office";

// Only surfaces a rOndevu account can actually use; organisation, developer (API keys,
// webhooks, OAuth) and white-label entries stay out of the menu on purpose.
const getGroups = ({ isAdmin, hideTwoFactor }: { isAdmin: boolean; hideTwoFactor: boolean }) => {
  const groups: SettingsNavGroup[] = [
    {
      name: "set_group_account",
      items: [
        { name: "profile", href: "/settings/my-account/profile" },
        { name: "general", href: "/settings/my-account/general" },
        { name: "appearance", href: "/settings/my-account/appearance" },
        { name: "plan_billing", href: "/settings/my-account/billing" },
      ],
    },
    {
      name: "set_group_calendar",
      items: [
        { name: "push_notifications", href: "/settings/my-account/push-notifications" },
        { name: "voice_settings_title", href: "/settings/my-account/voice-confirmation" },
        { name: "calendars", href: "/settings/my-account/calendars" },
        { name: "conferencing", href: "/settings/my-account/conferencing" },
        { name: "out_of_office", href: OUT_OF_OFFICE_HREF },
      ],
    },
    {
      name: "security",
      items: [
        { name: "password", href: "/settings/security/password" },
        ...(hideTwoFactor ? [] : [{ name: "2fa_auth", href: "/settings/security/two-factor-auth" }]),
      ],
    },
  ];

  if (isAdmin) {
    groups.push({
      name: "admin",
      items: [
        { name: "features", href: "/settings/admin/flags" },
        { name: "apps", href: "/settings/admin/apps/calendar" },
        { name: "users", href: "/settings/admin/users" },
        { name: "sms_system", href: "/settings/admin/sms" },
        { name: "admin_voice_confirmation", href: "/settings/admin/voice-confirmation" },
        { name: "platform_webhook_deliveries", href: "/settings/admin/webhook-deliveries" },
        { name: "plan_contact", href: "/settings/admin/plan-contact" },
        { name: "billing_manual_access", href: "/settings/admin/billing-access" },
        { name: "lockedSMS", href: "/settings/admin/lockedSMS" },
      ],
    });
  }

  return groups;
};

const useSettingsGroups = () => {
  const session = useSession();
  const { data: user } = trpc.viewer.me.get.useQuery({ includePasswordAdded: true });
  const isAdmin = session.data?.user.role === UserPermissionRole.ADMIN;
  const hideTwoFactor =
    user?.identityProvider === IdentityProvider.GOOGLE && !user?.twoFactorEnabled && !user?.passwordAdded;

  return useMemo(() => getGroups({ isAdmin, hideTwoFactor }), [isAdmin, hideTwoFactor]);
};

const isItemActive = (item: SettingsNavItem, pathname: string | null, type: string | null) => {
  const path = item.href.split("?")[0];
  if (!pathname?.startsWith(path)) return false;
  if (!item.query) return true;
  // A null query value means "any value except the ones claimed by a sibling item".
  if (item.query.value === null) return type !== "holidays";
  return type === item.query.value;
};

const SettingsNav = () => {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const pathname = usePathname();
  const searchParams = useCompatSearchParams();
  const type = searchParams?.get("type") ?? null;
  const groups = useSettingsGroups();

  return (
    <nav
      aria-label={t("settings")}
      className="no-scrollbar isolate -mx-4 flex min-w-0 gap-1 overflow-x-auto border-[var(--hairline)] border-b px-4 pb-3 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:gap-6 lg:self-start lg:overflow-hidden lg:border-b-0 lg:px-0 lg:pb-0">
      <LayoutGroup id="settings-nav">
        {groups.map((group) => (
          <div key={group.name} className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-0.5">
            <p className="type-micro hidden px-2.5 pb-1 text-muted-foreground/75 lg:block">{t(group.name)}</p>
            {group.items.map((item) => {
              const active = isItemActive(item, pathname, type);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => triggerHaptic("selection")}
                  data-testid={`vertical-tab-${item.name}`}
                  className={classNames(
                    "tactile type-callout relative isolate inline-flex h-9 min-w-0 shrink-0 items-center overflow-hidden whitespace-nowrap rounded-xl px-3 outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 lg:w-full",
                    active ? "font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}>
                  {active && (
                    <m.span
                      layoutId="settings-nav-pill"
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 z-0 rounded-xl bg-accent"
                      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                    />
                  )}
                  <span className="relative z-10 truncate">{t(item.name)}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </LayoutGroup>
    </nav>
  );
};

interface SettingsPermissions {
  canViewRoles?: boolean;
  canViewOrganizationBilling?: boolean;
  canUpdateOrganization?: boolean;
}

type SettingsLayoutProps = {
  children: React.ReactNode;
  containerClassName?: string;
  teamFeatures?: Record<number, TeamFeatures>;
  permissions?: SettingsPermissions;
} & ComponentProps<typeof Shell>;

function SettingsLayoutAppDirClient({
  children,
  teamFeatures: _teamFeatures,
  permissions: _permissions,
  containerClassName,
  ...rest
}: SettingsLayoutProps) {
  const { t } = useLocale();

  return (
    <Shell heading={t("settings")} subtitle={t("set_settings_subtitle")} {...rest}>
      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <Suspense fallback={<div className="h-11 lg:h-auto" />}>
          <SettingsNav />
        </Suspense>
        <div className={classNames("min-w-0 max-w-3xl pb-16", containerClassName)}>
          <ErrorBoundary>{children}</ErrorBoundary>
        </div>
      </div>
    </Shell>
  );
}

export type { SettingsLayoutProps, SettingsPermissions };
export default SettingsLayoutAppDirClient;
