"use client";

import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import { Textarea } from "@coss/ui/components/textarea";
import { PencilIcon } from "@coss/ui/icons";
import { toTeamSlug } from "@rondevu/features/teams/lib/slug";
import type { TeamOverviewDto } from "@rondevu/features/teams/services/TeamService";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { FluidSheet } from "@rondevu/ui/components/fluid";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useState } from "react";
import { getTeamPublicUrlPrefix, sanitizeTeamSlugDraft, translateTeamError } from "./team-utils";

export function TeamEditSheet({
  team,
  triggerClassName,
}: {
  team: TeamOverviewDto["team"];
  triggerClassName?: string;
}) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(team.name);
  const [slug, setSlug] = useState(team.slug);
  const [bio, setBio] = useState(team.bio ?? "");
  const [tried, setTried] = useState(false);
  const [slugBlurred, setSlugBlurred] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(team.name);
      setSlug(team.slug);
      setBio(team.bio ?? "");
      setTried(false);
      setSlugBlurred(false);
      setFormError(null);
    }
  }, [open, team.name, team.slug, team.bio]);

  const updateMutation = trpc.viewer.teams.update.useMutation({
    onSuccess: async () => {
      await utils.viewer.teams.get.invalidate();
      showToast(t("team_toast_updated"), "success");
      setOpen(false);
    },
    onError: (err) => {
      const msg = translateTeamError(t, err);
      setFormError(msg);
      showToast(msg, "error");
    },
  });

  const normalizedSlug = toTeamSlug(slug);
  const nameInvalid = name.trim().length < 2 || name.trim().length > 80;
  const slugInvalid = normalizedSlug.length < 2 || normalizedSlug.length > 48;

  const handleSave = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setTried(true);
    setFormError(null);
    if (nameInvalid || slugInvalid) return;

    updateMutation.mutate({
      teamId: team.id,
      name: name.trim(),
      slug: normalizedSlug,
      bio: bio.trim() ? bio.trim() : null,
    });
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={triggerClassName}
        onClick={() => setOpen(true)}>
        <PencilIcon className="size-3.5" aria-hidden="true" />
        {t("team_edit_info")}
      </Button>

      <FluidSheet
        open={open}
        onOpenChange={setOpen}
        side="responsive"
        title={t("team_edit_info_title")}
        description={t("team_edit_info_desc")}
        closeLabel={t("team_close")}
        className="md:max-w-[480px]"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={updateMutation.isPending}
              onClick={() => setOpen(false)}>
              {t("team_cancel")}
            </Button>
            <Button type="submit" form="team-edit-form" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? t("loading") : t("team_save")}
            </Button>
          </div>
        }>
        <form
          id="team-edit-form"
          onSubmit={handleSave}
          className="grid min-w-0 grid-cols-1 gap-4"
          noValidate>
          <Field className="min-w-0">
            <FieldLabel htmlFor="team-edit-name">{t("team_name_label")}</FieldLabel>
            <Input
              id="team-edit-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={(tried && nameInvalid) || undefined}
            />
            {tried && nameInvalid && <FieldError>{t("team_error_name_required")}</FieldError>}
          </Field>

          <Field className="min-w-0">
            <FieldLabel htmlFor="team-edit-slug">{t("team_slug_label")}</FieldLabel>
            <div className="flex min-w-0 w-full items-center overflow-hidden rounded-lg border border-[var(--border)] bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
              <span className="shrink-0 select-none border-e border-[var(--border)] bg-muted px-2.5 py-1.5 font-mono text-muted-foreground text-xs">
                {getTeamPublicUrlPrefix()}
              </span>
              <Input
                id="team-edit-slug"
                unstyled
                size={1}
                className="min-w-0 flex-1 font-mono text-sm"
                value={slug}
                onChange={(e) => {
                  setSlug(sanitizeTeamSlugDraft(e.target.value));
                  setFormError(null);
                }}
                onBlur={() => {
                  setSlugBlurred(true);
                  if (slug) setSlug(toTeamSlug(slug));
                }}
                aria-invalid={((tried || slugBlurred) && slugInvalid) || Boolean(formError) || undefined}
              />
            </div>
            {(tried || slugBlurred) && slugInvalid ? (
              <FieldError>{t("team_error_slug_invalid")}</FieldError>
            ) : formError ? (
              <FieldError>{formError}</FieldError>
            ) : (
              <FieldDescription>{t("team_slug_hint")}</FieldDescription>
            )}
          </Field>

          <Field>
            <FieldLabel htmlFor="team-edit-bio">
              {t("team_bio_label")}
              <span className="font-normal text-muted-foreground text-xs">({t("team_optional")})</span>
            </FieldLabel>
            <Textarea
              id="team-edit-bio"
              rows={3}
              maxLength={400}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder={t("team_bio_field_placeholder")}
            />
            <div className="flex items-center justify-between gap-2">
              <FieldDescription>{t("team_bio_field_hint")}</FieldDescription>
              <span className="type-micro tnum shrink-0 text-muted-foreground">
                {bio.length}/400
              </span>
            </div>
          </Field>
        </form>
      </FluidSheet>
    </>
  );
}
