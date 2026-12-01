"use client";

import { Button } from "@rondevu/ui/components/button";
import { Reveal } from "@rondevu/ui/components/fluid";

export function BillingCheckoutError(props: {
  title: string;
  description: string;
  retryLabel: string;
  retryHref: string;
  contactLabel: string;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
      <Reveal className="flex w-full max-w-md flex-col gap-5 rounded-2xl border border-border bg-card p-7 shadow-[var(--elev-md)] sm:p-8">
        <div className="grid gap-2">
          <h1 className="type-title-2 text-foreground">{props.title}</h1>
          <p className="type-body text-muted-foreground">{props.description}</p>
        </div>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button href={props.retryHref} color="primary">
            {props.retryLabel}
          </Button>
          <Button href="/plan-bilgi" color="secondary">
            {props.contactLabel}
          </Button>
        </div>
      </Reveal>
    </main>
  );
}
