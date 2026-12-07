import process from "node:process";
import type { BillingPlanKey, PolarBillingConfig } from "./types";

const emptyToNull = (value: string | undefined) => {
  if (!value) return null;
  const trimmed = value
    .trim()
    .replace(/^(['"])(.*)\1$/, "$2")
    .trim();
  return trimmed !== "" ? trimmed : null;
};

export function readPolarBillingConfig(env: NodeJS.ProcessEnv = process.env): PolarBillingConfig {
  return {
    accessToken: emptyToNull(env.POLAR_ACCESS_TOKEN),
    webhookSecret: emptyToNull(env.POLAR_WEBHOOK_SECRET),
    // Defaulting to sandbox keeps a half-configured environment from charging real cards.
    server: env.POLAR_SERVER === "production" ? "production" : "sandbox",
    products: {
      MONTHLY: emptyToNull(env.POLAR_PRODUCT_MONTHLY),
      YEARLY: emptyToNull(env.POLAR_PRODUCT_YEARLY),
    },
    proProducts: {
      MONTHLY: emptyToNull(env.POLAR_PRODUCT_PRO_MONTHLY),
      YEARLY: emptyToNull(env.POLAR_PRODUCT_PRO_YEARLY),
    },
  };
}

export function planForProduct(config: PolarBillingConfig, productId: string): BillingPlanKey | null {
  if (productId === config.products.MONTHLY || productId === config.proProducts?.MONTHLY) return "MONTHLY";
  if (productId === config.products.YEARLY || productId === config.proProducts?.YEARLY) return "YEARLY";
  return null;
}

export function isProProduct(config: PolarBillingConfig, productId: string | null | undefined): boolean {
  if (!productId || !config.proProducts) return false;
  return productId === config.proProducts.MONTHLY || productId === config.proProducts.YEARLY;
}
