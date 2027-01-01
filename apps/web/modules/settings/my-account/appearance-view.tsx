"use client";

import { CircleAlertIcon, ClockIcon } from "@coss/ui/icons";
import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";
import { SaveBar } from "@rondevu/features/settings/SaveBar";
import { DEFAULT_DARK_BRAND_COLOR, DEFAULT_LIGHT_BRAND_COLOR } from "@rondevu/lib/constants";
import { checkWCAGContrastColor } from "@rondevu/lib/getBrandColours";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useTheme from "@rondevu/lib/hooks/useTheme";
import { validateBookerLayouts } from "@rondevu/lib/validateBookerLayouts";
import {
  BookerLayouts,
  defaultBookerLayoutSettings,
  type userMetadata,
} from "@rondevu/prisma/zod-utils";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import classNames from "@rondevu/ui/classNames";
import { FluidSegmentedControl, triggerHaptic } from "@rondevu/ui/components/fluid";
import { ColorPicker, Form, SettingsToggle } from "@rondevu/ui/components/form";
import { showToast } from "@rondevu/ui/components/toast";
import { revalidateSettingsAppearance } from "app/(use-page-wrapper)/settings/(settings-layout)/my-account/appearance/actions";
import { revalidateHasTeamPlan } from "app/cache/membership";
import { useSession } from "next-auth/react";
import type { CSSProperties } from "react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { BookerLayoutSelector } from "~/settings/components/BookerLayoutSelector";

const SAMPLE_SLOTS = ["09:30", "11:00", "14:00"];

