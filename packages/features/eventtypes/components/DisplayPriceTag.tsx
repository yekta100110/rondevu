import type { DisplayPrice } from "@rondevu/lib/displayPrice";
import { finalAmount, formatLira, isDiscountActive } from "@rondevu/lib/displayPrice";
import { useLocale } from "@rondevu/lib/hooks/useLocale";
import classNames from "@rondevu/ui/classNames";
import { TagsIcon } from "@coss/ui/icons";

type PriceProps = { price: DisplayPrice | null | undefined; className?: string };

function formatUntil(until: string, locale: string) {
  // Noon avoids the date flipping a day when the viewer is west of UTC.
  return new Date(`${until}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "long" });
}

export function useDiscountLabel(price: DisplayPrice | null | undefined) {
  const { t, i18n } = useLocale();
  if (!price?.discount || !isDiscountActive(price)) return null;
  const { kind, value, until } = price.discount;
  const label =
    kind === "percent"
      ? t("book_discount_percent", { value })
      : t("book_discount_fixed", { amount: formatLira(value, i18n.language) });
  return { label, until: until ? t("book_discount_until", { date: formatUntil(until, i18n.language) }) : null };
}

/** Discount chip. `brand` tints it with the business colour (public booking page only). */
export function DiscountChip({
  price,
  brand = false,
  withIcon = false,
  className,
}: PriceProps & { brand?: boolean; withIcon?: boolean }) {
  const discount = useDiscountLabel(price);
  if (!discount) return null;
  return (
    <span
      className={classNames(
        "inline-flex w-fit items-center gap-1 rounded px-1.5 py-1 font-mono text-[10px] leading-none",
        brand
          ? "bg-[color-mix(in_oklab,var(--brand)_12%,transparent)] text-[var(--brand-ink)]"
          : "bg-muted text-foreground",
        className
      )}>
      {withIcon && <TagsIcon className="size-3" />}
      {discount.label}
      {discount.until && <span className="hidden whitespace-nowrap sm:inline">{` · ${discount.until}`}</span>}
    </span>
  );
}

/** Final price with the list price struck through while a discount is active. */
export function PriceTag({ price, className }: PriceProps) {
  const { t, i18n } = useLocale();
  if (!price) return null;
  if (price.amount === 0) {
    return <span className={classNames("shrink-0 font-mono text-sm tabular-nums", className)}>{t("free")}</span>;
  }
  const active = isDiscountActive(price);
  return (
    <span
      className={classNames(
        "flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:items-baseline sm:gap-2",
        className
      )}>
      {active && (
        <s className="font-mono text-muted-foreground text-xs tabular-nums">
          {formatLira(price.amount, i18n.language)}
        </s>
      )}
      <span className="font-medium font-mono text-sm tabular-nums">
        {formatLira(finalAmount(price), i18n.language)}
      </span>
    </span>
  );
}

/** Short text form for tight places (sticky summary bar). */
export function usePriceText(price: DisplayPrice | null | undefined) {
  const { t, i18n } = useLocale();
  if (!price) return null;
  return price.amount === 0 ? t("free") : formatLira(finalAmount(price), i18n.language);
}
