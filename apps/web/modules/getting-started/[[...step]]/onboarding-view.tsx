"use client";

import { AccountTypeStep } from "@components/getting-started/steps-views/AccountTypeStep";
import { ConnectedCalendars } from "@components/getting-started/steps-views/ConnectCalendars";
import { ConnectedVideoStep } from "@components/getting-started/steps-views/ConnectedVideoStep";
import { SetupAvailability } from "@components/getting-started/steps-views/SetupAvailability";
import UserProfile from "@components/getting-started/steps-views/UserProfile";
import { UserSettings } from "@components/getting-started/steps-views/UserSettings";
import { LoaderIcon } from "@coss/ui/icons";
import { APP_NAME } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useParamsWithFallback } from "@rondevu/lib/hooks/useParamsWithFallback";
import type { RouterOutputs } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { Button } from "@rondevu/ui/components/button";
import { StepCard } from "@rondevu/ui/components/card";
import { REDUCED_TRANSITION, SPRINGS, useAccessibilityPrefs } from "@rondevu/ui/components/fluid";
import { Steps } from "@rondevu/ui/components/form";
import { AnimatePresence, motion } from "framer-motion";
import type { TFunction } from "i18next";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import posthog from "posthog-js";
import { Suspense, useTransition } from "react";
import { Toaster } from "sonner";
import { z } from "zod";

const INITIAL_STEP = "account-type";
const BASE_STEPS = [
  "account-type",
  "user-settings",
  "connected-calendar",
  "connected-video",
  "setup-availability",
  "user-profile",
] as const;

type StepType = (typeof BASE_STEPS)[number];

const getStepsAndHeadersForUser = (t: TFunction) => {
  const baseHeaders: {
    title: string;
    subtitle: string[];
    skipText?: string;
  }[] = [
    {
      title: t("onboarding_account_type_title"),
      subtitle: [t("onboarding_account_type_subtitle")],
    },
    {
      title: t("welcome_to_cal_header", { appName: APP_NAME }),
      subtitle: [t("we_just_need_basic_info")],
    },
    {
      title: t("connect_your_calendar"),
      subtitle: [t("connect_your_calendar_instructions")],
      skipText: t("connect_calendar_later"),
    },
    {
      title: t("connect_your_video_app"),
      subtitle: [t("connect_your_video_app_instructions")],
      skipText: t("set_up_later"),
    },
    {
      title: t("set_availability"),
      subtitle: [
        `${t("set_availability_getting_started_subtitle_1")} ${t(
          "set_availability_getting_started_subtitle_2"
        )}`,
      ],
    },
    {
      title: t("nearly_there"),
      subtitle: [t("nearly_there_instructions")],
    },
  ];

  return {
    steps: [...BASE_STEPS],
    headers: [...baseHeaders],
  };
};

const stepRouteSchema = z.object({
  step: z
    .array(
      z.enum([
        "account-type",
        "user-settings",
        "setup-availability",
        "user-profile",
        "connected-calendar",
        "connected-video",
      ])
    )
    .default([INITIAL_STEP]),
  from: z.string().optional(),
});

type PageProps = {
  hasPendingInvites: boolean;
  user: RouterOutputs["viewer"]["me"]["get"];
};

