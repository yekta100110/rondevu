"use client";

import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { Button } from "@rondevu/ui/components/button";
import { Reveal } from "@rondevu/ui/components/fluid";

export default function MaintenancePage() {
  const { t } = useLocale();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12 text-foreground">
      <Reveal className="material-thick w-full max-w-lg rounded-2xl border border-border p-8 text-right shadow-[var(--elev-lg)] sm:p-10 ltr:text-left">
        <h1 className="type-title-2 text-foreground">{t("under_maintenance")}</h1>
        <p className="type-body mt-4 mb-6 text-muted-foreground">{t("maintenance_message")}</p>
        <div className="flex flex-wrap gap-2.5">
          <Button href="mailto:destek@rondevu.org">{t("contact_support")}</Button>
          <Button href="/" color="secondary">
            {t("or_go_back_home")}
          </Button>
        </div>
      </Reveal>
    </div>
  );
}
