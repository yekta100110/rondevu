"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useUrlMatchesCurrentUrl } from "@rondevu/lib/hooks/useUrlMatchesCurrentUrl";
import classNames from "@rondevu/ui/classNames";
import { m } from "framer-motion";
import Link from "next/link";
import { REDUCED_TRANSITION, SPRINGS, triggerHaptic, useAccessibilityPrefs } from "../../../lib/fluid-motion";
import { Avatar } from "../../avatar";
import type { IconName } from "../../icon";
import { Icon } from "../../icon";

export type HorizontalTabItemProps = {
  name: string;
  disabled?: boolean;
  className?: string;
  target?: string;
  href: string;
  linkShallow?: boolean;
  linkScroll?: boolean;
  icon?: IconName;
  avatar?: string;
  onClick?: (name: string) => void;
  isActive?: boolean;
  "data-testid"?: string;
  matchFullPath?: boolean;
  count?: number;
  signalDot?: "amber";
};

const HorizontalTabItem = ({
  name,
  href,
  linkShallow,
  linkScroll,
  avatar,
  matchFullPath,
  ...props
}: HorizontalTabItemProps) => {
  const isCurrent = useUrlMatchesCurrentUrl(href, matchFullPath) || props?.isActive;
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();

  return (
    <Link
      onClick={(e) => {
        if (!props.disabled) {
          triggerHaptic("selection");
        }
        if (props.onClick) {
          e.preventDefault();
          props.onClick(name);
        }
      }}
      key={name}
      href={href}
      shallow={linkShallow}
      scroll={linkScroll}
      aria-disabled={props.disabled ? "true" : undefined}
      className={classNames(
        isCurrent ? "text-emphasis" : "text-subtle hover:text-emphasis",
        "tactile type-footnote relative inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-[0.52rem] px-3 font-medium outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring md:mb-0",
        props.disabled && "pointer-events-none opacity-35!",
        props.className
      )}
      target={props.target ? props.target : undefined}
      data-testid={`horizontal-tab-${props["data-testid"]}`}
      aria-current={isCurrent ? "page" : undefined}>
      {isCurrent && (
        <m.span
          layoutId="horizontal-tab-pill"
          aria-hidden="true"
          className="bg-default ring-default/70 absolute inset-0 rounded-[0.52rem] shadow-[inset_0_0.5px_0_var(--surface-rim),var(--elev-sm)] ring-1"
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">
        {props.icon && (
          <Icon
            name={props.icon}
            className={classNames("-ml-0.5 hidden h-4 w-4 text-inherit sm:inline-block")}
            aria-hidden="true"
          />
        )}
        {avatar && <Avatar size="xs" imageSrc={avatar} alt="avatar" className="-ml-0.5" />}
        {props.signalDot === "amber" && (
          <span
            data-testid={`tab-signal-dot-${props["data-testid"] ?? name}`}
            className="size-[5px] shrink-0 rounded-full bg-amber-400"
            aria-hidden="true"
          />
        )}
        <span>{t(name)}</span>
        {typeof props.count === "number" && props.count > 0 && (
          <span className="tnum font-mono text-[11px] text-muted-foreground">{props.count}</span>
        )}
      </span>
    </Link>
  );
};

export default HorizontalTabItem;