const OnboardingPage = (props: PageProps) => {
  const pathname = usePathname();
  const params = useParamsWithFallback();
  const user = props.user;
  const router = useRouter();
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const [isNextStepLoading, startTransition] = useTransition();

  const result = stepRouteSchema.safeParse({
    ...params,
    step: Array.isArray(params.step) ? params.step : [params.step],
  });

  const currentStep = result.success ? result.data.step[0] : INITIAL_STEP;
  const from = result.success ? result.data.from : "";

  // TODO: Add this in when we have solved the ability to move to tokens accept invite and note invitedto
  // Ability to accept other pending invites if any (low priority)
  // if (props.hasPendingInvites) {
  //   headers.unshift(
  //     props.hasPendingInvites && {
  //       title: `${t("email_no_user_invite_heading", { appName: APP_NAME })}`,
  //       subtitle: [], // TODO: come up with some subtitle text here
  //     }
  //   );
  // }
  const { steps, headers } = getStepsAndHeadersForUser(t);
  const stepTransform = (step: StepType) => {
    const stepIndex = steps.indexOf(step as (typeof steps)[number]);

    if (stepIndex > -1) {
      return steps[stepIndex];
    }
    return INITIAL_STEP;
  };
  const currentStepIndex = steps.indexOf(currentStep);

  const goToStep = (step: number) => {
    const newStep = steps[step];
    startTransition(() => {
      router.push(`/getting-started/${stepTransform(newStep)}`);
    });
  };

  const goToNextStep = (wasSkipped: boolean = false) => {
    posthog.capture("onboarding_step_completed", {
      step: currentStep,
      step_index: currentStepIndex,
      from: from,
      was_skipped: wasSkipped,
    });
    const nextIndex = currentStepIndex + 1;
    const newStep = steps[nextIndex];
    startTransition(() => {
      router.push(`/getting-started/${stepTransform(newStep)}`);
    });
  };

  return (
    <div
      className={classNames(
        "text-emphasis min-h-screen [--rondevu-brand:#111827] dark:[--rondevu-brand:#FFFFFF]",
        "[--rondevu-brand-emphasis:#101010] dark:[--rondevu-brand-emphasis:#e1e1e1]",
        "[--rondevu-brand-subtle:#9CA3AF]",
        "[--rondevu-brand-text:#FFFFFF]  dark:[--rondevu-brand-text:#000000]",
        "[--rondevu-brand-accent:#FFFFFF] dark:[--rondevu-brand-accent:#000000]"
      )}
      data-testid="onboarding"
      key={pathname}>
      <div className="mx-auto py-6 sm:px-4 md:py-24">
        <div className="relative">
          <div className="sm:mx-auto sm:w-full sm:max-w-[600px]">
            <div className="mx-auto px-4 sm:max-w-[520px]">
              <header>
                <p className="type-title-2 mb-3 text-foreground">
                  {headers[currentStepIndex]?.title || "Undefined title"}
                </p>

                {headers[currentStepIndex]?.subtitle.map((subtitle, index) => (
                  <p className="type-footnote text-muted-foreground" key={index}>
                    {subtitle}
                  </p>
                ))}
              </header>
              <Steps maxSteps={steps.length} currentStep={currentStepIndex + 1} navigateToStep={goToStep} />
            </div>
            <AnimatePresence mode="wait">
              <motion.div
                key={currentStep}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 16, filter: "blur(4px)" }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0, filter: "blur(0px)" }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -16, filter: "blur(4px)" }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
                <StepCard>
                  <Suspense fallback={<LoaderIcon />}>
                    {currentStep === "account-type" && (
                      <AccountTypeStep nextStep={goToNextStep} user={user} />
                    )}
                    {currentStep === "user-settings" && (
                      <UserSettings nextStep={goToNextStep} hideUsername={from === "signup"} user={user} />
                    )}
                    {currentStep === "connected-calendar" && (
                      <ConnectedCalendars nextStep={goToNextStep} isPageLoading={isNextStepLoading} />
                    )}

                    {currentStep === "connected-video" && (
                      <ConnectedVideoStep
                        nextStep={goToNextStep}
                        isPageLoading={isNextStepLoading}
                        user={user}
                      />
                    )}

                    {currentStep === "setup-availability" && (
                      <SetupAvailability nextStep={goToNextStep} defaultScheduleId={user.defaultScheduleId} />
                    )}
                    {currentStep === "user-profile" && <UserProfile user={user} />}
                  </Suspense>
                </StepCard>
              </motion.div>
            </AnimatePresence>

            {headers[currentStepIndex]?.skipText && (
              <div className="flex w-full flex-row justify-center">
                <Button
                  color="minimal"
                  data-testid="skip-step"
                  onClick={(event) => {
                    event.preventDefault();
                    goToNextStep(true);
                  }}
                  className="mt-8 cursor-pointer px-4 py-2 font-sans text-sm font-medium">
                  {headers[currentStepIndex]?.skipText}
                </Button>
              </div>
            )}
          </div>
          <div className="flex w-full flex-row justify-center">
            <Button
              color="minimal"
              data-testid="sign-out"
              onClick={() => {
                posthog.capture("onboarding_sign_out_clicked", {
                  step: currentStep,
                  step_index: currentStepIndex,
                });
                signOut({ callbackUrl: "/auth/logout" });
              }}
              className="mt-8 cursor-pointer px-4 py-2 font-sans text-sm font-medium">
              {t("sign_out")}
            </Button>
          </div>
        </div>
      </div>
      <Toaster position="bottom-right" />
    </div>
  );
};

export default OnboardingPage;
