import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useMediaQuery from "@rondevu/lib/hooks/useMediaQuery";
import { sessionStorage } from "@rondevu/lib/webstorage";
import classNames from "@rondevu/ui/classNames";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import type { IconName } from "@rondevu/ui/components/icon";
import { Icon } from "@rondevu/ui/components/icon";
import { SkeletonText } from "@rondevu/ui/components/skeleton";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import { m } from "framer-motion";
import Link from "next/link";
import { usePathname } from "next/navigation";
import posthog from "posthog-js";
import type React from "react";
import { Fragment, useEffect, useState } from "react";
import { useShouldDisplayNavigationItem } from "./useShouldDisplayNavigationItem";

const usePersistedExpansionState = (itemName: string) => {
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    const stored = sessionStorage.getItem(`nav-expansion-${itemName}`);
    if (stored !== null) {
      setIsExpanded(JSON.parse(stored));
    }
  }, [itemName]);

  const setPersistedExpansion = (expanded: boolean) => {
    setIsExpanded(expanded);
    sessionStorage.setItem(`nav-expansion-${itemName}`, JSON.stringify(expanded));
  };

  return [isExpanded, setPersistedExpansion] as const;
};

const trackNavigationClick = (itemName: string, parentItemName?: string) => {
  posthog.capture("navigation_item_clicked", {
    item_name: itemName,
    parent_name: parentItemName,
  });
};

export type NavigationItemType = {
  name: string;
  href: string;
  isLoading?: boolean;
  onClick?: React.MouseEventHandler<HTMLAnchorElement | HTMLButtonElement>;
  target?: HTMLAnchorElement["target"];
  badge?: React.ReactNode;
  icon?: IconName;
  child?: NavigationItemType[];
  pro?: true;
  onlyMobile?: boolean;
  onlyDesktop?: boolean;
  moreOnMobile?: boolean;
  group?: "workspace" | "setup";
  isCurrent?: ({
    item,
    isChild,
    pathname,
  }: {
    item: Pick<NavigationItemType, "href">;
    isChild?: boolean;
    pathname: string | null;
  }) => boolean;
};

export const NAV_ITEM_BASE =
  "tactile group relative flex items-center text-[13.5px] leading-snug text-foreground/65 dark:text-foreground/70 transition-colors touch-manipulation active:scale-[0.98] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar";
export const NAV_ITEM_HOVER = "hover:bg-foreground/[0.045] hover:text-foreground dark:hover:bg-white/[0.05]";
export const NAV_ITEM_ACTIVE =
  "[&[aria-current='page']]:font-medium [&[aria-current='page']]:text-foreground";

const DESKTOP_ACTIVE_PILL_CLASS =
  "sidebar-active-pill pointer-events-none absolute inset-0 rounded-[inherit] bg-white/[0.94] ring-1 ring-black/[0.06] shadow-[0_1px_2px_oklch(0.12_0.005_260/6%)] dark:bg-white/[0.09] dark:ring-white/[0.07] dark:shadow-[inset_0_0.5px_0_oklch(1_0_0/12%)]";

const defaultIsCurrent: NavigationItemType["isCurrent"] = ({ isChild, item, pathname }) => {
  return isChild ? item.href === pathname : item.href ? (pathname?.startsWith(item.href) ?? false) : false;
};

