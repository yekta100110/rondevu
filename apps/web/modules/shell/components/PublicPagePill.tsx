"use client";

import { ArrowUpRightIcon, CheckIcon, CopyIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { Tooltip } from "@rondevu/ui/components/tooltip";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";

function formatShortUrl(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export function PublicPagePill({ url, collapsed }: { url: string; collapsed: boolean }) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  if (!url) return null;

  const shortUrl = formatShortUrl(url);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    triggerHaptic("success");
    showToast(t("link_copied"), "success");
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setCopied(false), 1600);
  };

  if (collapsed) {
    return (
      <Tooltip side="right" sideOffset={10} content={`${shortUrl} — ${t("copy_public_page_link")}`}>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={t("copy_public_page_link")}
          className={classNames(
            "sidebar-workspace-card tactile mx-auto flex size-9 items-center justify-center rounded-[10px] text-muted-foreground transition-colors touch-manipulation active:scale-95",
            "bg-foreground/[0.035] ring-1 ring-black/[0.06] hover:bg-foreground/[0.06] hover:text-foreground",
            "dark:bg-white/[0.035] dark:ring-white/[0.07] dark:hover:bg-white/[0.07]",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar"
          )}>
          <AnimatePresence mode="wait" initial={false}>
            {copied ? (
              <motion.span
                key="check"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="flex items-center justify-center text-foreground">
                <CheckIcon className="size-4" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="copy"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="flex items-center justify-center">
                <CopyIcon className="size-4" aria-hidden="true" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </Tooltip>
    );
  }

  return (
    <div
      className={classNames(
        "sidebar-workspace-card flex h-9 items-center gap-1.5 rounded-[10px] px-2.5",
        "bg-foreground/[0.035] ring-1 ring-black/[0.06]",
        "dark:bg-white/[0.035] dark:ring-white/[0.07]"
      )}>
      <span className="type-micro min-w-0 flex-1 truncate text-muted-foreground" title={shortUrl}>
        {shortUrl}
      </span>
      <Tooltip side="top" content={t("copy_public_page_link")}>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={t("copy_public_page_link")}
          className="tactile flex size-6 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors touch-manipulation hover:bg-foreground/[0.06] hover:text-foreground active:scale-95 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/[0.08]">
          <AnimatePresence mode="wait" initial={false}>
            {copied ? (
              <motion.span
                key="check"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="flex items-center justify-center text-foreground">
                <CheckIcon className="size-3.5" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="copy"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
                transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.snappy}
                className="flex items-center justify-center">
                <CopyIcon className="size-3.5" aria-hidden="true" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </Tooltip>
      <Tooltip side="top" content={t("shell_open_public_page")}>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          onClick={() => triggerHaptic("selection")}
          aria-label={t("view_public_page")}
          className="tactile flex size-6 shrink-0 items-center justify-center rounded-[7px] text-muted-foreground transition-colors touch-manipulation hover:bg-foreground/[0.06] hover:text-foreground active:scale-95 focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/[0.08]">
          <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
        </a>
      </Tooltip>
    </div>
  );
}
