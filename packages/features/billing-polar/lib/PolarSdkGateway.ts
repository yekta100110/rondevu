import { createPolar, errors, type models } from "@polar-sh/sdk/2026-10";
import { ErrorCode } from "@rondevu/lib/errorCodes";
import { ErrorWithCode } from "@rondevu/lib/errors";
import logger from "@rondevu/lib/logger";
import { mapSubscription } from "./mappers";
import type {
  CreateCheckoutRequest,
  PolarBillingConfig,
  PolarGateway,
  SubscriptionSnapshot,
  SubscriptionUpdateRequest,
} from "./types";

type PolarClient = ReturnType<typeof createPolar>;

const log = logger.getSubLogger({ prefix: ["[billing-polar]"] });

type PolarErrorMeta = {
  statusCode: number | undefined;
  name: string;
  errorType: string | undefined;
  validationFields: string[];
};

function parsePolarErrorBody(error: unknown): Record<string, unknown> | null {
  if (typeof error !== "object" || error === null) return null;
  if ("body" in error && typeof error.body === "object" && error.body !== null) {
    return error.body as Record<string, unknown>;
  }
  if ("message" in error && typeof error.message === "string") {
    const jsonStart = error.message.indexOf("{");
    if (jsonStart !== -1) {
      try {
        const parsed = JSON.parse(error.message.slice(jsonStart));
        if (typeof parsed === "object" && parsed !== null) return parsed as Record<string, unknown>;
      } catch {
        // Ignore unparseable error bodies.
      }
    }
  }
  return null;
}

/** Extracts safe diagnostic metadata (never email/name/input PII) from a Polar SDK error. */
function extractPolarErrorMeta(error: unknown): PolarErrorMeta {
  const statusCode =
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number"
      ? error.statusCode
      : undefined;
  const name = error instanceof Error ? error.name : "unknown";
  const body = parsePolarErrorBody(error);
  const errorType = typeof body?.error === "string" ? body.error : undefined;

  const fields = new Set<string>();
  if (Array.isArray(body?.detail)) {
    for (const item of body.detail) {
      if (typeof item === "object" && item !== null && "loc" in item && Array.isArray(item.loc)) {
        const last = item.loc.at(-1);
        if (typeof last === "string") fields.add(last);
      }
    }
  }

  return { statusCode, name, errorType, validationFields: Array.from(fields) };
}

function isCustomerEmailValidationError(meta: PolarErrorMeta): boolean {
  return meta.statusCode === 422 && meta.validationFields.includes("customer_email");
}

function isTrialRejectedError(meta: PolarErrorMeta): boolean {
  if (meta.statusCode !== 403 && meta.statusCode !== 422) return false;
  if (meta.errorType?.toLowerCase().includes("trial")) return true;
  return meta.validationFields.some((field) => field.toLowerCase().includes("trial"));
}

async function callPolar<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof ErrorWithCode) throw error;
    const meta = extractPolarErrorMeta(error);
    log.error(`Polar ${operation} failed`, {
      statusCode: meta.statusCode,
      name: meta.name,
      ...(meta.errorType ? { errorType: meta.errorType } : {}),
      ...(meta.validationFields.length > 0 ? { validationFields: meta.validationFields } : {}),
      ...(meta.statusCode === 401 ? { hint: "Verify POLAR_ACCESS_TOKEN matches POLAR_SERVER" } : {}),
    });
    throw new ErrorWithCode(ErrorCode.InternalServerError, "billing_provider_error");
  }
}

function toSdkUpdate(request: SubscriptionUpdateRequest): models.SubscriptionUpdate {
  switch (request.kind) {
    case "changeProduct":
      return { product_id: request.productId, proration_behavior: request.prorationBehavior };
    case "cancelAtPeriodEnd":
      return { cancel_at_period_end: request.value };
    case "clearPendingUpdate":
      return { pending_update: null };
  }
}

export class PolarSdkGateway implements PolarGateway {
  private client: PolarClient | null = null;

  constructor(private readonly config: PolarBillingConfig) {}

  private getClient(): PolarClient {
    if (this.client) return this.client;
    if (!this.config.accessToken) {
      throw new ErrorWithCode(ErrorCode.InternalServerError, "billing_not_configured");
    }
    this.client = createPolar({ accessToken: this.config.accessToken, environment: this.config.server });
    return this.client;
  }

  async createCheckout(input: CreateCheckoutRequest): Promise<{ url: string }> {
    const buildPayload = (opts: { customerEmail: string | null; allowTrial: boolean }) => ({
      products: [input.productId],
      external_customer_id: input.externalCustomerId,
      customer_email: opts.customerEmail,
      customer_name: input.customerName?.trim() || null,
      success_url: input.successUrl,
      return_url: input.returnUrl,
      locale: input.locale,
      allow_trial: opts.allowTrial,
      ...(opts.allowTrial && input.trialInterval && input.trialIntervalCount
        ? {
            trial_interval: input.trialInterval,
            trial_interval_count: input.trialIntervalCount,
          }
        : {}),
      metadata: { userId: input.externalCustomerId },
    });

    const checkout = await callPolar("checkouts.create", async () => {
      let customerEmail = input.customerEmail;
      let allowTrial = input.allowTrial ?? true;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          return await this.getClient().checkouts.create(buildPayload({ customerEmail, allowTrial }));
        } catch (error) {
          const meta = extractPolarErrorMeta(error);
          if (customerEmail !== null && isCustomerEmailValidationError(meta)) {
            log.warn("Polar rejected customer_email; retrying checkout without prefilled email");
            customerEmail = null;
            continue;
          }
          if (allowTrial && isTrialRejectedError(meta)) {
            log.warn("Polar rejected trial on checkout; retrying with allow_trial=false");
            allowTrial = false;
            continue;
          }
          throw error;
        }
      }

      return this.getClient().checkouts.create(buildPayload({ customerEmail, allowTrial }));
    });
    return { url: checkout.url };
  }

  async updateSubscription(
    subscriptionId: string,
    request: SubscriptionUpdateRequest
  ): Promise<SubscriptionSnapshot> {
    const subscription = await callPolar("subscriptions.update", () =>
      this.getClient().subscriptions.update(subscriptionId, toSdkUpdate(request))
    );
    return mapSubscription(subscription);
  }

  async createCustomerPortalUrl(input: { externalCustomerId: string; returnUrl: string }): Promise<string> {
    const session = await callPolar("customerSessions.create", () =>
      this.getClient().customerSessions.create({
        external_customer_id: input.externalCustomerId,
        return_url: input.returnUrl,
      })
    );
    return session.customer_portal_url;
  }

  async listSubscriptionsByExternalCustomerId(externalCustomerId: string): Promise<SubscriptionSnapshot[]> {
    return callPolar("subscriptions.list", async () => {
      const snapshots: SubscriptionSnapshot[] = [];
      for await (const subscription of this.getClient().subscriptions.iterList({
        external_customer_id: externalCustomerId,
        limit: 100,
      })) {
        snapshots.push(mapSubscription(subscription));
      }
      return snapshots;
    });
  }

  async revokeSubscription(subscriptionId: string): Promise<SubscriptionSnapshot> {
    return callPolar("subscriptions.revoke", async () => {
      const client = this.getClient();
      try {
        return mapSubscription(await client.subscriptions.revoke(subscriptionId));
      } catch (error) {
        // A retried webhook may find the subscription already ended; that is the outcome we wanted.
        if (error instanceof errors.AlreadyCanceledSubscription) {
          return mapSubscription(await client.subscriptions.get(subscriptionId));
        }
        throw error;
      }
    });
  }
}
