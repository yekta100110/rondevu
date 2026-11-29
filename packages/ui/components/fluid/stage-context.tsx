"use client";

import classNames from "@rondevu/ui/classNames";
import { type MotionValue, motion, useMotionValue, useTransform } from "framer-motion";
import * as React from "react";
import { useAccessibilityPrefs } from "../../lib/fluid-motion";

export type StageContextValue = {
  /** 0 = resting, 1 = modal fully open. Drives background scale-back 1:1 during drag (§12.3). */
  depth: MotionValue<number>;
  setDepth: (v: number) => void;
};

const StageContext = React.createContext<StageContextValue | null>(null);

export function StageProvider({
  children,
  disabled = false,
  className,
}: {
  children: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const depth = useMotionValue(0);
  const { reducedMotion } = useAccessibilityPrefs();
  const scale = useTransform(depth, (d) => (disabled || reducedMotion ? 1 : 1 - d * 0.028));
  const borderRadius = useTransform(depth, (d) => (disabled || reducedMotion ? 0 : d * 18));

  const value = React.useMemo<StageContextValue>(
    () => ({
      depth,
      setDepth: (v: number) => {
        if (disabled) return;
        depth.set(Math.max(0, Math.min(1, v)));
      },
    }),
    [depth, disabled]
  );

  if (disabled) {
    return <StageContext.Provider value={value}>{children}</StageContext.Provider>;
  }

  return (
    <StageContext.Provider value={value}>
      <motion.div
        data-fluid-stage=""
        style={{ scale, borderRadius, transformOrigin: "50% 0%" }}
        className={classNames("min-h-svh", className)}>
        {children}
      </motion.div>
    </StageContext.Provider>
  );
}

export function useStage(): StageContextValue | null {
  return React.useContext(StageContext);
}
