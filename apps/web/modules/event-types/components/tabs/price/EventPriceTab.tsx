"use client";

import { ClockIcon, MapPinIcon } from "@coss/ui/icons";
import { getHumanReadableLocationValue } from "@rondevu/app-store/locations";
import { DiscountChip, PriceTag } from "@rondevu/features/eventtypes/components/DisplayPriceTag";
import type { FormValues } from "@rondevu/features/eventtypes/lib/types";
import { finalAmount, formatLira } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import { useGetTheme } from "@rondevu/lib/hooks/useTheme";
import type { DisplayPrice } from "@rondevu/prisma/zod-utils";
import useMeQuery from "@rondevu/trpc/react/hooks/useMeQuery";
import classNames from "@rondevu/ui/classNames";
import {
  REDUCED_TRANSITION,
  SPRINGS,
  triggerHaptic,
  useAccessibilityPrefs,
} from "@rondevu/ui/components/fluid";
import { Input, Label, Switch, ToggleGroup } from "@rondevu/ui/components/form";
import { AnimatePresence, motion } from "framer-motion";
import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import { useFormContext } from "react-hook-form";

type Kind = "percent" | "fixed";

function istanbulToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
}

function digits(value: string) {
  return value.replace(/\D/g, "").slice(0, 8);
}

function Row({
  id,
  label,
  description,
  children,
}: {
  id: string;
  label: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-6">
      <div className="grid gap-0.5">
        <Label htmlFor={id} className="mb-0 font-medium text-foreground text-sm">
          {label}
        </Label>
        <p className="text-muted-foreground text-sm">{description}</p>
      </div>
      {children}
    </div>
  );
}

