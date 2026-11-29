"use client";

import { useAutoAnimate } from "@formkit/auto-animate/react";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import { InfoBadge } from "@rondevu/ui/components/badge";
import { Button } from "@rondevu/ui/components/button";
import { Icon } from "@rondevu/ui/components/icon";
import type { ReactNode } from "react";
import { useId, useState } from "react";

export function PanelCard({
  title,
  subtitle,
  cta,
  headerContent,
  className,
  titleTooltip,
  children,
  collapsible = false,
  defaultCollapsed = false,
  ...dataAttributes
}: {
  title: string | ReactNode;
  subtitle?: string;
  cta?: { label: string; onClick: () => void };
  headerContent?: ReactNode;
  className?: string;
  titleTooltip?: string;
  children: ReactNode;
  collapsible?: boolean;
  defaultCollapsed?: boolean;
} & Record<`data-${string}`, string | undefined>) {
  const { t } = useLocale();
  const [isCollapsed, setIsCollapsed] = useState(defaultCollapsed);
  const contentId = useId();
  const titleId = useId();
  const [animationParent] = useAutoAnimate<HTMLDivElement>();

  const toggleCollapse = () => {
    setIsCollapsed((prev) => !prev);
  };

  const isStringTitle = typeof title === "string";

  return (
    <div
      data-testid="panel-card"
      ref={animationParent}
      className={classNames(
        "surface-card bg-muted/60 border-default group relative flex w-full flex-col items-center rounded-2xl border px-1",
        !isCollapsed && "pb-1",
        className
      )}
      {...dataAttributes}>
      <div className="flex h-11 w-full shrink-0 items-center justify-between gap-2 px-4">
        <div className="flex shrink-0 items-center gap-1">
          {collapsible && (
            <Button
              size="sm"
              variant="icon"
              color="minimal"
              CustomStartIcon={
                <Icon
                  name="chevron-up"
                  className={classNames(
                    "text-default h-4 w-4 transition-transform duration-180",
                    isCollapsed && "rotate-180"
                  )}
                />
              }
              onClick={toggleCollapse}
              className="text-muted -ml-2"
              aria-expanded={!isCollapsed}
              aria-controls={contentId}
              aria-label={isCollapsed ? t("expand_panel") : t("collapse_panel")}
            />
          )}
          {isStringTitle ? (
            <div className="mr-4 flex shrink-0 items-center gap-1">
              <h2 id={titleId} className="type-callout text-emphasis shrink-0 font-semibold">
                {collapsible ? (
                  <button
                    type="button"
                    onClick={toggleCollapse}
                    className="tactile text-left transition-opacity hover:opacity-80"
                    aria-expanded={!isCollapsed}
                    aria-controls={contentId}
                    aria-label={isCollapsed ? t("expand_panel") : t("collapse_panel")}>
                    {title as string}
                  </button>
                ) : (
                  (title as string)
                )}
              </h2>
              {titleTooltip && <InfoBadge content={titleTooltip} />}
            </div>
          ) : (
            title
          )}
        </div>
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto">
          {headerContent}
          {cta && (
            <Button className="shrink-0" color="secondary" onClick={cta.onClick}>
              {cta.label}
            </Button>
          )}
        </div>
      </div>
      {!(isCollapsed && collapsible) && (
        <div
          id={contentId}
          role="region"
          aria-labelledby={isStringTitle ? titleId : undefined}
          className="bg-default border-muted w-full grow gap-3 rounded-xl border">
          {subtitle && (
            <h3 className="type-footnote text-subtle border-muted border-b p-3 font-medium">{subtitle}</h3>
          )}
          {children}
        </div>
      )}
    </div>
  );
}
