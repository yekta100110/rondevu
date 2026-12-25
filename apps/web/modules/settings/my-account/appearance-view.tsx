"use client";

import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";
import SectionBottomActions from "@rondevu/features/settings/SectionBottomActions";
import { DEFAULT_DARK_BRAND_COLOR, DEFAULT_LIGHT_BRAND_COLOR } from "@rondevu/lib/constants";
import { checkWCAGContrastColor } from "@rondevu/lib/getBrandColours";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import useTheme from "@rondevu/lib/hooks/useTheme";
import { validateBookerLayouts } from "@rondevu/lib/validateBookerLayouts";
import type { userMetadata } from "@rondevu/prisma/zod-utils";
import type { RouterOutputs } from "@rondevu/trpc/react";
import { trpc } from "@rondevu/trpc/react";
import { Alert } from "@rondevu/ui/components/alert";
import { Button } from "@rondevu/ui/components/button";
import { ColorPicker, Form, SettingsToggle } from "@rondevu/ui/components/form";
import { showToast } from "@rondevu/ui/components/toast";
import { revalidateSettingsAppearance } from "app/(use-page-wrapper)/settings/(settings-layout)/my-account/appearance/actions";
import { revalidateHasTeamPlan } from "app/cache/membership";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { BookerLayoutSelector } from "~/settings/components/BookerLayoutSelector";
import { BrandColorPreview } from "~/settings/my-account/components/BrandColorPreview";

