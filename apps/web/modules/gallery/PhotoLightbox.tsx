"use client";

import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import type { GalleryPhoto } from "@rondevu/prisma/zod-utils";
import { REDUCED_TRANSITION, SPRINGS, useAccessibilityPrefs } from "@rondevu/ui/components/fluid";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { useCallback, useEffect } from "react";
import { createPortal } from "react-dom";

type PhotoLightboxProps = {
  photos: GalleryPhoto[];
  activeIndex: number | null;
  onChangeIndex: (index: number | null) => void;
  title?: string;
};

export function PhotoLightbox({ photos, activeIndex, onChangeIndex, title }: PhotoLightboxProps) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const isOpen = activeIndex !== null && photos.length > 0 && activeIndex >= 0 && activeIndex < photos.length;
  const currentIndex = isOpen ? activeIndex : 0;
  const currentPhoto = photos[currentIndex];

  const close = useCallback(() => onChangeIndex(null), [onChangeIndex]);

  const goPrev = useCallback(() => {
    if (photos.length <= 1) return;
    onChangeIndex((currentIndex - 1 + photos.length) % photos.length);
  }, [currentIndex, onChangeIndex, photos.length]);

  const goNext = useCallback(() => {
    if (photos.length <= 1) return;
    onChangeIndex((currentIndex + 1) % photos.length);
  }, [currentIndex, onChangeIndex, photos.length]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [close, goNext, goPrev, isOpen]);

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 500) {
      close();
      return;
    }
    if (photos.length > 1) {
      if (info.offset.x < -60 || info.velocity.x < -400) {
        goNext();
      } else if (info.offset.x > 60 || info.velocity.x > 400) {
        goPrev();
      }
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && currentPhoto ? (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={title ? `${title} — ${t("gallery_lightbox_title")}` : t("gallery_lightbox_title")}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[var(--scrim,rgba(0,0,0,0.82))] backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={reducedMotion ? REDUCED_TRANSITION : { duration: 0.18 }}
          onClick={close}>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              close();
            }}
            aria-label={t("close")}
            className="material-thin tactile fixed top-4 right-4 z-10 inline-flex size-10 items-center justify-center rounded-full border border-white/15 text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            <XIcon className="size-5" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  goPrev();
                }}
                aria-label={t("gallery_prev_photo")}
                className="material-thin tactile fixed left-4 z-10 hidden size-11 items-center justify-center rounded-full border border-white/15 text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:inline-flex">
                <ChevronLeftIcon className="size-5" />
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  goNext();
                }}
                aria-label={t("gallery_next_photo")}
                className="material-thin tactile fixed right-4 z-10 hidden size-11 items-center justify-center rounded-full border border-white/15 text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 sm:inline-flex">
                <ChevronRightIcon className="size-5" />
              </button>
            </>
          )}

          <motion.div
            key={currentPhoto.id}
            drag={!reducedMotion}
            dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
            dragElastic={0.45}
            onDragEnd={handleDragEnd}
            onClick={(event) => event.stopPropagation()}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
            transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
            className="relative flex max-h-[82dvh] max-w-[92vw] items-center justify-center touch-none select-none sm:max-w-[84vw]">
            <img
              src={currentPhoto.url}
              alt={currentPhoto.caption || title || t("gallery_photo_alt", { index: currentIndex + 1 })}
              decoding="async"
              draggable={false}
              className="max-h-[82dvh] max-w-full rounded-2xl object-contain shadow-2xl ring-1 ring-inset ring-white/15"
            />
          </motion.div>

          <div
            onClick={(event) => event.stopPropagation()}
            className="fixed right-0 bottom-5 left-0 flex flex-col items-center gap-2 px-4 text-center">
            {currentPhoto.caption ? (
              <p className="material-thin max-w-xl rounded-full px-3.5 py-1 text-white text-xs sm:text-sm">
                {currentPhoto.caption}
              </p>
            ) : null}
            <span className="material-thin type-micro tnum rounded-full border border-white/10 px-2.5 py-0.5 text-white/90">
              {currentIndex + 1} / {photos.length}
            </span>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
