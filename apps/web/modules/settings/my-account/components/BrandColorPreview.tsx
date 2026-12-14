"use client";

import { checkWCAGContrastColor } from "@rondevu/lib/getBrandColours";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import type { CSSProperties } from "react";

const SAMPLE_SLOTS = ["10:00", "10:30", "11:00"];

const PreviewSurface = ({ color, dark }: { color: string; dark?: boolean }) => {
  const { t } = useLocale();
  // White text on the brand fill is what the booking page renders, so a light brand colour becomes unreadable.
  const readable = checkWCAGContrastColor(dark ? "#101010" : "#ffffff", color);
  const onBrand = checkWCAGContrastColor("#ffffff", color) ? "#ffffff" : "#101010";

  return (
    <div
      className={classNames(
        "overflow-hidden rounded-lg border",
        dark
          ? "border-white/10 bg-neutral-950 text-neutral-50"
          : "border-neutral-200 bg-white text-neutral-900"
      )}
      style={{ "--brand": color, "--brand-fg": onBrand } as CSSProperties}>
      <div
        aria-hidden="true"
        className={classNames(
          "relative h-8 border-b",
          dark
            ? "border-white/10 bg-[color-mix(in_oklab,var(--brand)_14%,#0a0a0a)]"
            : "border-neutral-200 bg-[color-mix(in_oklab,var(--brand)_14%,#ffffff)]"
        )}>
        <div
          className={classNames(
            "absolute inset-0 opacity-[0.08] [background-size:12px_12px]",
            dark
              ? "[background-image:radial-gradient(#ffffff_1px,transparent_1px)]"
              : "[background-image:radial-gradient(#171717_1px,transparent_1px)]"
          )}
        />
      </div>
      <div className="grid gap-3 p-3">
        <div className="flex items-center justify-between">
          <span className="font-medium text-xs">{t("set_brand_preview_title")}</span>
          <span
            className={classNames("font-mono text-[11px]", dark ? "text-neutral-400" : "text-neutral-500")}>
            {dark ? t("dark") : t("light")}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {SAMPLE_SLOTS.map((slot, index) => (
            <span
              key={slot}
              className={classNames(
                "grid h-8 place-items-center rounded-md border font-mono text-xs tabular-nums",
                index === 1
                  ? "border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-fg)]"
                  : dark
                    ? "border-white/15"
                    : "border-neutral-200"
              )}>
              {slot}
            </span>
          ))}
        </div>
        <span className="grid h-8 place-items-center rounded-md bg-[var(--brand)] font-medium text-[var(--brand-fg)] text-xs">
          {t("set_brand_preview_cta")}
        </span>
        <span
          className={classNames(
            "flex items-center gap-1.5 font-mono text-[11px]",
            dark ? "text-neutral-400" : "text-neutral-500"
          )}>
          <span
            className={classNames(
              "size-1.5 rounded-full",
              readable ? "bg-current" : "border border-current bg-transparent"
            )}
          />
          {readable ? t("set_brand_contrast_ok") : t("set_brand_contrast_low")}
        </span>
      </div>
    </div>
  );
};

export const BrandColorPreview = ({
  brandColor,
  darkBrandColor,
}: {
  brandColor: string;
  darkBrandColor: string;
}) => {
  const { t } = useLocale();

  return (
    <div className="grid content-start gap-2">
      <p className="font-medium text-sm">{t("set_brand_preview_label")}</p>
      <PreviewSurface color={brandColor} />
      <PreviewSurface color={darkBrandColor} dark />
    </div>
  );
};
