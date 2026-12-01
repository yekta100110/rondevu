import { CheckIcon } from "@coss/ui/icons";
import { bookerPillSpring, bookerRepositionSpring } from "@rondevu/features/bookings/Booker/utils/motion";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import { REDUCED_TRANSITION, useAccessibilityPrefs } from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";

// The service (event type) is already chosen when the booker opens, so the flow always starts at "time".
const STEP_KEYS = ["booker_step_service", "booker_step_time", "booker_step_details"] as const;

export const BookerStepper = ({ isBooking, className }: { isBooking: boolean; className?: string }) => {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const current = isBooking ? 2 : 1;

  return (
    <ol
      className={classNames("type-callout flex items-center gap-2", className)}
      aria-label={t("booker_steps_label")}
      data-testid="booker-stepper">
      {STEP_KEYS.map((key, i) => {
        const isCurrent = i === current;
        const isDone = i < current;
        return (
          <li key={key} className="flex items-center gap-2" aria-current={isCurrent ? "step" : undefined}>
            <span
              className={classNames(
                "type-micro tnum relative grid size-6 place-items-center rounded-full border font-mono transition-colors duration-200",
                i <= current ? "border-[var(--brand)]" : "border-border text-muted-foreground",
                isCurrent ? "text-[var(--brand-fg)]" : isDone && "text-[var(--brand-ink)]"
              )}>
              {isCurrent && (
                <m.span
                  layoutId="booker-step-pill"
                  className="absolute inset-0 rounded-full bg-[var(--brand)]"
                  transition={reducedMotion ? REDUCED_TRANSITION : bookerPillSpring}
                />
              )}
              <span className="relative">{isDone ? <CheckIcon className="size-3" /> : i + 1}</span>
            </span>
            <span
              className={classNames(
                "hidden sm:inline",
                isCurrent ? "font-medium text-foreground" : "text-muted-foreground"
              )}>
              {t(key)}
            </span>
            {i < STEP_KEYS.length - 1 && (
              <span className="relative h-px w-6 overflow-hidden bg-border sm:w-10" aria-hidden>
                <m.span
                  className="absolute inset-0 origin-left bg-[var(--brand)]"
                  initial={false}
                  animate={{ scaleX: i < current ? 1 : 0 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : bookerRepositionSpring}
                />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
};
