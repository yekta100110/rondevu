"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { GalleryPhoto } from "@rondevu/prisma/zod-utils";
import classNames from "classnames";
import { useEffect, useRef, useState } from "react";
import { PhotoLightbox } from "./PhotoLightbox";

export function ServiceCoverThumbnail({
  photos,
  serviceTitle,
  className,
}: {
  photos?: GalleryPhoto[] | null;
  serviceTitle: string;
  className?: string;
}) {
  const safePhotos = photos?.filter((photo) => Boolean(photo?.url)) ?? [];
  const cover = safePhotos[0];
  const isDataUri = Boolean(cover?.url?.startsWith("data:"));
  const [loaded, setLoaded] = useState(isDataUri);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!cover?.url) return;
    if (cover.url.startsWith("data:") || imgRef.current?.complete) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [cover?.url]);

  if (!cover) return null;

  const extraCount = safePhotos.length - 1;

  return (
    <span
      className={classNames(
        "relative block h-[60px] w-20 shrink-0 overflow-hidden rounded-lg bg-muted ring-1 ring-inset ring-white/10 sm:h-[72px] sm:w-24",
        className
      )}>
      {!loaded && <span className="animate-skeleton absolute inset-0 block" aria-hidden="true" />}
      <img
        ref={imgRef}
        src={cover.url}
        alt={cover.caption || serviceTitle}
        loading={isDataUri ? undefined : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={classNames(
          "h-full w-full object-cover transition-transform duration-300 motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100",
          loaded ? "opacity-100" : "opacity-0"
        )}
      />
      {extraCount > 0 && (
        <span className="tnum pointer-events-none absolute right-1 bottom-1 rounded bg-black/70 px-1.5 py-0.5 font-medium text-[10px] text-white leading-none">
          +{extraCount}
        </span>
      )}
    </span>
  );
}

export function ServicePhotoStrip({
  photos,
  serviceTitle,
  className,
}: {
  photos?: GalleryPhoto[] | null;
  serviceTitle: string;
  className?: string;
}) {
  const { t } = useLocale();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const safePhotos = photos?.filter((photo) => Boolean(photo?.url)) ?? [];

  if (safePhotos.length === 0) return null;

  return (
    <div className={classNames("min-w-0", className)} data-testid="service-photo-strip">
      <div
        className={classNames(
          "grid gap-2",
          safePhotos.length === 1 ? "grid-cols-1" : safePhotos.length === 2 ? "grid-cols-2" : "grid-cols-3"
        )}>
        {safePhotos.map((photo, idx) => (
          <button
            key={photo.id}
            type="button"
            onClick={() => setLightboxIndex(idx)}
            aria-label={t("gallery_open_photo", { index: idx + 1 })}
            className="group relative aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted ring-1 ring-inset ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]">
            <img
              src={photo.url}
              alt={photo.caption || `${serviceTitle} — ${idx + 1}`}
              loading={photo.url.startsWith("data:") ? undefined : "lazy"}
              decoding="async"
              className="h-full w-full object-cover transition-transform duration-300 motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100"
            />
          </button>
        ))}
      </div>
      <PhotoLightbox
        photos={safePhotos}
        activeIndex={lightboxIndex}
        onChangeIndex={setLightboxIndex}
        title={serviceTitle}
      />
    </div>
  );
}