export const EventPriceTab = () => {
  const { t, i18n } = useLocale();
  const { reducedMotion } = useAccessibilityPrefs();
  const { resolvedTheme } = useGetTheme();
  const { data: me } = useMeQuery();
  const form = useFormContext<FormValues>();
  const saved = form.getValues("metadata")?.displayPrice;

  const reveal = {
    initial: { height: 0, opacity: 0 },
    animate: { height: "auto", opacity: 1 },
    exit: { height: 0, opacity: 0 },
    transition: reducedMotion ? REDUCED_TRANSITION : SPRINGS.default,
  };

  const [showPrice, setShowPrice] = useState(!!saved);
  const [price, setPrice] = useState(String(saved?.amount ?? ""));
  const [hasDiscount, setHasDiscount] = useState(!!saved?.discount);
  const [kind, setKind] = useState<Kind>(saved?.discount?.kind ?? "percent");
  const [value, setValue] = useState(String(saved?.discount?.value ?? 10));
  const [hasUntil, setHasUntil] = useState(!!saved?.discount?.until);
  const [until, setUntil] = useState(saved?.discount?.until ?? istanbulToday());

  const title = form.watch("title");
  const length = form.watch("length");
  const firstLocation = form.watch("locations")?.[0];
  const locationText = firstLocation
    ? firstLocation.address || getHumanReadableLocationValue(firstLocation.type, t)
    : null;

  const amount = Number(price) || 0;
  const discountValue = Number(value) || 0;
  const discountOn = hasDiscount && amount > 0;
  const valueBad =
    discountOn &&
    (discountValue <= 0 || (kind === "percent" ? discountValue >= 100 : discountValue >= amount));
  const untilBad = discountOn && hasUntil && !/^\d{4}-\d{2}-\d{2}$/.test(until);

  const build = (next: {
    showPrice: boolean;
    price: string;
    hasDiscount: boolean;
    kind: Kind;
    value: string;
    hasUntil: boolean;
    until: string;
  }): DisplayPrice | undefined => {
    if (!next.showPrice) return undefined;
    const nextAmount = Number(next.price) || 0;
    const nextValue = Number(next.value) || 0;
    const result: DisplayPrice = { amount: nextAmount, currency: "TRY" };
    if (next.hasDiscount && nextAmount > 0 && nextValue > 0) {
      result.discount = {
        kind: next.kind,
        value: nextValue,
        ...(next.hasUntil && /^\d{4}-\d{2}-\d{2}$/.test(next.until) ? { until: next.until } : {}),
      };
    }
    return result;
  };

  const isValid = (p: DisplayPrice | undefined) => {
    const d = p?.discount;
    if (!p || !d) return true;
    return d.kind === "percent" ? d.value < 100 : d.value < p.amount;
  };

  // Invalid discounts never reach the form, so saving keeps the last valid price; the field shows why.
  const commit = (patch: Partial<Parameters<typeof build>[0]>) => {
    const next = build({ showPrice, price, hasDiscount, kind, value, hasUntil, until, ...patch });
    if (!isValid(next)) return;
    const metadata = form.getValues("metadata") ?? {};
    const { displayPrice: _previous, ...rest } = metadata;
    form.setValue("metadata", next ? { ...rest, displayPrice: next } : rest, { shouldDirty: true });
  };

  const preview: DisplayPrice | undefined = showPrice
    ? {
        amount,
        currency: "TRY",
        ...(discountOn && !valueBad
          ? {
              discount: {
                kind,
                value: discountValue,
                ...(hasUntil && !untilBad ? { until } : {}),
              },
            }
          : {}),
      }
    : undefined;
  const newPrice = finalAmount({ amount, currency: "TRY", discount: { kind, value: discountValue } });
  const isDark = resolvedTheme === "dark";
  const brand = (isDark ? me?.darkBrandColor : me?.brandColor) || me?.brandColor || "#171717";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section className="grid content-start gap-6 rounded-xl border bg-card p-5 sm:p-6">
        <div className="grid gap-1">
          <h2 className="font-medium text-sm">{t("book_price_title")}</h2>
          <p className="text-muted-foreground text-sm">{t("book_price_description")}</p>
        </div>

        <Row id="price-show" label={t("book_price_show")} description={t("book_price_show_hint")}>
          <Switch
            id="price-show"
            checked={showPrice}
            onCheckedChange={(on) => {
              triggerHaptic("light");
              setShowPrice(on);
              commit({ showPrice: on });
            }}
          />
        </Row>

        <AnimatePresence initial={false}>
          {showPrice && (
            <motion.div {...reveal} className="grid gap-6 overflow-hidden">
              <div className="grid gap-1.5">
                <Label htmlFor="price-amount" className="mb-0 font-medium text-foreground text-sm">
                  {t("book_price_list")}
                </Label>
                <div className="relative max-w-[220px]">
                  <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-muted-foreground text-sm">
                    ₺
                  </span>
                  <Input
                    id="price-amount"
                    inputMode="numeric"
                    autoComplete="off"
                    className="pl-7 font-mono tabular-nums"
                    value={price}
                    placeholder="0"
                    onChange={(e) => {
                      const next = digits(e.target.value);
                      setPrice(next);
                      commit({ price: next });
                    }}
                  />
                </div>
                <p className="text-muted-foreground text-sm">{t("book_price_free_hint")}</p>
              </div>

              <div className="grid gap-4 rounded-lg border p-4">
                <Row id="price-discount" label={t("book_discount")} description={t("book_discount_hint")}>
                  <Switch
                    id="price-discount"
                    checked={discountOn}
                    disabled={amount === 0}
                    onCheckedChange={(on) => {
                      triggerHaptic("light");
                      setHasDiscount(on);
                      commit({ hasDiscount: on });
                    }}
                  />
                </Row>
                <AnimatePresence initial={false}>
                  {discountOn && (
                    <motion.div {...reveal} className="grid gap-4 overflow-hidden">
                      <div className="flex flex-wrap items-center gap-3">
                        <ToggleGroup
                          aria-label={t("book_discount_kind")}
                          value={kind}
                          onValueChange={(next) => {
                            const nextKind: Kind = next === "fixed" ? "fixed" : "percent";
                            triggerHaptic("selection");
                            setKind(nextKind);
                            commit({ kind: nextKind });
                          }}
                          options={[
                            { value: "percent", label: "%" },
                            { value: "fixed", label: "₺" },
                          ]}
                        />
                        <div className="w-[140px]">
                          <Label htmlFor="price-discount-value" className="sr-only">
                            {t("book_discount_amount")}
                          </Label>
                          <Input
                            id="price-discount-value"
                            inputMode="numeric"
                            autoComplete="off"
                            className={classNames(
                              "font-mono tabular-nums",
                              valueBad && "border-destructive focus-visible:ring-destructive"
                            )}
                            aria-invalid={valueBad}
                            aria-describedby={valueBad ? "price-discount-error" : undefined}
                            value={value}
                            onChange={(e) => {
                              const next = digits(e.target.value);
                              setValue(next);
                              commit({ value: next });
                            }}
                          />
                        </div>
                        <span className="text-muted-foreground text-sm">
                          {t("book_price_new")}{" "}
                          <span className="font-mono text-foreground tabular-nums">
                            {formatLira(valueBad ? amount : newPrice, i18n.language)}
                          </span>
                        </span>
                      </div>
                      {valueBad && (
                        <p id="price-discount-error" className="text-destructive text-sm">
                          {kind === "percent"
                            ? t("book_discount_error_percent")
                            : t("book_discount_error_fixed")}
                        </p>
                      )}
                      <Row
                        id="price-until"
                        label={t("book_discount_end")}
                        description={t("book_discount_end_hint")}>
                        <Switch
                          id="price-until"
                          checked={hasUntil}
                          onCheckedChange={(on) => {
                            triggerHaptic("light");
                            setHasUntil(on);
                            commit({ hasUntil: on });
                          }}
                        />
                      </Row>
                      {hasUntil && (
                        <Input
                          type="date"
                          aria-label={t("book_discount_end")}
                          className="max-w-[200px] font-mono"
                          min={istanbulToday()}
                          value={until}
                          onChange={(e) => {
                            setUntil(e.target.value);
                            commit({ until: e.target.value });
                          }}
                        />
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <div className="grid content-start gap-2 lg:sticky lg:top-20 lg:self-start">
        <p className="text-muted-foreground text-xs">{t("book_price_preview")}</p>
        <div
          className="material-regular grid gap-3 rounded-2xl border border-[var(--brand)] p-4 shadow-[0_0_0_1px_var(--brand)] [--brand-ink:var(--brand)] dark:[--brand-ink:color-mix(in_oklab,var(--brand)_55%,white)]"
          style={{ "--brand": brand } as CSSProperties}>
          <div className="flex items-start justify-between gap-4">
            <span className="font-medium">{title || t("book_price_untitled")}</span>
            {preview && <PriceTag price={preview} />}
          </div>
          <span className="flex flex-wrap gap-x-4 text-muted-foreground text-sm">
            <span className="inline-flex items-center gap-1 tabular-nums">
              <ClockIcon className="size-3.5" />
              {length} {t("minute_timeUnit")}
            </span>
            {locationText && (
              <span className="inline-flex min-w-0 items-center gap-1">
                <MapPinIcon className="size-3.5 shrink-0" />
                <span className="truncate">{locationText}</span>
              </span>
            )}
          </span>
          <DiscountChip price={preview} brand />
        </div>
      </div>
    </div>
  );
};

export default EventPriceTab;
