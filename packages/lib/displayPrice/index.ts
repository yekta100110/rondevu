import type { DisplayPrice } from "@rondevu/prisma/zod-utils";

export type { DisplayPrice };

/** True when the discount exists and its last day (Europe/Istanbul) has not passed. */
export function isDiscountActive(price: DisplayPrice | null | undefined, now: Date = new Date()): boolean {
  const d = price?.discount;
  if (!price || !d || price.amount <= 0) return false;
  if (d.kind === "percent" && (d.value <= 0 || d.value >= 100)) return false;
  if (d.kind === "fixed" && d.value >= price.amount) return false;
  if (!d.until) return true;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(now);
  return today <= d.until;
}

/** Price the attendee pays after an active discount, in whole lira, never below zero. */
export function finalAmount(price: DisplayPrice | null | undefined, now: Date = new Date()): number {
  if (!price) return 0;
  if (!isDiscountActive(price, now) || !price.discount) return price.amount;
  const { kind, value } = price.discount;
  return Math.max(0, Math.round(kind === "percent" ? price.amount * (1 - value / 100) : price.amount - value));
}

export function formatLira(amount: number, locale = "tr-TR"): string {
  return `₺${amount.toLocaleString(locale)}`;
}
