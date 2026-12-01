import { SPRINGS } from "@rondevu/ui/lib/fluid-motion";

// Apple Design critically damped springs for booking step transitions and sliding pills.
// See docs/design-system.md §4.
export const bookerPillSpring = SPRINGS.default;
export const bookerStepSpring = SPRINGS.default;
export const bookerRepositionSpring = SPRINGS.reposition;
export const bookerSnappySpring = SPRINGS.snappy;
