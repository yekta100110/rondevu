/**
 * Business colour scope for public booking surfaces only (the rOndevu UI itself stays monochrome).
 * `useBrandColors` already writes the owner's brandColor / darkBrandColor (with a contrast-checked
 * text colour) into --rondevu-brand / --rondevu-brand-text; this maps them onto the short names the
 * booking components use. In dark mode the ink is lifted towards white so it stays readable on black.
 */
export const BRAND_SCOPE_CLASS =
  "[--brand:var(--rondevu-brand)] [--brand-fg:var(--rondevu-brand-text)] [--brand-ink:var(--rondevu-brand)] dark:[--brand-ink:color-mix(in_oklab,var(--rondevu-brand)_55%,white)]";

/** Filled business-colour button, hover darkens slightly. */
export const BRAND_BUTTON_CLASS =
  "bg-[var(--brand)] text-[var(--brand-fg)] hover:bg-[color-mix(in_oklab,var(--brand)_88%,black)]";

/** Selected choice card (service, staff). */
export const BRAND_CHOICE_ON_CLASS =
  "border-[var(--brand)] bg-[color-mix(in_oklab,var(--brand)_6%,transparent)] shadow-[0_0_0_1px_var(--brand)]";