const AppearanceView = ({
  user,
  // White-label (hiding rOndevu branding) is not sold, so the toggle is not rendered.
  hasPaidPlan: _hasPaidPlan,
}: {
  user: RouterOutputs["viewer"]["me"]["get"];
  hasPaidPlan: boolean;
}) => {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const session = useSession();
  const isApartOfOrganization = session.data?.user.org?.id;
  const [darkModeError, setDarkModeError] = useState(false);
  const [lightModeError, setLightModeError] = useState(false);
  const [isCustomBrandColorChecked, setIsCustomBranColorChecked] = useState(
    user?.brandColor !== DEFAULT_LIGHT_BRAND_COLOR || user?.darkBrandColor !== DEFAULT_DARK_BRAND_COLOR
  );
  useTheme("dark");

  const bookerLayoutFormMethods = useForm({
    defaultValues: {
      metadata: user.metadata as z.infer<typeof userMetadata>,
    },
  });

  const {
    formState: { isSubmitting: isBookerLayoutFormSubmitting, isDirty: isBookerLayoutFormDirty },
    reset: resetBookerLayoutThemeReset,
  } = bookerLayoutFormMethods;

  const DEFAULT_BRAND_COLOURS = {
    light: user.brandColor ?? DEFAULT_LIGHT_BRAND_COLOR,
    dark: user.darkBrandColor ?? DEFAULT_DARK_BRAND_COLOR,
  };

  const brandColorsFormMethods = useForm({
    defaultValues: {
      brandColor: DEFAULT_BRAND_COLOURS.light,
      darkBrandColor: DEFAULT_BRAND_COLOURS.dark,
    },
  });

  const {
    formState: { isSubmitting: isBrandColorsFormSubmitting, isDirty: isBrandColorsFormDirty },
    reset: resetBrandColorsThemeReset,
  } = brandColorsFormMethods;

  const watchedBrandColor = brandColorsFormMethods.watch("brandColor");
  const watchedDarkBrandColor = brandColorsFormMethods.watch("darkBrandColor");

  const selectedThemeIsDark = true;

  const mutation = trpc.viewer.me.updateProfile.useMutation({
    onSuccess: async (data) => {
      await utils.viewer.me.invalidate();
      revalidateSettingsAppearance();
      revalidateHasTeamPlan();
      showToast(t("settings_updated_successfully"), "success");
      resetBrandColorsThemeReset({ brandColor: data.brandColor, darkBrandColor: data.darkBrandColor });
      resetBookerLayoutThemeReset({ metadata: data.metadata });
    },
    onError: (error) => {
      if (error.message) {
        showToast(error.message, "error");
      } else {
        showToast(t("error_updating_settings"), "error");
      }
    },
    onSettled: async () => {
      await utils.viewer.me.invalidate();
      revalidateSettingsAppearance();
      revalidateHasTeamPlan();
    },
  });

  return (
    <SettingsHeader title={t("appearance")} description={t("appearance_description")}>
      {isApartOfOrganization ? null : (
        <>
          <Form
            form={bookerLayoutFormMethods}
            handleSubmit={(values) => {
              const layoutError = validateBookerLayouts(values?.metadata?.defaultBookerLayouts || null);
              if (layoutError) {
                showToast(t(layoutError), "error");
                return;
              } else {
                mutation.mutate(values);
              }
            }}>
            <BookerLayoutSelector
              isDark={selectedThemeIsDark}
              name="metadata.defaultBookerLayouts"
              title={t("bookerlayout_user_settings_title")}
              description={t("bookerlayout_user_settings_description")}
              isDisabled={isBookerLayoutFormSubmitting || !isBookerLayoutFormDirty}
              isLoading={mutation.isPending}
              user={user}
            />
          </Form>

          <Form
            form={brandColorsFormMethods}
            handleSubmit={(values) => {
              mutation.mutate(values);
            }}>
            <div className="mt-8">
              <p className="type-footnote mb-3 rounded-xl border border-[var(--hairline)] bg-muted/30 px-3.5 py-2.5 text-muted-foreground">
                {t("appearance_brand_color_isolation_note")}
              </p>
              <SettingsToggle
                toggleSwitchAtTheEnd={true}
                switchContainerClassName="rounded-xl bg-default"
                labelClassName="text-base tracking-[-0.02em]"
                descriptionClassName="text-muted-foreground"
                title={t("custom_brand_colors")}
                description={t("customize_your_brand_colors")}
                checked={isCustomBrandColorChecked}
                onCheckedChange={(checked) => {
                  setIsCustomBranColorChecked(checked);
                  if (!checked) {
                    mutation.mutate({
                      brandColor: DEFAULT_LIGHT_BRAND_COLOR,
                      darkBrandColor: DEFAULT_DARK_BRAND_COLOR,
                    });
                  }
                }}
                childrenClassName="lg:ml-0">
                <div className="grid gap-6 rounded-b-xl border border-subtle border-t-0 bg-default px-4 py-6 sm:px-6 md:grid-cols-[minmax(0,1fr)_16rem]">
                  <div className="flex flex-col gap-6">
                    <p className="text-muted-foreground text-sm">{t("set_brand_color_hint")}</p>
                    <Controller
                      name="brandColor"
                      control={brandColorsFormMethods.control}
                      defaultValue={DEFAULT_BRAND_COLOURS.light}
                      render={() => (
                        <div>
                          <p className="text-default mb-2 block text-sm font-medium">
                            {t("light_brand_color")}
                          </p>
                          <ColorPicker
                            defaultValue={DEFAULT_BRAND_COLOURS.light}
                            resetDefaultValue={DEFAULT_LIGHT_BRAND_COLOR}
                            onChange={(value) => {
                              if (checkWCAGContrastColor("#ffffff", value)) {
                                setLightModeError(false);
                              } else {
                                setLightModeError(true);
                              }
                              brandColorsFormMethods.setValue("brandColor", value, { shouldDirty: true });
                            }}
                          />
                          {lightModeError ? (
                            <div className="mt-4">
                              <Alert severity="warning" message={t("light_theme_contrast_error")} />
                            </div>
                          ) : null}
                        </div>
                      )}
                    />

                    <Controller
                      name="darkBrandColor"
                      control={brandColorsFormMethods.control}
                      defaultValue={DEFAULT_BRAND_COLOURS.dark}
                      render={() => (
                        <div className="mt-6 sm:mt-0">
                          <p className="text-default mb-2 block text-sm font-medium">
                            {t("dark_brand_color")}
                          </p>
                          <ColorPicker
                            defaultValue={DEFAULT_BRAND_COLOURS.dark}
                            resetDefaultValue={DEFAULT_DARK_BRAND_COLOR}
                            onChange={(value) => {
                              if (checkWCAGContrastColor("#101010", value)) {
                                setDarkModeError(false);
                              } else {
                                setDarkModeError(true);
                              }
                              brandColorsFormMethods.setValue("darkBrandColor", value, { shouldDirty: true });
                            }}
                          />
                          {darkModeError ? (
                            <div className="mt-4">
                              <Alert severity="warning" message={t("dark_theme_contrast_error")} />
                            </div>
                          ) : null}
                        </div>
                      )}
                    />
                  </div>
                  <BrandColorPreview brandColor={watchedBrandColor} darkBrandColor={watchedDarkBrandColor} />
                </div>
                <SectionBottomActions align="end" sticky={false} onReset={() => resetBrandColorsThemeReset()}>
                  <Button
                    loading={mutation.isPending}
                    disabled={isBrandColorsFormSubmitting || !isBrandColorsFormDirty}
                    color="primary"
                    type="submit">
                    {t("update")}
                  </Button>
                </SectionBottomActions>
              </SettingsToggle>
            </div>
          </Form>
        </>
      )}
    </SettingsHeader>
  );
};

export default AppearanceView;
