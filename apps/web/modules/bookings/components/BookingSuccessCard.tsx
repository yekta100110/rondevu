"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { Badge } from "@rondevu/ui/components/badge";
import {
  REDUCED_TRANSITION,
  Reveal,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { m } from "framer-motion";
import { useEffect } from "react";

export interface BookingSuccessCardProps {
  title: string;
  formattedDate: string;
  formattedTime: string;
  endTime: string;
  formattedTimeZone: string;
  hostName: string | null;
  hostEmail: string | null;
  attendeeName: string | null;
  attendeeEmail: string | null;
  location: string | null;
}

export function BookingSuccessCard({
  title,
  formattedDate,
  formattedTime,
  endTime,
  formattedTimeZone,
  hostName,
  hostEmail,
  attendeeName,
  attendeeEmail,
  location,
}: BookingSuccessCardProps) {
  const { t } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();

  useEffect(() => {
    triggerHaptic("success");
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
      <main className="mx-auto w-full max-w-xl">
        <Reveal>
          <div
            className="surface-elevated overflow-hidden rounded-2xl px-6 py-7 text-left sm:px-8 sm:py-8"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-headline">
            <div className="flex justify-center">
              <svg
                viewBox="0 0 48 48"
                className="size-12 text-[var(--brand-ink,var(--foreground))]"
                aria-hidden="true">
                <m.circle
                  cx="24"
                  cy="24"
                  r="20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.reposition}
                  style={{ rotate: -90, transformOrigin: "center" }}
                />
                <m.path
                  d="M15.5 24.5 L21.5 30.5 L33 18.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={reducedMotion ? REDUCED_TRANSITION : { ...SPRINGS.snappy, delay: 0.25 }}
                />
              </svg>
            </div>
            <div className="mt-5 mb-6 text-center last:mb-0">
              <h1 className="type-title-2 text-foreground" id="modal-headline">
                {t("meeting_is_scheduled")}
              </h1>

              <p className="type-body mt-2 text-muted-foreground">
                {t("emailed_you_and_any_other_attendees")}
              </p>

              <dl className="type-callout mt-7 grid grid-cols-3 gap-x-4 gap-y-4 border-border border-t pt-6 text-left rtl:text-right">
                <dt className="font-medium text-muted-foreground">{t("what")}</dt>
                <dd className="col-span-2 text-foreground">{title}</dd>

                {formattedDate && (
                  <>
                    <dt className="font-medium text-muted-foreground">{t("when")}</dt>
                    <dd className="tnum col-span-2 text-foreground">
                      {formattedDate}
                      {formattedTime && (
                        <>
                          <br />
                          <span className="font-mono">
                            {formattedTime}
                            {endTime && ` – ${endTime}`}
                          </span>
                          {formattedTimeZone && (
                            <span className="type-caption text-muted-foreground"> ({formattedTimeZone})</span>
                          )}
                        </>
                      )}
                    </dd>
                  </>
                )}

                <dt className="font-medium text-muted-foreground">{t("who")}</dt>
                <dd className="col-span-2 space-y-2.5 text-foreground">
                  {hostName && (
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{hostName}</span>
                        <Badge variant="gray">{t("Host")}</Badge>
                      </div>
                      {hostEmail && <p className="type-footnote text-muted-foreground">{hostEmail}</p>}
                    </div>
                  )}
                  {attendeeName && (
                    <div>
                      <p className="font-medium">{attendeeName}</p>
                      {attendeeEmail && (
                        <p className="type-footnote text-muted-foreground">{attendeeEmail}</p>
                      )}
                    </div>
                  )}
                </dd>

                {location && (
                  <>
                    <dt className="font-medium text-muted-foreground">{t("where")}</dt>
                    <dd className="col-span-2 text-foreground">{t("web_conferencing_details_to_follow")}</dd>
                  </>
                )}
              </dl>
            </div>
          </div>
        </Reveal>
      </main>
    </div>
  );
}
