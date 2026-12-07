"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { GalleryPhoto } from "@rondevu/prisma/zod-utils";
import classNames from "classnames";
import { useCallback, useEffect, useRef, useState } from "react";
import { PhotoLightbox } from "./PhotoLightbox";

type BusinessPhotoShowcaseProps = {
  photos?: GalleryPhoto[] | null;
  businessName?: string | null;
  className?: string;
};

function ShowcaseImage({ photo, alt, className }: { photo: GalleryPhoto; alt: string; className?: string }) {
  const isDataUri = photo.url.startsWith("data:");
  const [loaded, setLoaded] = useState(isDataUri);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (photo.url.startsWith("data:") || imgRef.current?.complete) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [photo.url]);

  return (
    <div className={classNames("relative h-full w-full overflow-hidden bg-muted", className)}>
      {!loaded && <div className="animate-skeleton absolute inset-0" aria-hidden="true" />}
      <img
        ref={imgRef}
        src={photo.url}
        alt={alt}
        loading={isDataUri ? undefined : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={classNames(
          "h-full w-full object-cover transition-transform duration-300 motion-reduce:transition-none group-hover:scale-[1.03] motion-reduce:group-hover:scale-100",
          loaded ? "opacity-100" : "opacity-0"
        )}
      />
    </div>
  );
}

export function BusinessPhotoShowcase({ photos, businessName, className }: BusinessPhotoShowcaseProps) {
  const { t } = useLocale();
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [mobileIndex, setMobileIndex] = useState(0);
  const carouselRef = useRef<HTMLDivElement>(null);

  const safePhotos = photos?.filter((photo) => Boolean(photo?.url)) ?? [];

  const handleMobileScroll = useCallback(() => {
    const container = carouselRef.current;
    if (!container || safePhotos.length <= 1) return;
    const itemWidth = container.clientWidth * 0.84 + 10;
    const nextIdx = Math.round(container.scrollLeft / Math.max(1, itemWidth));
    setMobileIndex(Math.min(Math.max(nextIdx, 0), safePhotos.length - 1));
  }, [safePhotos.length]);

  if (safePhotos.length === 0) {
    return null;
  }

  const count = safePhotos.length;
  const visibleDesktop = safePhotos.slice(0, 5);
  const overflowCount = Math.max(0, count - 5);

  const getAlt = (photo: GalleryPhoto, index: number) =>
    photo.caption ||
    (businessName
      ? `${businessName} — ${t("gallery_photo_alt", { index: index + 1 })}`
      : t("gallery_photo_alt", { index: index + 1 }));

  const tileBaseClass =
    "group relative block h-full w-full overflow-hidden rounded-xl bg-muted ring-1 ring-inset ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]";

  return (
    <section
      aria-label={t("business_gallery_title")}
      data-testid="business-photo-showcase"
      className={classNames("min-w-0", className)}>
      {/* Desktop dynamic bento grid (>= 768px) */}
      <div className="hidden rounded-2xl border border-border bg-card p-3 shadow-[var(--elev-sm)] md:block">
        {count === 1 ? (
          <div className="grid grid-cols-1">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className={classNames(tileBaseClass, "aspect-[21/9] max-h-[280px]")}>
              <ShowcaseImage photo={visibleDesktop[0]} alt={getAlt(visibleDesktop[0], 0)} />
            </button>
          </div>
        ) : count === 2 ? (
          <div className="grid grid-cols-2 gap-2.5">
            {visibleDesktop.map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className={classNames(tileBaseClass, "aspect-[16/10]")}>
                <ShowcaseImage photo={photo} alt={getAlt(photo, idx)} />
              </button>
            ))}
          </div>
        ) : count === 3 ? (
          <div className="grid h-[296px] grid-cols-3 grid-rows-2 gap-2.5">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className={classNames(tileBaseClass, "col-span-2 row-span-2")}>
              <ShowcaseImage photo={visibleDesktop[0]} alt={getAlt(visibleDesktop[0], 0)} />
            </button>
            {visibleDesktop.slice(1, 3).map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightboxIndex(idx + 1)}
                className={tileBaseClass}>
                <ShowcaseImage photo={photo} alt={getAlt(photo, idx + 1)} />
              </button>
            ))}
          </div>
        ) : count === 4 ? (
          <div className="grid h-[296px] grid-cols-4 grid-rows-2 gap-2.5">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className={classNames(tileBaseClass, "col-span-2 row-span-2")}>
              <ShowcaseImage photo={visibleDesktop[0]} alt={getAlt(visibleDesktop[0], 0)} />
            </button>
            <button
              type="button"
              onClick={() => setLightboxIndex(1)}
              className={classNames(tileBaseClass, "col-span-2")}>
              <ShowcaseImage photo={visibleDesktop[1]} alt={getAlt(visibleDesktop[1], 1)} />
            </button>
            {visibleDesktop.slice(2, 4).map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setLightboxIndex(idx + 2)}
                className={classNames(tileBaseClass, "col-span-1")}>
                <ShowcaseImage photo={photo} alt={getAlt(photo, idx + 2)} />
              </button>
            ))}
          </div>
        ) : (
          <div className="grid h-[296px] grid-cols-4 grid-rows-2 gap-2.5">
            <button
              type="button"
              onClick={() => setLightboxIndex(0)}
              className={classNames(tileBaseClass, "col-span-2 row-span-2")}>
              <ShowcaseImage photo={visibleDesktop[0]} alt={getAlt(visibleDesktop[0], 0)} />
            </button>
            {visibleDesktop.slice(1, 5).map((photo, idx) => {
              const photoIndex = idx + 1;
              const isLastWithOverflow = idx === 3 && overflowCount > 0;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setLightboxIndex(photoIndex)}
                  className={classNames(tileBaseClass, "col-span-1")}>
                  <ShowcaseImage photo={photo} alt={getAlt(photo, photoIndex)} />
                  {isLastWithOverflow && (
                    <span className="material-thin type-micro tnum pointer-events-none absolute right-2 bottom-2 rounded-full border border-white/15 px-2.5 py-1 font-medium text-white">
                      {t("gallery_more_photos", { count: overflowCount })}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Mobile horizontal snap carousel (< 768px) */}
      <div className="relative md:hidden">
        <div
          ref={carouselRef}
          onScroll={handleMobileScroll}
          className="no-scrollbar -mx-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-1">
          {safePhotos.map((photo, idx) => (
            <button
              key={photo.id}
              type="button"
              onClick={() => setLightboxIndex(idx)}
              className={classNames(
                "group relative aspect-[16/10] shrink-0 snap-start overflow-hidden rounded-xl bg-muted ring-1 ring-inset ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]",
                count === 1 ? "w-full" : "w-[84%]"
              )}>
              <ShowcaseImage photo={photo} alt={getAlt(photo, idx)} />
            </button>
          ))}
        </div>
        {count > 1 && (
          <span
            aria-hidden="true"
            className="material-thin type-micro tnum pointer-events-none absolute right-3 bottom-2.5 rounded-full border border-white/15 px-2 py-0.5 text-white">
            {mobileIndex + 1} / {count}
          </span>
        )}
      </div>

      <PhotoLightbox
        photos={safePhotos}
        activeIndex={lightboxIndex}
        onChangeIndex={setLightboxIndex}
        title={businessName ?? undefined}
      />
    </section>
  );
}
