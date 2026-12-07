"use client";

import { Button } from "@coss/ui/components/button";
import { UploadIcon } from "@coss/ui/icons";
import { cn } from "@coss/ui/lib/utils";
import { DEFAULT_AVATARS, getDefaultAvatarUrl, isDefaultAvatarUrl } from "@rondevu/lib/defaultAvatars";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { triggerHaptic } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useRef } from "react";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function fileToNormalizedDataUrl(file: File): Promise<string> {
  if (file.type === "image/png" || file.type === "image/jpeg") {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("read_failed"));
      reader.readAsDataURL(file);
    });
  }
  // Convert WebP to PNG via canvas so updateProfile accepts it cleanly.
  const bitmap = await createImageBitmap(file);
  const size = Math.min(512, Math.max(bitmap.width, bitmap.height));
  const scale = size / Math.max(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_unavailable");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/png");
}

export function AvatarPicker({
  value,
  onChange,
  seed,
  label,
  hint,
  className,
}: {
  value: string | null | undefined;
  onChange: (nextUrl: string) => void;
  seed?: string | number | null;
  label?: string;
  hint?: string;
  className?: string;
}) {
  const { t } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);

  const fallbackUrl = getDefaultAvatarUrl(seed);
  const activeUrl = value || fallbackUrl;
  const hasCustomPhoto = Boolean(value && !isDefaultAvatarUrl(value));

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ACCEPTED_TYPES.has(file.type)) {
      showToast(t("avatar_picker_invalid_type"), "error");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast(t("avatar_picker_file_too_large"), "error");
      return;
    }

    try {
      const dataUrl = await fileToNormalizedDataUrl(file);
      if (dataUrl) {
        triggerHaptic("selection");
        onChange(dataUrl);
      }
    } catch {
      showToast(t("something_went_wrong"), "error");
    }
  };

  return (
    <div className={cn("grid gap-4", className)} data-testid="avatar-picker">
      <div className="flex items-center gap-4">
        <img
          src={activeUrl}
          alt={label ?? t("profile_picture")}
          data-testid="avatar-picker-preview"
          className="size-[72px] shrink-0 rounded-full bg-card object-cover ring-1 ring-border"
        />
        <div className="min-w-0 flex-1 space-y-2">
          {label !== "" && (
            <p className="font-medium text-[14px] text-foreground leading-tight">
              {label ?? t("profile_picture")}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileSelected(e)}
              className="sr-only"
              aria-label={t("avatar_picker_upload")}
            />
            <Button type="button" variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
              <UploadIcon className="size-3.5" aria-hidden="true" />
              {t("avatar_picker_upload")}
            </Button>
            {hasCustomPhoto && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  triggerHaptic("selection");
                  onChange(fallbackUrl);
                }}>
                {t("remove")}
              </Button>
            )}
          </div>
          {hint && <p className="text-[12px] text-muted-foreground leading-[1.4]">{hint}</p>}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-[12px] text-muted-foreground">{t("avatar_picker_choose_preset")}</p>
        <div
          role="radiogroup"
          aria-label={t("avatar_picker_choose_preset")}
          className="grid max-w-[320px] grid-cols-6 gap-2.5">
          {DEFAULT_AVATARS.map((preset) => {
            const isSelected = activeUrl === preset.url || activeUrl.endsWith(preset.url);
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={t(preset.labelKey)}
                data-testid={`avatar-preset-${preset.id}`}
                onClick={() => {
                  triggerHaptic("selection");
                  onChange(preset.url);
                }}
                className={cn(
                  "tactile size-11 overflow-hidden rounded-full bg-card transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-card",
                  isSelected
                    ? "scale-[1.04] ring-2 ring-foreground ring-offset-2 ring-offset-card"
                    : "ring-1 ring-border/70 opacity-85 hover:opacity-100"
                )}>
                <img src={preset.url} alt={t(preset.labelKey)} className="size-full object-cover" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
