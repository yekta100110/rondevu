"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useUrlMatchesCurrentUrl } from "@rondevu/lib/hooks/useUrlMatchesCurrentUrl";
import classNames from "@rondevu/ui/classNames";
import Link from "next/link";
import posthog from "posthog-js";
import { Fragment } from "react";
import { triggerHaptic } from "../../../lib/fluid-motion";
import type { IconName } from "../../icon";
import { Icon } from "../../icon";

export type VerticalTabItemProps = {
  name: string;
  info?: string;
  icon?: IconName;
  disabled?: boolean;
  children?: VerticalTabItemProps[];
  textClassNames?: string;
  className?: string;
  isChild?: boolean;
  hidden?: boolean;
  disableChevron?: boolean;
  href: string;
  isExternalLink?: boolean;
  linkShallow?: boolean;
  linkScroll?: boolean;
  avatar?: string;
  iconClassName?: string;
  onClick?: (name: string) => void;
  isActive?: boolean;
  isBadged?: boolean;
  "data-testid"?: string;
  trackingMetadata?: Record<string, unknown>;
};

const VerticalTabItem = ({
  name,
  href,
  info,
  isChild,
  disableChevron,
  linkShallow,
  linkScroll,
  ...props
}: VerticalTabItemProps) => {
  const isCurrent = useUrlMatchesCurrentUrl(href) || props?.isActive;
  const { t } = useLocale();

  return (
    <Fragment key={name}>
      {!props.hidden && (
        <>
          <Link
            onClick={(e) => {
              if (!props.disabled) {
                triggerHaptic("selection");
              }
              if (props.trackingMetadata) {
                posthog.capture("settings_sidebar_button_clicked", props.trackingMetadata);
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
            target={props.isExternalLink ? "_blank" : "_self"}
            className={classNames(
              props.textClassNames || "text-default type-callout font-medium",
              "tactile hover:bg-subtle hover:text-emphasis [&[aria-current='page']]:bg-subtle [&[aria-current='page']]:text-emphasis group flex min-h-9 w-full flex-row items-center rounded-xl px-2.5 py-1.5 outline-none transition-colors duration-150 focus-visible:ring-3 focus-visible:ring-ring/40",
              props.disabled && "pointer-events-none opacity-35!",
              (isChild || !props.icon) && "ml-7",
              props.className
            )}
            data-testid={`vertical-tab-${props["data-testid"]}`}
            aria-current={isCurrent ? "page" : undefined}>
            {props.icon && (
              <Icon
                name={props.icon}
                className={classNames("me-2.5 h-4 w-4", props.iconClassName)}
                data-testid="icon-component"
              />
            )}
            <div className="h-fit min-w-0 flex-1">
              <span className="flex items-center gap-2">
                {t(name)}
                {props.isExternalLink ? <Icon name="external-link" data-testid="external-link" /> : null}
              </span>
              {info && (
                <p data-testid="apps-info" className="type-caption text-subtle mt-1 font-normal">
                  {info}
                </p>
              )}
            </div>
            {!disableChevron && isCurrent && (
              <div className="ml-auto self-center">
                <Icon
                  name="chevron-right"
                  width={20}
                  height={20}
                  className="text-default h-auto w-[20px] stroke-[1.5px]"
                  data-testid="chevron-right"
                />
              </div>
            )}
          </Link>
          {props.children?.map((child) => (
            <VerticalTabItem key={child.name} {...child} isChild />
          ))}
        </>
      )}
    </Fragment>
  );
};

export default VerticalTabItem;
