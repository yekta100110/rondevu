"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { Button } from "@rondevu/ui/components/button";
import { showToast } from "@rondevu/ui/components/toast";
import { ImagePlusIcon, Loader2Icon, Trash2Icon } from "lucide-react";
import { useRef, useState } from "react";

const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function BannerUploader() {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const settingsQuery = trpc.viewer.dashboardHome.getReviewSettings.useQuery();
  const updateMutation = trpc.viewer.dashboardHome.updateReviewSettings.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.viewer.dashboardHome.getReviewSettings.invalidate(),
        utils.viewer.me.get.invalidate(),
      ]);
      showToast(t("settings_updated_successfully"), "success");
    },
    onError: () => {
      showToast(t("error_updating_settings"), "error");
    },
  });

  const bannerUrl = settingsQuery.data?.bannerUrl ?? null;

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    if (file.size > MAX_SIZE_BYTES) {
      showToast(t("banner_upload_too_large"), "error");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload/gallery-photo", {
        method: "POST",
        body: formData,
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        showToast(t("banner_upload_failed"), "error");
        return;
      }
      await updateMutation.mutateAsync({ bannerUrl: json.url });
    } catch {
      showToast(t("banner_upload_failed"), "error");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  return (
    <section className="rounded-xl border border-subtle bg-default p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-base text-emphasis">{t("booking_banner_title")}</h2>
          <p className="mt-1 text-subtle text-sm">{t("booking_banner_description")}</p>
        </div>
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
          />
          <Button
            type="button"
            color="secondary"
            size="sm"
            disabled={uploading || updateMutation.isPending}
            onClick={() => fileInputRef.current?.click()}>
            {uploading ? (
              <Loader2Icon className="mr-1.5 size-4 animate-spin" />
            ) : (
              <ImagePlusIcon className="mr-1.5 size-4" />
            )}
            {bannerUrl ? t("booking_banner_change") : t("booking_banner_upload")}
          </Button>
          {bannerUrl ? (
            <Button
              type="button"
              color="minimal"
              size="sm"
              disabled={uploading || updateMutation.isPending}
              onClick={() => updateMutation.mutate({ bannerUrl: null })}>
              <Trash2Icon className="mr-1.5 size-4" />
              {t("booking_banner_remove")}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-subtle bg-muted">
        {bannerUrl ? (
          <div className="relative aspect-[16/5] w-full overflow-hidden">
            <img
              src={bannerUrl}
              alt={t("booking_banner_title")}
              className="h-full w-full object-cover object-center"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/50 to-transparent"
            />
          </div>
        ) : (
          <div className="flex aspect-[16/5] w-full flex-col items-center justify-center gap-1.5 px-4 text-center">
            <ImagePlusIcon className="size-6 text-subtle" />
            <p className="font-medium text-emphasis text-sm">{t("booking_banner_empty_title")}</p>
            <p className="text-subtle text-xs">{t("booking_banner_hint")}</p>
          </div>
        )}
      </div>
      <p className="mt-2 text-subtle text-xs">{t("booking_banner_hint")}</p>
    </section>
  );
}
