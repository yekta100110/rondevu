"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { serializeWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import type { userMetadata } from "@rondevu/prisma/zod-utils";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import { Button } from "@rondevu/ui/components/button";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { CheckIcon, UserRoundIcon, UsersIcon } from "lucide-react";
import { useState } from "react";
import type { z } from "zod";

type AccountTypeValue = "personal" | "team";

interface AccountTypeStepProps {
  nextStep: () => void;
  user: RouterOutputs["viewer"]["me"]["get"];
}

function clearWorkspaceCookie() {
  if (typeof document === "undefined") return;
  document.cookie = `${WORKSPACE_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`;
}

function writePersonalWorkspaceCookie() {
  if (typeof document === "undefined") return;
  document.cookie = `${WORKSPACE_COOKIE_NAME}=${serializeWorkspaceCookie({ mode: "personal" })}; path=/; max-age=31536000; samesite=lax`;
}

export function AccountTypeStep({ nextStep, user }: AccountTypeStepProps) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const parsedMeta = (user.metadata ?? {}) as z.infer<typeof userMetadata>;
  const initialType: AccountTypeValue =
    parsedMeta?.accountType === "team" || user.accountMode === "team" ? "team" : "personal";
  const [accountType, setAccountType] = useState<AccountTypeValue>(initialType);

  const mutation = trpc.viewer.me.updateProfile.useMutation({
    onSuccess: async () => {
      if (accountType === "personal") {
        writePersonalWorkspaceCookie();
      } else {
        clearWorkspaceCookie();
      }
      await utils.viewer.me.invalidate();
      nextStep();
    },
    onError: () => {
      showToast(t("error_updating_settings"), "error");
    },
  });

  const options: Array<{
    type: AccountTypeValue;
    title: string;
    description: string;
    icon: typeof UserRoundIcon;
  }> = [
    {
      type: "personal",
      title: t("account_type_personal_title"),
      description: t("account_type_personal_description"),
      icon: UserRoundIcon,
    },
    {
      type: "team",
      title: t("account_type_team_title"),
      description: t("account_type_team_description"),
      icon: UsersIcon,
    },
  ];

  const handleContinue = () => {
    triggerHaptic("selection");
    mutation.mutate({
      metadata: {
        ...parsedMeta,
        accountType,
      },
    });
  };

  return (
    <div className="grid gap-6">
      <div className="grid gap-3.5 sm:grid-cols-2" role="radiogroup" aria-label={t("account_mode_title")}>
        {options.map((option) => {
          const selected = accountType === option.type;
          const Icon = option.icon;
          return (
            <button
              key={option.type}
              type="button"
              role="radio"
              aria-checked={selected}
              data-testid={`onboarding-account-type-${option.type}`}
              onClick={() => {
                triggerHaptic("selection");
                setAccountType(option.type);
              }}
              className={`tactile group relative flex flex-col justify-between gap-5 rounded-2xl border p-5 text-left transition-all ${
                selected
                  ? "border-foreground/45 bg-card shadow-[var(--elev-md)]"
                  : "border-border bg-card/60 hover:border-foreground/20 hover:bg-card"
              }`}>
              <div className="flex items-start justify-between gap-4">
                <span
                  className={`grid size-10 place-items-center rounded-xl transition-colors ${
                    selected ? "bg-foreground text-background" : "bg-foreground/[0.07] text-foreground"
                  }`}>
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span
                  className={`grid size-5 place-items-center rounded-full border transition-colors ${
                    selected ? "border-foreground bg-foreground text-background" : "border-border"
                  }`}>
                  {selected && <CheckIcon className="size-3" aria-hidden="true" />}
                </span>
              </div>

              <div className="grid gap-1">
                <span className="type-title-3 text-foreground">{option.title}</span>
                <span className="type-footnote leading-relaxed text-muted-foreground">
                  {option.description}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <p className="type-caption text-muted-foreground">{t("onboarding_account_type_hint")}</p>

      <Button
        EndIcon="arrow-right"
        type="button"
        onClick={handleContinue}
        className="flex w-full flex-row justify-center"
        loading={mutation.isPending}
        disabled={mutation.isPending}
        data-testid="onboarding-account-type-continue">
        {t("continue")}
      </Button>
    </div>
  );
}
