"use client";

import { Avatar, AvatarFallback } from "@coss/ui/components/avatar";
import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { cn } from "@coss/ui/lib/utils";
import { toTeamSlug } from "@rondevu/features/teams/lib/slug";
import type { BookingOrder } from "@rondevu/features/teams/lib/teamSettings";
import { FULL_NAME_LENGTH_MAX_LIMIT } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { LayoutGroup, m } from "framer-motion";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState } from "react";
import { toast } from "sonner";
import { getInitials, translateTeamError } from "~/team/components/team-utils";
import { OnboardingCard } from "../components/OnboardingCard";
import { OnboardingLayout } from "../components/OnboardingLayout";

type TeamOnboardingViewProps = {
  userEmail: string;
  userName?: string;
};

function sanitizeSlugDraft(value: string): string {
  return value
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 48);
}

export const TeamOnboardingView = ({ userEmail, userName = "" }: TeamOnboardingViewProps) => {
  const router = useRouter();
  const { t } = useLocale();
  const utils = trpc.useUtils();

  const { data: user } = trpc.viewer.me.get.useQuery();
  const { data: existingTeam, isPending: isTeamLoading } = trpc.viewer.teams.get.useQuery();

  const [yourName, setYourName] = useState(userName);
  const [teamName, setTeamName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [bookingOrder, setBookingOrder] = useState<BookingOrder>("service");
  const [tried, setTried] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.name && !yourName) {
      setYourName(user.name);
    }
  }, [user?.name, yourName]);

  useEffect(() => {
    if (existingTeam?.team) {
      setTeamName((prev) => prev || existingTeam.team.name);
      setSlug((prev) => prev || existingTeam.team.slug);
      setBookingOrder(existingTeam.team.bookingOrder);
      setSlugTouched(true);
    }
  }, [existingTeam]);

  const createTeam = trpc.viewer.teams.create.useMutation();
  const updateTeam = trpc.viewer.teams.update.useMutation();
  const updateProfile = trpc.viewer.me.updateProfile.useMutation();

  const normalizedSlug = toTeamSlug(slug || teamName);
  const nameInvalid = yourName.trim().length < 2 || yourName.trim().length > FULL_NAME_LENGTH_MAX_LIMIT;
  const teamNameInvalid = teamName.trim().length < 2 || teamName.trim().length > 80;
  const slugInvalid = normalizedSlug.length < 2 || normalizedSlug.length > 48;
  const isSubmitting = createTeam.isPending || updateTeam.isPending || updateProfile.isPending;

  const orderOptions: {
    id: BookingOrder;
    title: string;
    description: string;
    flow: string[];
  }[] = [
    {
      id: "staff",
      title: t("team_order_staff_first"),
      description: t("team_order_staff_first_desc"),
      flow: [t("team_step_staff"), t("team_step_service"), t("team_step_time")],
    },
    {
      id: "service",
      title: t("team_order_service_first"),
      description: t("team_order_service_first_desc"),
      flow: [t("team_step_service"), t("team_step_staff"), t("team_step_time")],
    },
  ];

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    setSubmitError(null);

    if (nameInvalid || teamNameInvalid || slugInvalid) return;

    try {
      if (!existingTeam?.team) {
        await createTeam.mutateAsync({
          name: teamName.trim(),
          slug: normalizedSlug,
          bookingOrder,
        });
      } else {
        await updateTeam.mutateAsync({
          teamId: existingTeam.team.id,
          name: teamName.trim(),
          slug: normalizedSlug,
          bookingOrder,
        });
      }

      await updateProfile.mutateAsync({
        name: yourName.trim(),
        completedOnboarding: true,
      });

      await Promise.all([utils.viewer.me.invalidate(), utils.viewer.teams.get.invalidate()]);
      router.push("/ekip");
    } catch (err) {
      const message = translateTeamError(t, err);
      setSubmitError(message);
      toast.error(message);
    }
  };

  const previewSteps =
    bookingOrder === "staff"
      ? [t("team_step_staff"), t("team_step_service"), t("team_step_time"), t("team_step_details")]
      : [t("team_step_service"), t("team_step_staff"), t("team_step_time"), t("team_step_details")];

  const previewTitle = teamName.trim() || t("team_onboarding_preview_placeholder");
  const previewSlug = normalizedSlug || "isletmeniz";

  return (
    <OnboardingLayout userEmail={userEmail} currentStep={1} totalSteps={1}>
      <OnboardingCard
        title={t("team_onboarding_title")}
        subtitle={t("team_onboarding_subtitle")}
        isLoading={isTeamLoading}
        footer={
          <div className="flex w-full items-center justify-between gap-3">
            <Button
              variant="ghost"
              onClick={() => router.push("/onboarding/getting-started")}
              disabled={isSubmitting}>
              {t("back")}
            </Button>
            <Button type="submit" form="team-onboarding-form" disabled={isSubmitting}>
              {isSubmitting ? t("loading") : t("team_onboarding_submit")}
            </Button>
          </div>
        }>
        <form
          id="team-onboarding-form"
          onSubmit={handleSubmit}
          className="grid min-w-0 grid-cols-1 gap-5 px-1"
          noValidate>
          <Field className="min-w-0">
            <FieldLabel htmlFor="onboard-your-name">{t("your_name")}</FieldLabel>
            <Input
              id="onboard-your-name"
              autoComplete="name"
              value={yourName}
              onChange={(e) => setYourName(e.target.value)}
              placeholder={t("team_your_name_placeholder")}
              aria-invalid={(tried && nameInvalid) || undefined}
            />
            {tried && nameInvalid && <FieldError>{t("team_error_your_name_required")}</FieldError>}
          </Field>

          <Field className="min-w-0">
            <FieldLabel htmlFor="onboard-team-name">{t("team_name_label")}</FieldLabel>
            <Input
              id="onboard-team-name"
              value={teamName}
              onChange={(e) => {
                const next = e.target.value;
                setTeamName(next);
                if (!slugTouched) {
                  setSlug(toTeamSlug(next));
                }
              }}
              placeholder={t("team_name_placeholder")}
              aria-invalid={(tried && teamNameInvalid) || undefined}
            />
            {tried && teamNameInvalid && <FieldError>{t("team_error_name_required")}</FieldError>}
          </Field>

          <Field className="min-w-0">
            <FieldLabel htmlFor="onboard-team-slug">{t("team_slug_label")}</FieldLabel>
            <div className="flex min-w-0 w-full items-center overflow-hidden rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
              <span className="shrink-0 select-none border-e bg-muted/60 px-2.5 py-1.5 font-mono text-muted-foreground text-xs">
                rondevu.org/team/
              </span>
              <Input
                id="onboard-team-slug"
                unstyled
                size={1}
                className="min-w-0 flex-1 font-mono text-sm"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(sanitizeSlugDraft(e.target.value));
                  setSubmitError(null);
                }}
                onBlur={() => {
                  if (slug) setSlug(toTeamSlug(slug));
                }}
                placeholder="isletme-adi"
                aria-invalid={(tried && slugInvalid) || Boolean(submitError) || undefined}
              />
            </div>
            {tried && slugInvalid ? (
              <FieldError>{t("team_error_slug_invalid")}</FieldError>
            ) : submitError ? (
              <FieldError>{submitError}</FieldError>
            ) : (
              <FieldDescription>{t("team_slug_hint")}</FieldDescription>
            )}
          </Field>

          <div className="grid gap-2">
            <span className="font-medium text-foreground text-sm">{t("team_order_title")}</span>
            <LayoutGroup id="onboarding-booking-order">
              <div className="grid gap-2.5" role="radiogroup" aria-label={t("team_order_title")}>
                {orderOptions.map((opt) => {
                  const active = bookingOrder === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setBookingOrder(opt.id)}
                      className={cn(
                        "relative grid gap-2.5 rounded-lg border p-3.5 text-left transition-colors",
                        active ? "border-foreground bg-accent/30" : "hover:border-foreground/30"
                      )}>
                      {active && (
                        <m.span
                          layoutId="onboard-order-ring"
                          className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-foreground"
                          transition={{ type: "spring", stiffness: 500, damping: 40 }}
                        />
                      )}
                      <span className="grid gap-0.5">
                        <span className="font-medium text-sm">{opt.title}</span>
                        <span className="text-muted-foreground text-xs">{opt.description}</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {opt.flow.map((stepName, index) => (
                          <Fragment key={stepName}>
                            <span
                              className={cn(
                                "rounded px-2 py-0.5 font-mono text-[11px]",
                                active ? "bg-foreground text-background" : "bg-muted text-muted-foreground"
                              )}>
                              {stepName}
                            </span>
                            {index < opt.flow.length - 1 && <span className="h-px w-2.5 bg-border" />}
                          </Fragment>
                        ))}
                      </span>
                    </button>
                  );
                })}
              </div>
            </LayoutGroup>
          </div>
        </form>
      </OnboardingCard>

      <div className="hidden h-full w-full flex-col justify-center rounded-l-2xl border-subtle border-y border-l bg-muted/50 p-8 xl:flex">
        <div className="mx-auto grid w-full max-w-md gap-4">
          <div className="overflow-hidden rounded-xl border bg-card">
            <div className="relative h-16 bg-foreground">
              <div className="absolute inset-0 opacity-[0.14] [background-image:radial-gradient(var(--background)_1px,transparent_1px)] [background-size:14px_14px]" />
            </div>
            <div className="flex items-end gap-3 px-5 pb-4">
              <Avatar className="-mt-7 size-14 ring-4 ring-card">
                <AvatarFallback className="bg-foreground font-medium text-background text-sm">
                  {getInitials(previewTitle)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 pb-0.5">
                <p className="truncate font-semibold text-base tracking-[-0.03em]">{previewTitle}</p>
                <p className="truncate font-mono text-muted-foreground text-xs">
                  rondevu.org/team/{previewSlug}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 rounded-xl border bg-card p-4">
            <p className="font-medium text-muted-foreground text-xs">{t("team_order_title")}</p>
            <div className="flex flex-wrap items-center gap-2">
              {previewSteps.map((label, idx) => (
                <Fragment key={label}>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[11px]",
                      idx === 0 ? "border-foreground bg-foreground text-background" : "text-muted-foreground"
                    )}>
                    <span>{idx + 1}</span>
                    <span>{label}</span>
                  </span>
                  {idx < previewSteps.length - 1 && <span className="h-px w-3 bg-border" />}
                </Fragment>
              ))}
            </div>
            <p className="text-muted-foreground text-xs">{t("team_onboarding_preview_hint")}</p>
          </div>
        </div>
      </div>
    </OnboardingLayout>
  );
};

export default TeamOnboardingView;
