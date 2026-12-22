"use client";

import { Button } from "@coss/ui/components/button";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSegmentedControl, triggerHaptic } from "@rondevu/ui/components/fluid";
import { Switch } from "@rondevu/ui/components/form";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useState } from "react";

type ReviewMode = "PUBLIC_REVIEW" | "INTERNAL_FEEDBACK";
type ReviewScope = "BUSINESS" | "STAFF" | "BOTH";

export function ReviewSettingsSection({
  embedded = false,
  onSaved,
}: {
  embedded?: boolean;
  onSaved?: () => void;
} = {}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const query = trpc.viewer.dashboardHome.getReviewSettings.useQuery();

  const [mode, setMode] = useState<ReviewMode>("PUBLIC_REVIEW");
  const [scope, setScope] = useState<ReviewScope>("BOTH");
  const [notify, setNotify] = useState(true);

  useEffect(() => {
    if (!query.data) return;
    setMode(query.data.reviewMode);
    setScope(query.data.reviewScope);
    setNotify(query.data.reviewNotify);
  }, [query.data]);

  const updateMutation = trpc.viewer.dashboardHome.updateReviewSettings.useMutation({
    onSuccess: async () => {
      triggerHaptic("success");
      await Promise.all([
        utils.viewer.dashboardHome.getReviewSettings.invalidate(),
        utils.viewer.dashboardHome.listReviews.invalidate(),
      ]);
      showToast(t("settings_updated_successfully"), "success");
      onSaved?.();
    },
    onError: () => {
      triggerHaptic("error");
      showToast(t("error_updating_settings"), "error");
    },
  });

  const isDirty =
    Boolean(query.data) &&
    (mode !== query.data?.reviewMode ||
      scope !== query.data?.reviewScope ||
      notify !== query.data?.reviewNotify);

  const handleReset = () => {
    if (!query.data) return;
    triggerHaptic("light");
    setMode(query.data.reviewMode);
    setScope(query.data.reviewScope);
    setNotify(query.data.reviewNotify);
  };

  const content = (
    <div className="grid gap-5">
      {!embedded && (
        <div>
          <h2 className="type-title-3 text-foreground">{t("review_settings_title")}</h2>
          <p className="type-footnote mt-1 text-muted-foreground">{t("review_settings_description")}</p>
        </div>
      )}

      <div className="grid gap-2">
        <span className="type-caption font-medium text-foreground">{t("review_mode_label")}</span>
        <FluidSegmentedControl<ReviewMode>
          size="sm"
          value={mode}
          onChange={setMode}
          ariaLabel={t("review_mode_label")}
          options={[
            { value: "PUBLIC_REVIEW", label: t("review_mode_public") },
            { value: "INTERNAL_FEEDBACK", label: t("review_mode_internal") },
          ]}
        />
        <p className="type-caption text-muted-foreground">
          {mode === "PUBLIC_REVIEW" ? t("review_mode_public_desc") : t("review_mode_internal_desc")}
        </p>
      </div>

      {query.data?.isTeam ? (
        <div className="grid gap-2">
          <span className="type-caption font-medium text-foreground">{t("review_scope_label")}</span>
          <FluidSegmentedControl<ReviewScope>
            size="sm"
            value={scope}
            onChange={setScope}
            ariaLabel={t("review_scope_label")}
            options={[
              { value: "BUSINESS", label: t("review_scope_business") },
              { value: "STAFF", label: t("review_scope_staff") },
              { value: "BOTH", label: t("review_scope_both") },
            ]}
          />
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/25 px-4 py-3">
        <div className="min-w-0">
          <p className="type-callout font-medium text-foreground">{t("review_notify_label")}</p>
          <p className="type-caption text-muted-foreground">{t("review_notify_desc")}</p>
        </div>
        <Switch checked={notify} onCheckedChange={setNotify} />
      </div>

      {isDirty ? (
        <div className="flex items-center justify-end gap-2 border-t border-border/60 pt-4">
          <Button type="button" variant="outline" size="sm" onClick={handleReset}>
            {t("undo")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={updateMutation.isPending}
            onClick={() =>
              updateMutation.mutate({
                reviewMode: mode,
                reviewScope: scope,
                reviewNotify: notify,
              })
            }>
            {updateMutation.isPending ? t("saving") : t("save")}
          </Button>
        </div>
      ) : null}
    </div>
  );

  if (embedded) return content;

  return <section className="rounded-xl border border-border bg-card p-5 sm:p-6">{content}</section>;
}
