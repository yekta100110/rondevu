"use client";

export {
  CountUp,
  MotionProvider,
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
  WordsIn,
} from "@rondevu/ui/components/fluid";

import { useAccessibilityPrefs } from "@rondevu/ui/components/fluid";

export function usePrefersReducedMotion() {
  return useAccessibilityPrefs().reducedMotion;
}