export const NavigationItem: React.FC<{
  index?: number;
  item: NavigationItemType;
  isChild?: boolean;
  collapsed?: boolean;
}> = (props) => {
  const { item, isChild, collapsed = false } = props;
  const { t, isLocaleReady } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const pathname = usePathname();
  const isCurrent: NavigationItemType["isCurrent"] = item.isCurrent || defaultIsCurrent;
  const current = isCurrent({ isChild: !!isChild, item, pathname });
  const shouldDisplayNavigationItem = useShouldDisplayNavigationItem(props.item);
  const [isExpanded, setIsExpanded] = usePersistedExpansionState(item.name);

  const isTablet = useMediaQuery("(max-width: 1024px)");
  const [isTooltipOpen, setIsTooltipOpen] = useState(false);

  if (!shouldDisplayNavigationItem) return null;

  const hasChildren = item.child && item.child.length > 0;
  const hasActiveChild =
    hasChildren && item.child?.some((child) => isCurrent({ isChild: true, item: child, pathname }));
  const shouldShowChildren =
    !collapsed && (isExpanded || hasActiveChild || isCurrent({ pathname, isChild, item }));
  const shouldShowChevron = hasChildren && !hasActiveChild;
  const isParentNavigationItem = hasChildren && !isChild;

  const sizeClass = collapsed
    ? "mx-auto size-9 justify-center rounded-[10px] p-0"
    : "h-[34px] w-full justify-start gap-2.5 rounded-[9px] px-2.5";

  const iconClass = classNames(
    "relative z-[1] size-4 shrink-0 transition-colors",
    current ? "text-foreground" : "text-foreground/50 group-hover:text-foreground dark:text-foreground/55",
    item.isLoading && "animate-spin"
  );

  const activePill = current && !item.child && (
    <m.span
      layoutId="desktop-sidebar-active"
      className={DESKTOP_ACTIVE_PILL_CLASS}
      transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
      aria-hidden="true"
    />
  );

  const linkElement = (
    <Link
      data-test-id={item.name}
      onClick={(e) => {
        triggerHaptic("selection");
        trackNavigationClick(item.name);
        item.onClick?.(e);
      }}
      href={item.href}
      aria-label={t(item.name)}
      target={item.target}
      className={classNames(
        NAV_ITEM_BASE,
        sizeClass,
        item.child ? "" : NAV_ITEM_ACTIVE,
        isChild && (collapsed ? "hidden" : "pl-8"),
        isLocaleReady && !current ? NAV_ITEM_HOVER : ""
      )}
      aria-current={current ? "page" : undefined}>
      {activePill}
      {item.icon && (
        <Icon
          name={item.isLoading ? "rotate-cw" : item.icon}
          strokeWidth={current ? 2 : 1.65}
          className={iconClass}
          aria-hidden="true"
          aria-current={current ? "page" : undefined}
        />
      )}
      {!collapsed &&
        (isLocaleReady ? (
          <span
            className="relative z-[1] flex w-full min-w-0 items-center justify-between gap-2 truncate"
            data-testid={`${item.name}-test`}>
            <span className="truncate">{t(item.name)}</span>
            {item.badge && <span className="shrink-0">{item.badge}</span>}
          </span>
        ) : (
          <SkeletonText className="relative z-[1] h-[18px] w-full" />
        ))}
    </Link>
  );

  return (
    <Fragment>
      {isParentNavigationItem ? (
        <Tooltip
          side="right"
          sideOffset={10}
          open={collapsed ? isTooltipOpen : false}
          content={
            hasChildren ? (
              <div className="stack-y-1 pointer-events-auto flex flex-col p-1">
                <span className="px-2 text-muted-foreground text-xs font-medium">{t(item.name)}</span>
                <div className="flex flex-col gap-1">
                  {item.child?.map((childItem) => {
                    const childIsCurrent =
                      typeof childItem.isCurrent === "function"
                        ? childItem.isCurrent({
                            isChild: true,
                            item: childItem,
                            pathname,
                          })
                        : defaultIsCurrent({
                            isChild: true,
                            item: childItem,
                            pathname,
                          });
                    return (
                      <Link
                        key={childItem.name}
                        href={childItem.href}
                        aria-current={childIsCurrent ? "page" : undefined}
                        onClick={() => {
                          setIsTooltipOpen(false);
                          trackNavigationClick(childItem.name, item.name);
                        }}
                        className={classNames(
                          "group relative block rounded-md px-3 py-1 text-sm transition-colors duration-150",
                          childIsCurrent
                            ? "bg-accent font-medium text-foreground"
                            : "text-muted-foreground hover:bg-accent hover:text-foreground"
                        )}>
                        {t(childItem.name)}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ) : (
              t(item.name)
            )
          }>
          <button
            type="button"
            data-test-id={item.name}
            aria-label={t(item.name)}
            aria-expanded={isExpanded}
            aria-current={current ? "page" : undefined}
            onClick={() => {
              triggerHaptic("selection");
              if ((collapsed || isTablet) && hasChildren) {
                setIsTooltipOpen(!isTooltipOpen);
              } else {
                setIsExpanded(!isExpanded);
              }
            }}
            className={classNames(
              NAV_ITEM_BASE,
              sizeClass,
              "[&[aria-current='page']]:font-medium [&[aria-current='page']]:text-foreground",
              isLocaleReady ? NAV_ITEM_HOVER : ""
            )}>
            {item.icon && (
              <div className="relative z-[1]">
                <Icon
                  name={item.isLoading ? "rotate-cw" : item.icon}
                  strokeWidth={current ? 2 : 1.65}
                  className={iconClass}
                  aria-hidden="true"
                />
                {shouldShowChevron && collapsed && (
                  <Icon
                    name={isExpanded ? "chevron-up" : "chevron-down"}
                    className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full bg-sidebar p-0.5"
                  />
                )}
              </div>
            )}
            {!collapsed &&
              (isLocaleReady ? (
                <span
                  className="relative z-[1] flex w-full min-w-0 items-center justify-between gap-2 truncate"
                  data-testid={`${item.name}-test`}>
                  <span className="truncate">{t(item.name)}</span>
                  {item.badge && <span className="shrink-0">{item.badge}</span>}
                </span>
              ) : (
                <SkeletonText className="relative z-[1] h-[18px] w-full" />
              ))}
            {shouldShowChevron && !collapsed && (
              <Icon
                name={isExpanded ? "chevron-up" : "chevron-down"}
                className="relative z-[1] ml-auto size-3.5 text-muted-foreground"
              />
            )}
          </button>
        </Tooltip>
      ) : collapsed ? (
        <Tooltip side="right" sideOffset={10} content={t(item.name)}>
          {linkElement}
        </Tooltip>
      ) : (
        linkElement
      )}
      {hasChildren && (
        <div
          className={classNames(
            "grid transition-all duration-300 ease-in-out",
            shouldShowChildren ? "grid-rows-[1fr] opacity-100 visible" : "grid-rows-[0fr] opacity-0 invisible"
          )}
          aria-hidden={!shouldShowChildren}>
          <div className="mt-0.5 flex flex-col gap-0.5 overflow-hidden">
            {item.child?.map((childItem, index) => (
              <NavigationItem
                index={index}
                key={childItem.name}
                item={childItem}
                isChild
                collapsed={collapsed}
              />
            ))}
          </div>
        </div>
      )}
    </Fragment>
  );
};

export const MobileNavigationItem: React.FC<{
  item: NavigationItemType;
  isChild?: boolean;
}> = (props) => {
  const { item, isChild } = props;
  const pathname = usePathname();
  const { t, isLocaleReady } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const isCurrent: NavigationItemType["isCurrent"] = item.isCurrent || defaultIsCurrent;
  const current = isCurrent({ isChild: !!isChild, item, pathname });
  const shouldDisplayNavigationItem = useShouldDisplayNavigationItem(props.item);

  if (!shouldDisplayNavigationItem) return null;
  return (
    <Link
      key={item.name}
      href={item.href}
      target={item.target}
      onClick={(e) => {
        triggerHaptic("selection");
        item.onClick?.(e);
      }}
      className="tactile relative my-1 flex min-h-11 min-w-11 flex-1 flex-col items-center justify-center rounded-xl px-1 py-1 text-center type-micro text-muted-foreground transition-colors hover:text-foreground focus:z-10 [&[aria-current='page']]:font-medium [&[aria-current='page']]:text-foreground"
      aria-current={current ? "page" : undefined}>
      {current && (
        <m.span
          layoutId={reducedMotion ? undefined : "mobile-nav-active"}
          className="absolute inset-0 rounded-xl bg-foreground/[0.06] ring-1 ring-[var(--hairline)] dark:bg-white/[0.09] dark:shadow-[inset_0_0.5px_0_var(--surface-rim)]"
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
          aria-hidden="true"
        />
      )}
      <span className="relative block">
        {item.badge && <span className="absolute -top-1 right-0">{item.badge}</span>}
        {item.icon && (
          <Icon name={item.icon} className="mx-auto mb-1 block size-5 shrink-0" aria-hidden="true" />
        )}
        {isLocaleReady ? <span className="block truncate">{t(item.name)}</span> : <SkeletonText />}
      </span>
    </Link>
  );
};

export const MobileNavigationMoreItem: React.FC<{
  item: NavigationItemType;
  isChild?: boolean;
}> = (props) => {
  const { item } = props;
  const { t, isLocaleReady } = useLocale();
  const shouldDisplayNavigationItem = useShouldDisplayNavigationItem(props.item);
  const [isExpanded, setIsExpanded] = usePersistedExpansionState(item.name);

  if (!shouldDisplayNavigationItem) return null;

  const hasChildren = item.child && item.child.length > 0;
  const isActionItem = !item.href && item.onClick;

  const itemContent = (
    <>
      <span className="type-callout flex items-center font-medium text-foreground">
        {item.icon && (
          <Icon
            name={item.icon}
            className="size-[18px] shrink-0 text-muted-foreground ltr:mr-3 rtl:ml-3"
            aria-hidden="true"
          />
        )}
        {isLocaleReady ? t(item.name) : <SkeletonText />}
      </span>
      {!isActionItem && (
        <Icon
          name="arrow-right"
          className="size-4 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5"
        />
      )}
    </>
  );

  return (
    <li className="border-b border-[var(--hairline)] transition-colors last:border-b-0" key={item.name}>
      {hasChildren ? (
        <>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setIsExpanded(!isExpanded);
            }}
            className="tactile group flex min-h-12 w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-accent/70">
            <span className="type-callout flex items-center font-medium text-foreground">
              {item.icon && (
                <Icon
                  name={item.icon}
                  className="size-[18px] shrink-0 text-muted-foreground ltr:mr-3 rtl:ml-3"
                  aria-hidden="true"
                />
              )}
              {isLocaleReady ? t(item.name) : <SkeletonText />}
            </span>
            <Icon
              name={isExpanded ? "chevron-up" : "chevron-down"}
              className="size-4 text-muted-foreground"
            />
          </button>
          <div
            className={classNames(
              "grid transition-all duration-300 ease-in-out",
              isExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
            )}>
            <div className="overflow-hidden">
              {item.child && (
                <ul className="bg-muted/30">
                  {item.child.map((childItem) => (
                    <li key={childItem.name} className="border-t border-[var(--hairline)]">
                      <Link
                        href={childItem.href}
                        onClick={(e) => {
                          triggerHaptic("selection");
                          childItem.onClick?.(e);
                          item.onClick?.(e);
                        }}
                        className="tactile flex min-h-11 items-center px-4 py-3 pl-11 transition-colors hover:bg-accent/60">
                        <span className="type-footnote font-medium text-foreground">
                          {isLocaleReady ? t(childItem.name) : <SkeletonText />}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : isActionItem ? (
        <button
          type="button"
          onClick={item.onClick}
          className="tactile group flex min-h-12 w-full items-center justify-between px-4 py-3.5 text-left transition-colors hover:bg-accent/70">
          {itemContent}
        </button>
      ) : (
        <Link
          href={item.href}
          target={item.target}
          onClick={(e) => {
            triggerHaptic("selection");
            item.onClick?.(e);
          }}
          className="tactile group flex min-h-12 items-center justify-between px-4 py-3.5 transition-colors hover:bg-accent/70">
          {itemContent}
        </Link>
      )}
    </li>
  );
};
