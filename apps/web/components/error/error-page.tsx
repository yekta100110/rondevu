"use client";

import { useLayoutEffect } from "react";

import "@rondevu/embed-core/src/embed-iframe";
import { HttpError } from "@rondevu/lib/http-error";
import { Button } from "@rondevu/ui/components/button";
import { Reveal } from "@rondevu/ui/components/fluid";

type Props = {
  statusCode?: number | null;
  error?: Error | HttpError | null;
  message?: string;
  /** Display debugging information */
  displayDebug?: boolean;
  children?: never;
  reset?: () => void;
};

const defaultProps = {
  displayDebug: false,
};

const ErrorDebugPanel: React.FC<{ error: Props["error"]; children?: never }> = (props) => {
  const { error: e } = props;

  const debugMap = [
    ["error.message", e?.message],
    ["error.name", e?.name],
    ["error.class", e instanceof Error ? e.constructor.name : undefined],
    ["http.url", e instanceof HttpError ? e.url : undefined],
    ["http.status", e instanceof HttpError ? e.statusCode : undefined],
    ["http.cause", e instanceof HttpError ? e.cause?.message : undefined],
    ["error.stack", e instanceof Error ? e.stack : undefined],
  ];

  return (
    <div className="bg-default overflow-hidden shadow sm:rounded-lg">
      <div className="border-subtle border-t px-4 py-5 sm:p-0">
        <dl className="sm:divide-subtle sm:divide-y">
          {debugMap.map(([key, value]) => {
            if (value !== undefined) {
              return (
                <div key={key} className="py-4 sm:grid sm:grid-cols-3 sm:gap-4 sm:px-6 sm:py-5">
                  <dt className="text-emphasis text-sm font-bold">{key}</dt>
                  <dd className="text-emphasis mt-1 text-sm sm:col-span-2 sm:mt-0">{value}</dd>
                </div>
              );
            }
          })}
        </dl>
      </div>
    </div>
  );
};

export const ErrorPage: React.FC<Props> = (props) => {
  const { message, statusCode, error, displayDebug } = { ...defaultProps, ...props };
  const handleReset = () => {
    window.location.reload();
    props.reset?.();
  };

  // useLayoutEffect runs synchronously before browser paint, ensuring it's set early
  useLayoutEffect(() => {
    if (statusCode && typeof window !== "undefined") {
      window.RondevuPageStatus = statusCode.toString();
    }
  }, [statusCode]);

  return (
    <>
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
        <Reveal className="material-thick w-full max-w-xl rounded-2xl border border-border p-8 text-right shadow-[var(--elev-lg)] sm:p-10 ltr:text-left">
          <p className="type-display tnum font-mono text-foreground">{statusCode ?? 500}</p>
          <h1 className="type-title-2 mt-4 text-foreground">Beklenmeyen bir sorun oluştu</h1>
          <p className="type-body mt-3 mb-6 text-muted-foreground">
            İşleminiz tamamlanırken geçici bir hata meydana geldi. Sayfayı yenileyebilir veya aşağıdaki teknik
            detayla destek ekibimize ulaşabilirsiniz.
          </p>

          {message && (
            <div className="mb-8 flex flex-col gap-2">
              <p className="type-caption text-muted-foreground">Hata detayı</p>
              <pre className="type-footnote w-full whitespace-normal wrap-break-word rounded-xl border border-border bg-muted/50 p-4 font-mono text-foreground">
                {message}
              </pre>
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <Button href="mailto:destek@rondevu.org">Destek ile iletişime geç</Button>
            <Button color="secondary" onClick={handleReset}>
              Tekrar dene
            </Button>
          </div>
        </Reveal>
      </div>
      {displayDebug && (
        <div className="flex-wrap">
          <ErrorDebugPanel error={error} />
        </div>
      )}
    </>
  );
};
