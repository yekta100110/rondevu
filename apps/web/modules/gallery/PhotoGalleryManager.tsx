"use client";

import { LoaderIcon, PlusIcon, XIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { GalleryPhoto } from "@rondevu/prisma/zod-utils";
import classNames from "classnames";
import { type ChangeEvent, type DragEvent, useId, useRef, useState } from "react";
import { toast } from "sonner";

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

type PhotoGalleryManagerProps = {
  photos: GalleryPhoto[];
  maxPhotos: number;
  variant: "business" | "service";
  onChange: (next: GalleryPhoto[]) => void;
  disabled?: boolean;
  className?: string;
};

export function PhotoGalleryManager({
  photos,
  maxPhotos,
  variant,
  onChange,
  disabled = false,
  className,
}: PhotoGalleryManagerProps) {
  const { t } = useLocale();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const remainingSlots = Math.max(0, maxPhotos - photos.length);
  const isUploading = uploadingCount > 0;

  const titleKey = variant === "business" ? "business_gallery_empty_title" : "service_gallery_empty_title";
  const helperKey = variant === "business" ? "business_gallery_empty_helper" : "service_gallery_empty_helper";

  const uploadFiles = async (fileList: FileList | File[]) => {
    if (disabled) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const slotsLeft = Math.max(0, maxPhotos - photos.length);
    if (slotsLeft === 0) {
      toast.error(t("gallery_max_limit_reached", { max: maxPhotos }));
      return;
    }

    const candidates = files.slice(0, slotsLeft);
    if (files.length > slotsLeft) {
      toast.info(t("gallery_max_limit_trimmed", { max: maxPhotos }));
    }

    const validFiles: File[] = [];
    for (const file of candidates) {
      if (file.size > MAX_FILE_SIZE_BYTES) {
        toast.error(t("gallery_error_file_too_large"));
        continue;
      }
      if (file.type && !ACCEPTED_TYPES.has(file.type.toLowerCase())) {
        toast.error(t("gallery_error_unsupported_format"));
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setUploadingCount((prev) => prev + validFiles.length);
    const uploaded: GalleryPhoto[] = [];

    for (const file of validFiles) {
      try {
        const body = new FormData();
        body.append("file", file);
        const response = await fetch("/api/upload/gallery-photo", {
          method: "POST",
          body,
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          if (payload?.error === "file_too_large") {
            toast.error(t("gallery_error_file_too_large"));
          } else if (payload?.error === "unsupported_format") {
            toast.error(t("gallery_error_unsupported_format"));
          } else {
            toast.error(t("gallery_error_upload_failed"));
          }
          continue;
        }
        const data = (await response.json()) as GalleryPhoto;
        if (data?.id && data?.url) {
          uploaded.push({ id: data.id, url: data.url });
        }
      } catch {
        toast.error(t("gallery_error_upload_failed"));
      } finally {
        setUploadingCount((prev) => Math.max(0, prev - 1));
      }
    }

    if (uploaded.length > 0) {
      onChange([...photos, ...uploaded].slice(0, maxPhotos));
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      void uploadFiles(event.target.files);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled || remainingSlots === 0) return;
    if (event.dataTransfer.files?.length) {
      void uploadFiles(event.dataTransfer.files);
    }
  };

  const handleRemove = (index: number) => {
    if (disabled) return;
    const previousPhotos = photos;
    const nextPhotos = photos.filter((_, idx) => idx !== index);
    onChange(nextPhotos);

    toast(t("gallery_photo_removed"), {
      action: {
        label: t("gallery_undo"),
        onClick: () => {
          onChange(previousPhotos);
        },
      },
    });
  };

  const triggerPicker = () => {
    if (disabled || isUploading || remainingSlots === 0) return;
    fileInputRef.current?.click();
  };

  return (
    <div
      className={classNames("min-w-0", className)}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && remainingSlots > 0) setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}>
      <input
        ref={fileInputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={remainingSlots > 1}
        disabled={disabled || isUploading || remainingSlots === 0}
        onChange={handleFileChange}
        className="sr-only"
      />

      {photos.length === 0 && !isUploading ? (
        <div
          className={classNames(
            "flex flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-white/[0.02] px-6 py-8 text-center transition-colors hover:border-white/25 hover:bg-white/[0.04]",
            isDragging && "border-white/35 bg-white/[0.06]"
          )}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-6 text-muted-foreground">
            <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
            <circle cx="12" cy="13" r="3" />
          </svg>
          <p className="mt-3 font-medium text-foreground text-sm">{t(titleKey)}</p>
          <p className="mt-1 max-w-md text-muted-foreground text-xs">{t(helperKey)}</p>
          <button
            type="button"
            onClick={triggerPicker}
            disabled={disabled}
            className="tactile mt-4 inline-flex items-center justify-center rounded-lg border border-border bg-transparent px-3.5 py-2 font-medium text-foreground text-xs transition-colors hover:bg-accent disabled:opacity-50">
            {t("gallery_select_photo")}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {photos.map((photo, index) => (
            <div
              key={photo.id}
              className="group relative aspect-[4/3] overflow-hidden rounded-xl bg-muted ring-1 ring-inset ring-white/10">
              <img
                src={photo.url}
                alt={photo.caption || t("gallery_photo_alt", { index: index + 1 })}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
              {index === 0 && (
                <span className="material-thin type-micro pointer-events-none absolute top-2 left-2 rounded-full border border-white/15 px-2 py-0.5 font-medium text-white">
                  {t("gallery_cover_badge")}
                </span>
              )}
              <button
                type="button"
                onClick={() => handleRemove(index)}
                disabled={disabled}
                aria-label={t("gallery_remove_photo")}
                className="tactile absolute top-2 right-2 inline-flex size-7 items-center justify-center rounded-full bg-black/70 text-white opacity-100 transition-opacity hover:bg-black/85 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
                <XIcon className="size-3.5" />
              </button>
            </div>
          ))}

          {Array.from({ length: uploadingCount }).map((_, idx) => (
            <div
              key={`uploading-${idx}`}
              className="animate-skeleton flex aspect-[4/3] items-center justify-center rounded-xl bg-muted ring-1 ring-inset ring-white/10">
              <LoaderIcon className="size-5 animate-spin text-muted-foreground" />
            </div>
          ))}

          {photos.length + uploadingCount < maxPhotos && (
            <button
              type="button"
              onClick={triggerPicker}
              disabled={disabled || isUploading}
              className={classNames(
                "tactile flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/15 bg-white/[0.02] text-muted-foreground transition-colors hover:border-white/25 hover:bg-white/[0.04] hover:text-foreground disabled:opacity-50",
                isDragging && "border-white/35 bg-white/[0.06]"
              )}>
              <PlusIcon className="size-5" />
              <span className="font-medium text-xs">{t("gallery_add_more")}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
