import { beforeEach, describe, expect, it, vi } from "vitest";
import { readPolarBillingConfig } from "../lib/config";
import { PolarSdkGateway } from "../lib/PolarSdkGateway";
import type { CreateCheckoutRequest, PolarBillingConfig } from "../lib/types";

const createCheckoutMock = vi.fn();

vi.mock("@polar-sh/sdk/2026-10", () => ({
  createPolar: vi.fn(() => ({
    checkouts: {
      create: createCheckoutMock,
    },
  })),
  errors: {
    AlreadyCanceledSubscription: class AlreadyCanceledSubscription extends Error {},
  },
}));

const BASE_CONFIG: PolarBillingConfig = {
  accessToken: "polar_oat_test_token",
  webhookSecret: "polar_whs_test",
  server: "production",
  products: {
    MONTHLY: "prod_monthly",
    YEARLY: "prod_yearly",
  },
};

const BASE_INPUT: CreateCheckoutRequest = {
  productId: "prod_monthly",
  externalCustomerId: "42",
  customerEmail: "user@example.com",
  customerName: "  Ayşe Yılmaz  ",
  successUrl: "https://rondevu.org/billing/success?checkout_id={CHECKOUT_ID}",
  returnUrl: "https://rondevu.org/settings/my-account/billing",
  locale: "tr",
  allowTrial: true,
  trialInterval: "day",
  trialIntervalCount: 7,
};

describe("readPolarBillingConfig", () => {
  it("strips surrounding quotes and whitespace from env values", () => {
    const config = readPolarBillingConfig({
      POLAR_ACCESS_TOKEN: ' "polar_oat_quoted" ',
      POLAR_WEBHOOK_SECRET: "'polar_whs_quoted'",
      POLAR_SERVER: "production",
      POLAR_PRODUCT_MONTHLY: '"prod_m"',
      POLAR_PRODUCT_YEARLY: " prod_y ",
    });

    expect(config.accessToken).toBe("polar_oat_quoted");
    expect(config.webhookSecret).toBe("polar_whs_quoted");
    expect(config.server).toBe("production");
    expect(config.products).toEqual({ MONTHLY: "prod_m", YEARLY: "prod_y" });
  });
});

describe("PolarSdkGateway.createCheckout", () => {
  beforeEach(() => {
    createCheckoutMock.mockReset();
  });

  it("sends 7-day trial parameters and trims customerName", async () => {
    createCheckoutMock.mockResolvedValueOnce({ url: "https://polar.sh/checkout/ok" });
    const gateway = new PolarSdkGateway(BASE_CONFIG);

    const result = await gateway.createCheckout(BASE_INPUT);

    expect(result).toEqual({ url: "https://polar.sh/checkout/ok" });
    expect(createCheckoutMock).toHaveBeenCalledTimes(1);
    expect(createCheckoutMock).toHaveBeenCalledWith(
      expect.objectContaining({
        products: ["prod_monthly"],
        customer_email: "user@example.com",
        customer_name: "Ayşe Yılmaz",
        allow_trial: true,
        trial_interval: "day",
        trial_interval_count: 7,
      })
    );
  });

  it("normalizes blank customerName to null", async () => {
    createCheckoutMock.mockResolvedValueOnce({ url: "https://polar.sh/checkout/blank-name" });
    const gateway = new PolarSdkGateway(BASE_CONFIG);

    await gateway.createCheckout({ ...BASE_INPUT, customerName: "   " });

    expect(createCheckoutMock).toHaveBeenCalledWith(
      expect.objectContaining({
        customer_name: null,
      })
    );
  });

  it("retries without customer_email when Polar rejects the email domain with 422", async () => {
    const validationErr = Object.assign(new Error("RequestValidationError"), {
      statusCode: 422,
      body: {
        error: "RequestValidationError",
        detail: [
          {
            type: "value_error",
            loc: ["body", "CheckoutProductsCreate", "customer_email"],
            msg: "The domain name example.com does not accept email.",
          },
        ],
      },
    });
    createCheckoutMock
      .mockRejectedValueOnce(validationErr)
      .mockResolvedValueOnce({ url: "https://polar.sh/checkout/no-email" });

    const gateway = new PolarSdkGateway(BASE_CONFIG);
    const result = await gateway.createCheckout(BASE_INPUT);

    expect(result).toEqual({ url: "https://polar.sh/checkout/no-email" });
    expect(createCheckoutMock).toHaveBeenCalledTimes(2);
    expect(createCheckoutMock.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        customer_email: null,
        allow_trial: true,
        trial_interval: "day",
        trial_interval_count: 7,
      })
    );
  });

  it("retries with allow_trial=false when Polar rejects trial eligibility", async () => {
    const trialErr = Object.assign(new Error("TrialAlreadyRedeemed"), {
      statusCode: 403,
      body: {
        error: "trial_already_redeemed",
      },
    });
    createCheckoutMock
      .mockRejectedValueOnce(trialErr)
      .mockResolvedValueOnce({ url: "https://polar.sh/checkout/no-trial" });

    const gateway = new PolarSdkGateway(BASE_CONFIG);
    const result = await gateway.createCheckout(BASE_INPUT);

    expect(result).toEqual({ url: "https://polar.sh/checkout/no-trial" });
    expect(createCheckoutMock).toHaveBeenCalledTimes(2);
    expect(createCheckoutMock.mock.calls[1][0]).toEqual(
      expect.objectContaining({
        allow_trial: false,
      })
    );
    expect(createCheckoutMock.mock.calls[1][0]).not.toHaveProperty("trial_interval");
    expect(createCheckoutMock.mock.calls[1][0]).not.toHaveProperty("trial_interval_count");
  });

  it("throws billing_provider_error on 401 without retrying", async () => {
    const authErr = Object.assign(new Error("invalid_token"), {
      statusCode: 401,
    });
    createCheckoutMock.mockRejectedValueOnce(authErr);

    const gateway = new PolarSdkGateway(BASE_CONFIG);
    await expect(gateway.createCheckout(BASE_INPUT)).rejects.toThrow("billing_provider_error");
    expect(createCheckoutMock).toHaveBeenCalledTimes(1);
  });
});
