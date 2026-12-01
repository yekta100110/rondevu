"use client";

import {
  REDUCED_TRANSITION,
  SPRINGS,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { SkeletonText } from "@rondevu/ui/components/skeleton";
import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type OnboardingCardProps = {
  title: string;
  subtitle: string;
  children?: ReactNode;
  footer?: ReactNode;
  isLoading?: boolean;
  floatingFooter?: boolean;
};

export const OnboardingCard = ({
  title,
  subtitle,
  children,
  footer,
  isLoading,
  floatingFooter = false,
}: OnboardingCardProps) => {
  const pathname = usePathname();
  const { reducedMotion } = useAccessibilityPrefs();

  const containerVariants = reducedMotion
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, x: 18, filter: "blur(4px)" },
        animate: { opacity: 1, x: 0, filter: "blur(0px)" },
        exit: { opacity: 0, x: -18, filter: "blur(4px)" },
      };

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col">
      <AnimatePresence mode="wait">
        <motion.div
          key={pathname}
          className="flex h-full min-h-0 w-full flex-col"
          variants={containerVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}>
          {/* Card Header */}
          <div className="mb-2 flex w-full gap-1.5 py-2 md:mb-0 md:py-4">
            <div className="flex w-full flex-col gap-2">
              <h1 className="type-title-2 text-foreground">{title}</h1>
              <p className="type-footnote text-muted-foreground">{subtitle}</p>
            </div>
          </div>

          {/* Content */}
          <div
            className={`flex h-full min-h-0 w-full flex-1 flex-col gap-4 overflow-y-auto [container-type:size] ${
              floatingFooter ? "pb-16" : ""
            }`}>
            {isLoading ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <SkeletonText className="h-40 w-full" />
                <SkeletonText className="h-40 w-full" />
              </div>
            ) : (
              children
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Footer */}
      {floatingFooter ? (
        <div className="material-regular sticky right-0 bottom-0 left-0 z-10 flex items-center justify-start rounded-xl p-2 shadow-[var(--elev-md)]">
          {footer}
        </div>
      ) : (
        <div className="mt-4 flex w-full items-center justify-start py-2">{footer}</div>
      )}
    </div>
  );
};
