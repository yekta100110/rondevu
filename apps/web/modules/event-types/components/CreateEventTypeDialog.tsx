"use client";

import { ChevronDownIcon } from "@coss/ui/icons";
import { MAX_EVENT_DURATION_MINUTES, MIN_EVENT_DURATION_MINUTES } from "@rondevu/lib/constants";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useTypedQuery } from "@rondevu/lib/hooks/useTypedQuery";
import slugify from "@rondevu/lib/slugify";
import type { EventType } from "@rondevu/prisma/client";
import type { MembershipRole } from "@rondevu/prisma/enums";
import { SchedulingType } from "@rondevu/prisma/enums";
import classNames from "@rondevu/ui/classNames";
import { Button } from "@rondevu/ui/components/button";
import {
  FluidSheet,
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { Form, TextAreaField, TextField } from "@rondevu/ui/components/form";
import { showToast } from "@rondevu/ui/components/toast";
import { AnimatePresence, m } from "framer-motion";
import { isValidPhoneNumber } from "libphonenumber-js/max";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { useCreateEventType } from "~/event-types/hooks/useCreateEventType";

const WEBSITE_URL = process.env.NEXT_PUBLIC_WEBSITE_URL ?? "";
const QUICK_DURATIONS = [30, 45, 60] as const;

export interface EventTypeParent {
  teamId: number | null | undefined;
  membershipRole?: MembershipRole | null;
  name?: string | null;
  slug?: string | null;
  image?: string | null;
}

export interface ProfileOption {
  teamId: number | null | undefined;
  label: string | null;
  image: string;
  membershipRole: MembershipRole | null | undefined;
  slug: string | null;
  permissions: {
    canCreateEventType: boolean;
  };
}

const locationFormSchema = z.array(
  z.object({
    locationType: z.string(),
    locationAddress: z.string().optional(),
    displayLocationPublicly: z.boolean().optional(),
    locationPhoneNumber: z
      .string()
      .refine((val) => isValidPhoneNumber(val))
      .optional(),
    locationLink: z.string().url().optional(),
  })
);

const querySchema = z.object({
  dialog: z.string().optional(),
  eventPage: z.string().optional(),
  teamId: z.union([z.string().transform((val) => +val), z.number()]).optional(),
  title: z.string().optional(),
  slug: z.string().optional(),
  length: z.union([z.string().transform((val) => +val), z.number()]).optional(),
  description: z.string().optional(),
  schedulingType: z.nativeEnum(SchedulingType).optional(),
  locations: z
    .string()
    .transform((jsonString) => locationFormSchema.parse(JSON.parse(jsonString)))
    .optional(),
});

const CLEAR_PARAMS = ["dialog", "eventPage", "type", "description", "title", "length", "slug", "locations"];

export function CreateEventTypeDialog({ profileOptions }: { profileOptions: ProfileOption[] }) {
  const { t } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { reducedMotion } = useAccessibilityPrefs();

  const {
    data: {
      dialog,
      teamId,
      eventPage: pageSlug,
      title: queryTitle,
      length: queryLength,
      slug: querySlug,
      description: queryDescription,
    },
  } = useTypedQuery(querySchema);

  const isOpen = dialog === "new";
  const [priceInput, setPriceInput] = useState("");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  const teamProfile = profileOptions.find((profile) => profile.teamId === teamId);
  const permissions = teamProfile?.permissions ?? { canCreateEventType: false };

  const handleClose = useCallback(() => {
    const next = new URLSearchParams(searchParams?.toString() ?? "");
    for (const key of CLEAR_PARAMS) {
      next.delete(key);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname ?? "/event-types", { scroll: false });
  }, [pathname, router, searchParams]);

  const onSuccessMutation = (eventType: EventType) => {
    setPriceInput("");
    setAdvancedOpen(false);
    setSlugManuallyEdited(false);
    router.replace(`/event-types/${eventType.id}${teamId ? "?tabName=team" : ""}`);
    showToast(
      t("event_type_created_successfully", {
        eventTypeTitle: eventType.title,
      }),
      "success"
    );
  };

  const onErrorMutation = (err: string) => {
    showToast(err, "error");
  };

  const { form, createMutation, isManagedEventType } = useCreateEventType(onSuccessMutation, onErrorMutation);

  useEffect(() => {
    if (!isOpen) return;
    if (teamId) {
      form.setValue("teamId", teamId);
      if (!form.getValues("schedulingType")) {
        form.setValue("schedulingType", SchedulingType.ROUND_ROBIN);
      }
    } else {
      form.setValue("teamId", undefined);
      form.setValue("schedulingType", undefined);
    }

    if (queryTitle) {
      form.setValue("title", queryTitle);
      form.setValue("slug", querySlug || slugify(queryTitle));
      setSlugManuallyEdited(Boolean(querySlug));
    }
    if (queryLength && Number.isFinite(queryLength)) {
      form.setValue("length", queryLength);
    } else if (!form.getValues("length")) {
      form.setValue("length", 30);
    }
    if (queryDescription) {
      form.setValue("description", queryDescription);
    }
  }, [form, isOpen, queryDescription, queryLength, querySlug, queryTitle, teamId]);

  const currentLength = form.watch("length");
  const currentTitle = form.watch("title");
  const currentSlug = form.watch("slug");
  const urlPrefix = WEBSITE_URL.replace(/^https?:\/\//, "");
  const canCreate = !teamId || permissions.canCreateEventType;
  const resolvedPageSlug = !isManagedEventType ? pageSlug || teamProfile?.slug || "" : t("username_placeholder");

  const handleCreateSubmit = form.handleSubmit((values) => {
    const parsedPrice = Number(priceInput.replace(/\D/g, ""));
    const finalSlug = (values.slug || slugify(values.title || "")).trim() || `hizmet-${Date.now()}`;
    const metadata =
      parsedPrice > 0
        ? {
            ...(values.metadata ?? {}),
            displayPrice: {
              amount: parsedPrice,
              currency: "TRY" as const,
            },
          }
        : values.metadata;

    createMutation.mutate(
      teamId
        ? {
            ...values,
            slug: finalSlug,
            metadata,
            teamId,
            schedulingType: values.schedulingType ?? SchedulingType.ROUND_ROBIN,
          }
        : {
            ...values,
            slug: finalSlug,
            metadata,
          }
    );
  });

  return (
    <FluidSheet
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      side="responsive"
      title={teamId ? t("add_new_team_event_type") : t("add_new_event_type")}
      description="Ad, süre ve isteğe bağlı fiyatla saniyeler içinde yeni hizmet ekleyin."
      footer={
        canCreate ? (
          <div className="flex items-center justify-end gap-2">
            <Button type="button" color="minimal" onClick={handleClose}>
              {t("cancel")}
            </Button>
            <Button
              type="submit"
              form="create-event-type-sheet-form"
              loading={createMutation.isPending}>
              {t("continue")}
            </Button>
          </div>
        ) : (
          <div className="flex justify-end">
            <Button type="button" color="secondary" onClick={handleClose}>
              {t("close")}
            </Button>
          </div>
        )
      }>
      {!canCreate ? (
        <p className="py-2 text-muted-foreground text-sm">{t("error_event_type_unauthorized_create")}</p>
      ) : (
        <Form
          form={form}
          id="create-event-type-sheet-form"
          handleSubmit={() => {
            void handleCreateSubmit();
          }}>
          <div className="space-y-5 py-1">
            <TextField
              label="Hizmet adı"
              placeholder="Örn. Saç Kesimi, Ön Görüşme"
              data-testid="event-type-quick-chat"
              required
              {...form.register("title")}
              onChange={(e) => {
                const nextTitle = e.target.value;
                form.setValue("title", nextTitle, { shouldValidate: true });
                if (!slugManuallyEdited) {
                  form.setValue("slug", slugify(nextTitle));
                }
              }}
            />

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="create-service-duration"
                  className="font-medium text-foreground text-sm">
                  Süre
                </label>
                <div className="flex items-center gap-1.5" role="group" aria-label="Hızlı süre seçimi">
                  {QUICK_DURATIONS.map((mins) => {
                    const selected = Number(currentLength) === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          triggerHaptic("light");
                          form.setValue("length", mins, { shouldValidate: true, shouldDirty: true });
                        }}
                        className={classNames(
                          "tactile rounded-lg border px-2.5 py-1 font-medium text-xs tabular-nums transition-colors",
                          selected
                            ? "border-foreground bg-foreground text-background"
                            : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground"
                        )}>
                        {mins} dk
                      </button>
                    );
                  })}
                </div>
              </div>
              <TextField
                id="create-service-duration"
                type="number"
                required
                min={MIN_EVENT_DURATION_MINUTES}
                max={MAX_EVENT_DURATION_MINUTES}
                placeholder="30"
                {...form.register("length", {
                  valueAsNumber: true,
                  min: {
                    value: MIN_EVENT_DURATION_MINUTES,
                    message: t("duration_min_error", { min: MIN_EVENT_DURATION_MINUTES }),
                  },
                  max: {
                    value: MAX_EVENT_DURATION_MINUTES,
                    message: t("duration_max_error", { max: MAX_EVENT_DURATION_MINUTES }),
                  },
                })}
                addOnSuffix="dk"
              />
            </div>

            <TextField
              label="Fiyat (isteğe bağlı)"
              inputMode="numeric"
              placeholder="Örn. 750"
              value={priceInput}
              onChange={(e) => setPriceInput(e.target.value.replace(/\D/g, "").slice(0, 7))}
              addOnLeading={<span className="font-medium text-muted-foreground text-sm">₺</span>}
              hint="Boş bırakırsanız hizmet sayfasında fiyat gösterilmez."
            />

            {/* Collapsible "Gelişmiş" accordion for auto-generated URL slug & description */}
            <div className="rounded-xl border border-border/80 bg-muted/20">
              <button
                type="button"
                aria-expanded={advancedOpen}
                onClick={() => {
                  triggerHaptic("light");
                  setAdvancedOpen((prev) => !prev);
                }}
                className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-sm transition-colors hover:bg-muted/40">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-medium text-foreground">Gelişmiş</span>
                  <span className="truncate font-mono text-muted-foreground text-xs">
                    /{resolvedPageSlug ? `${resolvedPageSlug}/` : ""}
                    {currentSlug || slugify(currentTitle || "") || "hizmet"}
                  </span>
                </span>
                <ChevronDownIcon
                  className={classNames(
                    "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                    advancedOpen && "rotate-180"
                  )}
                />
              </button>

              <AnimatePresence initial={false}>
                {advancedOpen && (
                  <m.div
                    key="advanced-fields"
                    initial={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    animate={reducedMotion ? { opacity: 1 } : { height: "auto", opacity: 1 }}
                    exit={reducedMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
                    transition={reducedMotion ? REDUCED_TRANSITION : SPRINGS.default}
                    className="overflow-hidden">
                    <div className="space-y-4 border-t border-border/70 px-3.5 py-3.5">
                      <TextField
                        label="Bağlantı adresi (URL)"
                        required
                        addOnLeading={
                          <span className="inline-block max-w-36 truncate text-muted-foreground text-xs">
                            {`${urlPrefix ? `${urlPrefix}/` : "/"}${resolvedPageSlug ? `${resolvedPageSlug}/` : ""}`}
                          </span>
                        }
                        containerClassName="[&>div]:gap-0"
                        className="pl-0 font-mono text-xs"
                        {...form.register("slug")}
                        onChange={(e) => {
                          setSlugManuallyEdited(true);
                          form.setValue("slug", slugify(e.target.value), { shouldTouch: true });
                        }}
                      />

                      <TextAreaField
                        label="Kısa açıklama (isteğe bağlı)"
                        placeholder="Müşterilerin randevu alırken göreceği kısa not..."
                        rows={3}
                        {...form.register("description")}
                      />
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </Form>
      )}
    </FluidSheet>
  );
}
