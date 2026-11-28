"use client";

import type { ReactNode } from "react";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import { Button } from "@rondevu/ui/components/button";

// The form's own submit button decides the bar's state: while it is disabled there is nothing to save,
// so the bar steps back and the status line/reset button hide (docs/design-system.md §7).
const SectionBottomActions = ({
  align = "start",
  children,
  className,
  onReset,
}: {
  align?: "start" | "end";
  children: ReactNode;
  className?: string;
  onReset?: () => void;
}) => {
  const { t } = useLocale();
  const withStatus = !!onReset;

  return (
    <div
      className={classNames(
        "sticky bottom-4 z-10 mt-4 flex items-center gap-2 rounded-xl border border-subtle bg-default/90 px-4 py-3 shadow-lg backdrop-blur-xl transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] [&:has(button[type=submit]:disabled)]:translate-y-1 [&:has(button[type=submit]:disabled)]:opacity-60",
        withStatus && "[&:has(button[type=submit]:disabled)_[data-save-dirty]]:hidden",
        align === "end" && "justify-end",
        className
      )}>
      {withStatus && (
        <>
          <span data-save-dirty className="mr-auto text-foreground text-sm" role="status">
            {t("set_unsaved_changes")}
          </span>
          <Button
            data-save-dirty
            type="button"
            color="minimal"
            size="sm"
            onClick={onReset}
            data-testid="section-bottom-actions-reset">
            {t("set_discard_changes")}
          </Button>
        </>
      )}
      {children}
    </div>
  );
};

export default SectionBottomActions;
