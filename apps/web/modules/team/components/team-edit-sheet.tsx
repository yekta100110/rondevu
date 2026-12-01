"use client";

import { Button } from "@coss/ui/components/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@coss/ui/components/field";
import { Input } from "@coss/ui/components/input";
import {
  Sheet,
  SheetClose,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
  SheetTrigger,
} from "@coss/ui/components/sheet";
import { Textarea } from "@coss/ui/components/textarea";
import { PencilIcon } from "@coss/ui/icons";
import { toTeamSlug } from "@rondevu/features/teams/lib/slug";
import type { TeamOverviewDto } from "@rondevu/features/teams/services/TeamService";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { trpc } from "@rondevu/trpc/react";
import { showToast } from "@rondevu/ui/components/toast";
import { useEffect, useState } from "react";
import { translateTeamError } from "./team-utils";

function sanitizeSlugDraft(value: string): string {
  return value
    .toLowerCase()
    .replace(/ı/g, "i")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "")
    .slice(0, 48);
}

export function TeamEditSheet({ team }: { team: TeamOverviewDto["team"] }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(team.name);
  const [slug, setSlug] = useState(team.slug);
  const [bio, setBio] = useState(team.bio ?? "");
  const [tried, setTried] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(team.name);
      setSlug(team.slug);
      setBio(team.bio ?? "");
      setTried(false);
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
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>
        <PencilIcon />
        {t("team_edit_info")}
      </SheetTrigger>
      <SheetPopup side="right">
        <SheetHeader>
          <SheetTitle>{t("team_edit_info_title")}</SheetTitle>
          <SheetDescription>{t("team_edit_info_desc")}</SheetDescription>
        </SheetHeader>
        <SheetPanel>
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
              <div className="flex min-w-0 w-full items-center overflow-hidden rounded-lg border border-input bg-background focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
                <span className="shrink-0 select-none border-e bg-muted/60 px-2.5 py-1.5 font-mono text-muted-foreground text-xs">
                  rondevu.org/team/
                </span>
                <Input
                  id="team-edit-slug"
                  unstyled
                  size={1}
                  className="min-w-0 flex-1 font-mono text-sm"
                  value={slug}
                  onChange={(e) => {
                    setSlug(sanitizeSlugDraft(e.target.value));
                    setFormError(null);
                  }}
                  onBlur={() => {
                    if (slug) setSlug(toTeamSlug(slug));
                  }}
                  aria-invalid={(tried && slugInvalid) || Boolean(formError) || undefined}
                />
              </div>
              {tried && slugInvalid ? (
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
              <FieldDescription>{t("team_bio_field_hint")}</FieldDescription>
            </Field>
          </form>
        </SheetPanel>
        <SheetFooter>
          <SheetClose render={<Button variant="outline" />} disabled={updateMutation.isPending}>
            {t("team_cancel")}
          </SheetClose>
          <Button type="submit" form="team-edit-form" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? t("loading") : t("team_save")}
          </Button>
        </SheetFooter>
      </SheetPopup>
    </Sheet>
  );
}
