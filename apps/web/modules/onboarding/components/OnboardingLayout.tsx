"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { Button } from "@rondevu/ui/components/button";
import { Logo } from "@rondevu/ui/components/logo";
import classNames from "classnames";
import { signOut } from "next-auth/react";
import { Children, type ReactNode } from "react";
import { Toaster } from "sonner";

type OnboardingLayoutProps = {
  userEmail: string;
  currentStep?: number;
  totalSteps?: number;
  aside?: ReactNode;
  asideTitle?: string;
  children: ReactNode;
};

export const OnboardingLayout = ({
  userEmail: _userEmail,
  currentStep,
  totalSteps,
  aside,
  asideTitle = "Canlı sayfa önizlemesi",
  children,
}: OnboardingLayoutProps) => {
  const { t } = useLocale();

  const handleSignOut = () => {
    signOut({ callbackUrl: "/auth/logout" });
  };

  // Single-column centered flow (max-w-[520px]) unless an explicit live preview `aside` is provided.
  const childrenArray = Children.toArray(children);
  const primaryContent = childrenArray[0];

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-between overflow-x-hidden bg-background px-4 py-6 text-foreground md:px-6">
      <div
        className={classNames(
          "flex w-full flex-1 flex-col items-center justify-center gap-6",
          aside ? "max-w-[920px]" : "max-w-[520px]"
        )}>
        <Logo className="shrink-0" />

        {aside ? (
          <div className="grid w-full grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,520px)_minmax(0,360px)] lg:justify-center">
            {/* Mobile collapsible live preview above form */}
            <details className="surface-elevated rounded-2xl border border-[var(--hairline)] p-4 lg:hidden">
              <summary className="type-caption flex cursor-pointer list-none items-center justify-between font-medium text-foreground">
                <span>{asideTitle}</span>
                <span className="type-micro text-muted-foreground">Göster / Gizle</span>
              </summary>
              <div className="mt-3 border-t border-[var(--hairline)] pt-3">{aside}</div>
            </details>

            <div className="surface-elevated flex w-full flex-col rounded-2xl border border-[var(--hairline)] p-6 sm:p-8">
              {primaryContent}
            </div>

            {/* Desktop live preview column */}
            <aside className="hidden lg:sticky lg:top-8 lg:block" aria-label={asideTitle}>
              {aside}
            </aside>
          </div>
        ) : (
          <div className="surface-elevated flex w-full flex-col rounded-2xl border border-[var(--hairline)] p-6 sm:p-8">
            {primaryContent}
          </div>
        )}
      </div>

      <div className="mt-6 flex w-full max-w-[520px] flex-col items-center justify-center gap-3">
        <div className="flex min-h-[6px] items-center gap-1.5">
          {totalSteps && totalSteps > 0 ? (
            Array.from({ length: totalSteps }, (_, i) => i + 1).map((step) => {
              const isCurrent = step === currentStep;
              const isPast = currentStep !== undefined && step < currentStep;
              return (
                <div
                  key={step}
                  className={classNames("h-1.5 rounded-full transition-all", {
                    "w-6 bg-foreground": isCurrent,
                    "w-1.5 bg-foreground/50": isPast,
                    "w-1.5 bg-muted-foreground/30": !isCurrent && !isPast,
                  })}
                  aria-label={`Step ${step} of ${totalSteps}`}
                />
              );
            })
          ) : (
            <div className="h-1.5" aria-hidden="true" />
          )}
        </div>
        <Button onClick={handleSignOut} color="minimal" className="h-7 text-xs text-muted-foreground">
          {t("sign_out")}
        </Button>
      </div>
      <Toaster position="bottom-right" />
    </div>
  );
};
