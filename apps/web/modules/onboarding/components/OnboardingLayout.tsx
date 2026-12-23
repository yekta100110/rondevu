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
  children: ReactNode;
};

export const OnboardingLayout = ({ userEmail, currentStep, totalSteps, children }: OnboardingLayoutProps) => {
  const { t } = useLocale();

  const handleSignOut = () => {
    signOut({ callbackUrl: "/auth/logout" });
  };

  // Extract children as array
  const childrenArray = Children.toArray(children);
  const column1 = childrenArray[0];
  const column2 = childrenArray[1];

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-between overflow-clip bg-background px-4 py-2 text-foreground md:px-6">
      {/* Logo and container - centered */}
      <div className="flex w-full flex-1 flex-col items-center justify-center gap-6">
        <Logo className="mt-4 shrink-0" />
        <div className="surface-elevated grid max-h-[740px] min-h-0 w-full max-w-[532px] flex-1 grid-cols-1 gap-12 overflow-auto rounded-2xl px-4 py-2 sm:px-12 sm:py-8 xl:h-[min(740px,calc(100dvh-160px))] xl:max-w-[1130px] xl:grid-cols-[40%_1fr] xl:overflow-hidden xl:pr-0 xl:pl-10">
          {/* Column 1 - Always visible, 40% on xl+ */}
          <div className="flex h-full min-h-0 flex-col">{column1}</div>
          {/* Column 2 - Hidden on mobile, visible on xl+, 60% on xl+ */}
          {column2 && (
            <div className="hidden h-full max-h-full min-h-0 flex-col overflow-hidden xl:flex">{column2}</div>
          )}
        </div>
      </div>

      {/* Footer with progress dots and sign out */}
      <div className="flex w-full flex-col items-center justify-center gap-3 px-10 py-5">
        <div className="flex min-h-[6px] items-center gap-1">
          {totalSteps && totalSteps > 0 ? (
            Array.from({ length: totalSteps }, (_, i) => i + 1).map((step) => {
              const isCurrent = step === currentStep;
              const isPast = currentStep !== undefined && step < currentStep;
              const isUpcoming = currentStep !== undefined && step > currentStep;

              return (
                <div
                  key={step}
                  className={classNames("shrink-0 rounded-full transition-all", {
                    "h-[6px] w-[6px] bg-[var(--rondevu-text)]": isCurrent,
                    "h-[4px] w-[4px] bg-[var(--rondevu-text-subtle)]": isPast,
                    "h-[4px] w-[4px] bg-[var(--rondevu-text-muted)] opacity-50": isUpcoming,
                  })}
                  aria-label={`Step ${step} of ${totalSteps}`}
                />
              );
            })
          ) : (
            <div className="h-[6px]" aria-hidden="true" />
          )}
        </div>
        <Button onClick={handleSignOut} color="minimal" className="text-subtle h-7">
          {t("sign_out")}
        </Button>
      </div>
      <Toaster position="bottom-right" />
    </div>
  );
};
