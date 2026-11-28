import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { showToast } from "@rondevu/ui/components/toast";
import type { NavigationItemType } from "./navigation/NavigationItem";

type BottomNavItemsProps = {
  publicPageUrl: string;
};

export function useBottomNavItems({ publicPageUrl }: BottomNavItemsProps): NavigationItemType[] {
  const { t } = useLocale();

  return [
    {
      name: "view_public_page",
      href: publicPageUrl,
      icon: "external-link",
      target: "_blank",
    },
    {
      name: "copy_public_page_link",
      href: "",
      onClick: (e: { preventDefault: () => void }) => {
        e.preventDefault();
        navigator.clipboard.writeText(publicPageUrl);
        showToast(t("link_copied"), "success");
      },
      icon: "copy",
    },
    {
      name: "settings",
      href: "/settings/my-account/profile",
      icon: "settings",
      isCurrent: ({ pathname }) => pathname?.startsWith("/settings") ?? false,
    },
  ];
}