function UnifiedBookingPreviewCard({
  layout,
  brandColor,
  darkBrandColor,
  businessName,
  username,
}: {
  layout: BookerLayouts;
  brandColor: string;
  darkBrandColor: string;
  businessName: string;
  username: string;
}) {
  const [surfaceMode, setSurfaceMode] = useState<"light" | "dark">("light");
  const isDark = surfaceMode === "dark";
  const activeColor = isDark ? darkBrandColor : brandColor;
  const readable = checkWCAGContrastColor(isDark ? "#101010" : "#ffffff", activeColor);
  const onBrand = checkWCAGContrastColor("#ffffff", activeColor) ? "#ffffff" : "#101010";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground text-sm">Canlı randevu önizlemesi</span>
        <FluidSegmentedControl
          id="appearance-preview-mode"
          size="sm"
          value={surfaceMode}
          onChange={(next) => {
            triggerHaptic("selection");
            setSurfaceMode(next as "light" | "dark");
          }}
          options={[
            { value: "light", label: "Açık" },
            { value: "dark", label: "Koyu" },
          ]}
        />
      </div>

      {/* Isolated booking card surface — the ONLY place in admin panel where --brand is applied */}
      <div
        data-testid="appearance-unified-preview"
        className={classNames(
          "overflow-hidden rounded-2xl border shadow-[var(--elev-sm)] transition-colors",
          isDark
            ? "border-white/10 bg-neutral-950 text-neutral-50"
            : "border-neutral-200 bg-white text-neutral-900"
        )}
        style={{ "--brand": activeColor, "--brand-fg": onBrand } as CSSProperties}>
        {/* Brand cover strip */}
        <div
          aria-hidden="true"
          className={classNames(
            "relative h-10 border-b",
            isDark
              ? "border-white/10 bg-[color-mix(in_oklab,var(--brand)_18%,#0a0a0a)]"
              : "border-neutral-200 bg-[color-mix(in_oklab,var(--brand)_14%,#ffffff)]"
          )}>
          <span className="absolute right-3 bottom-2 font-mono text-[10px] opacity-65">
            rondevu.org/{username || "isletme"}
          </span>
        </div>

        <div className="space-y-4 p-4">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate font-semibold text-sm">{businessName || "İşletme Adı"}</p>
              <p
                className={classNames(
                  "mt-0.5 inline-flex items-center gap-1 text-xs tabular-nums",
                  isDark ? "text-neutral-400" : "text-neutral-500"
                )}>
                <ClockIcon className="size-3" />
                Standart Seans · 45 dk
              </p>
            </div>
            <span className="rounded-md bg-[var(--brand)]/15 px-2 py-0.5 font-medium text-[11px] text-[var(--brand)]">
              {layout === BookerLayouts.WEEK_VIEW
                ? "Haftalık"
                : layout === BookerLayouts.COLUMN_VIEW
                  ? "Sütun"
                  : "Aylık"}
            </span>
          </div>

          {/* Layout-aware mini calendar representation */}
          {layout === BookerLayouts.WEEK_VIEW ? (
            <div className="grid grid-cols-5 gap-1">
              {["Pzt", "Sal", "Çar", "Per", "Cum"].map((day, idx) => (
                <div
                  key={day}
                  className={classNames(
                    "space-y-1 rounded-lg border p-1.5 text-center",
                    isDark ? "border-white/10" : "border-neutral-200"
                  )}>
                  <span className="block text-[10px] opacity-60">{day}</span>
                  <span
                    className={classNames(
                      "block h-3 rounded-sm",
                      idx === 2
                        ? "bg-[var(--brand)]"
                        : isDark
                          ? "bg-white/10"
                          : "bg-neutral-100"
                    )}
                  />
                  <span className={classNames("block h-3 rounded-sm", isDark ? "bg-white/10" : "bg-neutral-100")} />
                </div>
              ))}
            </div>
          ) : layout === BookerLayouts.COLUMN_VIEW ? (
            <div className="grid grid-cols-[1fr_1fr] gap-2">
              <div
                className={classNames(
                  "grid grid-cols-4 gap-1 rounded-lg border p-2",
                  isDark ? "border-white/10" : "border-neutral-200"
                )}>
                {Array.from({ length: 8 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={classNames(
                      "h-4 rounded-sm",
                      idx === 5 ? "bg-[var(--brand)]" : isDark ? "bg-white/10" : "bg-neutral-100"
                    )}
                  />
                ))}
              </div>
              <div className="space-y-1">
                {SAMPLE_SLOTS.map((slot, idx) => (
                  <span
                    key={slot}
                    className={classNames(
                      "grid h-6 place-items-center rounded-md border font-mono text-[11px] tabular-nums",
                      idx === 1
                        ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-fg)]"
                        : isDark
                          ? "border-white/15"
                          : "border-neutral-200"
                    )}>
                    {slot}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] tabular-nums">
                {[12, 13, 14, 15, 16, 17, 18].map((d) => (
                  <span
                    key={d}
                    className={classNames(
                      "grid h-6 place-items-center rounded-md font-medium",
                      d === 15
                        ? "bg-[var(--brand)] text-[var(--brand-fg)]"
                        : isDark
                          ? "bg-white/5 text-neutral-300"
                          : "bg-neutral-100 text-neutral-700"
                    )}>
                    {d}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SAMPLE_SLOTS.map((slot, idx) => (
                  <span
                    key={slot}
                    className={classNames(
                      "grid h-7 place-items-center rounded-md border font-mono text-[11px] tabular-nums",
                      idx === 1
                        ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-fg)]"
                        : isDark
                          ? "border-white/15"
                          : "border-neutral-200"
                    )}>
                    {slot}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Single-line live contrast warning directly above CTA when contrast is low */}
          <div className="space-y-1.5">
            {!readable && (
              <p
                role="status"
                className={classNames(
                  "flex items-center gap-1.5 truncate text-[11px] font-medium",
                  isDark ? "text-amber-300" : "text-amber-700"
                )}>
                <CircleAlertIcon className="size-3 shrink-0" aria-hidden="true" />
                <span>Kontrast düşük — daha okunaklı bir ton seçin.</span>
              </p>
            )}
            <span className="grid h-9 place-items-center rounded-lg bg-[var(--brand)] font-medium text-[var(--brand-fg)] text-xs">
              Randevuyu onayla
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

const AppearanceView = ({
  user,
  hasPaidPlan: _hasPaidPlan,
}: {
  user: RouterOutputs["viewer"]["me"]["get"];
  hasPaidPlan: boolean;
}) => {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const session = useSession();
  const isApartOfOrganization = session.data?.user.org?.id;
  const [savedSignal, setSavedSignal] = useState(0);
  const [isCustomBrandColorChecked, setIsCustomBrandColorChecked] = useState(
    user?.brandColor !== DEFAULT_LIGHT_BRAND_COLOR || user?.darkBrandColor !== DEFAULT_DARK_BRAND_COLOR
  );
  useTheme("dark");

  const initialBrandColors = {
    light: user.brandColor ?? DEFAULT_LIGHT_BRAND_COLOR,
    dark: user.darkBrandColor ?? DEFAULT_DARK_BRAND_COLOR,
  };

  const formMethods = useForm({
    defaultValues: {
      metadata: user.metadata as z.infer<typeof userMetadata>,
      brandColor: initialBrandColors.light,
      darkBrandColor: initialBrandColors.dark,
    },
  });

  const {
    formState: { isSubmitting, isDirty },
    reset,
    watch,
  } = formMethods;

  const watchedBrandColor = watch("brandColor");
  const watchedDarkBrandColor = watch("darkBrandColor");
  const watchedLayout =
    watch("metadata.defaultBookerLayouts")?.defaultLayout ?? defaultBookerLayoutSettings.defaultLayout;

  const mutation = trpc.viewer.me.updateProfile.useMutation({
    onSuccess: async (data) => {
      await utils.viewer.me.invalidate();
      revalidateSettingsAppearance();
      revalidateHasTeamPlan();
      showToast(t("settings_updated_successfully"), "success");
      reset({
        metadata: data.metadata as z.infer<typeof userMetadata>,
        brandColor: data.brandColor ?? DEFAULT_LIGHT_BRAND_COLOR,
        darkBrandColor: data.darkBrandColor ?? DEFAULT_DARK_BRAND_COLOR,
      });
      setSavedSignal((s) => s + 1);
    },
    onError: (error) => {
      showToast(error.message || t("error_updating_settings"), "error");
    },
    onSettled: async () => {
      await utils.viewer.me.invalidate();
      revalidateSettingsAppearance();
      revalidateHasTeamPlan();
    },
  });

  const handleSubmit = (values: {
    metadata: z.infer<typeof userMetadata>;
    brandColor: string;
    darkBrandColor: string;
  }) => {
    const layoutError = validateBookerLayouts(values?.metadata?.defaultBookerLayouts || null);
    if (layoutError) {
      showToast(t(layoutError), "error");
      return;
    }
    mutation.mutate({
      metadata: values.metadata,
      brandColor: isCustomBrandColorChecked ? values.brandColor : DEFAULT_LIGHT_BRAND_COLOR,
      darkBrandColor: isCustomBrandColorChecked ? values.darkBrandColor : DEFAULT_DARK_BRAND_COLOR,
    });
  };

  return (
    <SettingsHeader title={t("appearance")} description={t("appearance_description")}>
      {isApartOfOrganization ? null : (
        <Form form={formMethods} id="appearance-settings-form" handleSubmit={handleSubmit}>
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_312px]">
            <div className="min-w-0 space-y-6">
              <BookerLayoutSelector
                isDark={true}
                isOuterBorder={true}
                name="metadata.defaultBookerLayouts"
                title={t("bookerlayout_user_settings_title")}
                description="Randevu sayfanızın varsayılan takvim düzeni."
                isDisabled={isSubmitting || !isDirty}
                isLoading={mutation.isPending}
                user={user}
              />

              <SettingsToggle
                toggleSwitchAtTheEnd={true}
                switchContainerClassName="rounded-xl border-[var(--hairline)] bg-card"
                labelClassName="text-base tracking-[-0.02em]"
                descriptionClassName="text-muted-foreground"
                title={t("custom_brand_colors")}
                description="Yalnızca herkese açık randevu sayfanızda görünür."
                checked={isCustomBrandColorChecked}
                onCheckedChange={(checked) => {
                  setIsCustomBrandColorChecked(checked);
                  if (!checked) {
                    formMethods.setValue("brandColor", DEFAULT_LIGHT_BRAND_COLOR, { shouldDirty: true });
                    formMethods.setValue("darkBrandColor", DEFAULT_DARK_BRAND_COLOR, { shouldDirty: true });
                  }
                }}
                childrenClassName="lg:ml-0">
                <div className="grid gap-5 rounded-b-xl border border-[var(--hairline)] border-t-0 bg-card px-4 py-5 sm:grid-cols-2 sm:px-6">
                  <Controller
                    name="brandColor"
                    control={formMethods.control}
                    render={() => (
                      <div>
                        <p className="text-default mb-2 block font-medium text-sm">
                          {t("light_brand_color")}
                        </p>
                        <ColorPicker
                          defaultValue={watchedBrandColor}
                          resetDefaultValue={DEFAULT_LIGHT_BRAND_COLOR}
                          onChange={(value) => {
                            formMethods.setValue("brandColor", value, { shouldDirty: true });
                          }}
                        />
                      </div>
                    )}
                  />

                  <Controller
                    name="darkBrandColor"
                    control={formMethods.control}
                    render={() => (
                      <div>
                        <p className="text-default mb-2 block font-medium text-sm">
                          {t("dark_brand_color")}
                        </p>
                        <ColorPicker
                          defaultValue={watchedDarkBrandColor}
                          resetDefaultValue={DEFAULT_DARK_BRAND_COLOR}
                          onChange={(value) => {
                            formMethods.setValue("darkBrandColor", value, { shouldDirty: true });
                          }}
                        />
                      </div>
                    )}
                  />
                </div>
              </SettingsToggle>
            </div>

            <aside className="lg:sticky lg:top-20">
              <UnifiedBookingPreviewCard
                layout={watchedLayout}
                brandColor={isCustomBrandColorChecked ? watchedBrandColor : DEFAULT_LIGHT_BRAND_COLOR}
                darkBrandColor={isCustomBrandColorChecked ? watchedDarkBrandColor : DEFAULT_DARK_BRAND_COLOR}
                businessName={user.name || user.username || ""}
                username={user.username || ""}
              />
            </aside>
          </div>

          <SaveBar
            formId="appearance-settings-form"
            isDirty={isDirty}
            isSaving={mutation.isPending}
            savedSignal={savedSignal}
            onDiscard={() => {
              reset();
              setIsCustomBrandColorChecked(
                initialBrandColors.light !== DEFAULT_LIGHT_BRAND_COLOR ||
                  initialBrandColors.dark !== DEFAULT_DARK_BRAND_COLOR
              );
            }}
            saveLabel={t("update")}
          />
        </Form>
      )}
    </SettingsHeader>
  );
};

export default AppearanceView;
