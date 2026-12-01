"use client";

import dayjs from "@rondevu/dayjs";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { detectBrowserTimeFormat } from "@rondevu/lib/timeFormat";
import type { inferSSRProps } from "@rondevu/types/inferSSRProps";
import { Button } from "@rondevu/ui/components/button";
import { CalendarIcon, XIcon } from "@coss/ui/icons";

import type { getServerSideProps } from "@lib/video/meeting-ended/[uid]/getServerSideProps";

export type PageProps = inferSSRProps<typeof getServerSideProps>;
export default function MeetingUnavailable(props: PageProps) {
  const { t } = useLocale();

  return (
    <div>
      <main className="mx-auto my-24 max-w-3xl">
        <div className="fixed inset-0 z-50 overflow-y-auto">
          <div className="flex min-h-screen items-end justify-center px-4 pb-20 pt-4 text-center sm:block sm:p-0">
            <div className="fixed inset-0 my-4 transition-opacity sm:my-0" aria-hidden="true">
              <span className="hidden sm:inline-block sm:h-screen sm:align-middle" aria-hidden="true">
                &#8203;
              </span>
              <div
                className="material-thick inline-block transform overflow-hidden rounded-2xl border border-[var(--hairline)] px-5 pb-5 pt-6 text-left align-bottom shadow-[var(--elev-xl)] sm:my-8 sm:w-full sm:max-w-sm sm:p-6 sm:align-middle"
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-headline">
                <div>
                  <div className="bg-error mx-auto flex h-12 w-12 items-center justify-center rounded-full">
                    <XIcon className="h-6 w-6 text-error" />
                  </div>
                  <div className="mt-3 text-center sm:mt-5">
                    <h3 className="type-title-3 text-foreground" id="modal-headline">
                      {t("meeting_is_in_the_past")}
                    </h3>
                  </div>
                  <div className="mt-4 border-[var(--hairline)] border-b border-t py-4">
                    <h2 className="type-callout mb-1.5 text-center font-medium text-foreground">
                      {props.booking.title}
                    </h2>
                    <p className="type-footnote tnum text-center text-muted-foreground">
                      <CalendarIcon className="-mt-0.5 mr-1.5 inline-block h-4 w-4" />
                      {dayjs(props.booking.startTime).format(`${detectBrowserTimeFormat}, dddd DD MMMM YYYY`)}
                    </p>
                  </div>
                </div>
                <div className="mt-5 text-center sm:mt-6">
                  <div className="mt-5">
                    <Button data-testid="return-home" href="/event-types" EndIcon="arrow-right">
                      {t("go_back")}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
