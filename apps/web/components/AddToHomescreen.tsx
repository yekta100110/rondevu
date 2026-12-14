import { XIcon } from "@coss/ui/icons";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useState } from "react";

export default function AddToHomescreen() {
  const { t } = useLocale();
  const [closeBanner, setCloseBanner] = useState(false);

  if (typeof window !== "undefined") {
    if (window.matchMedia("(display-mode: standalone)").matches) {
      return null;
    }
  }
  return !closeBanner ? (
    <div className="fixed inset-x-0 bottom-0 z-30 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
      <div className="mx-auto max-w-7xl px-3">
        <div className="material-regular rounded-2xl border border-border px-3 py-2.5 shadow-[var(--elev-md)]">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground">
                <svg
                  className="size-5 fill-current"
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 50 50"
                  aria-hidden="true">
                  <path d="M30.3 13.7L25 8.4l-5.3 5.3-1.4-1.4L25 5.6l6.7 6.7z" />
                  <path d="M24 7h2v21h-2z" />
                  <path d="M35 40H15c-1.7 0-3-1.3-3-3V19c0-1.7 1.3-3 3-3h7v2h-7c-.6 0-1 .4-1 1v18c0 .6.4 1 1 1h20c.6 0 1-.4 1-1V19c0-.6-.4-1-1-1h-7v-2h7c1.7 0 3 1.3 3 3v18c0 1.7-1.3 3-3 3z" />
                </svg>
              </span>
              <p className="type-caption font-medium text-foreground">
                <span className="inline">{t("add_to_homescreen")}</span>
              </p>
            </div>

            <div className="shrink-0">
              <button
                onClick={() => setCloseBanner(true)}
                type="button"
                className="tactile flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
                <span className="sr-only">{t("dismiss")}</span>
                <XIcon className="size-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  ) : null;
}
