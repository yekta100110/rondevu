import dayjs from "@rondevu/dayjs";
import logger from "@rondevu/lib/logger";
import type { PrismaClient } from "@rondevu/prisma";
import { DEFAULT_WEBHOOK_VERSION } from "./interface/IWebhookRepository";
import { postWebhookSafely } from "./postWebhookSafely";
import { createWebhookSignature, jsonParse } from "./sendPayload";

export async function handleWebhookScheduledTriggers(prisma: PrismaClient) {
  await prisma.webhookScheduledTriggers.deleteMany({
    where: {
      startAfter: {
        lte: dayjs().subtract(1, "day").toDate(),
      },
    },
  });
  // get jobs that should be run
  const jobsToRun = await prisma.webhookScheduledTriggers.findMany({
    where: {
      startAfter: {
        lte: dayjs().toDate(),
      },
    },
    select: {
      id: true,
      jobName: true,
      payload: true,
      subscriberUrl: true,
      webhook: {
        select: {
          secret: true,
          version: true,
        },
      },
    },
  });

  const fetchPromises: Promise<void>[] = [];

  // run jobs
  for (const job of jobsToRun) {
    // Fetch the webhook configuration so that we can get the secret.
    let webhook = job.webhook;

    // only needed to support old jobs that don't have the webhook relationship yet
    if (!webhook && job.jobName) {
      const [appId, subscriberId] = job.jobName.split("_");
      try {
        webhook = await prisma.webhook.findUniqueOrThrow({
          where: { id: subscriberId, appId: appId !== "null" ? appId : null },
          select: { secret: true, version: true },
        });
      } catch {
        logger.error(`Error finding webhook for subscriberId: ${subscriberId}, appId: ${appId}`);
      }
    }

    const headers: Record<string, string> = {
      "Content-Type":
        !job.payload || jsonParse(job.payload) ? "application/json" : "application/x-www-form-urlencoded",
      "X-Rondevu-Webhook-Version": webhook?.version ?? DEFAULT_WEBHOOK_VERSION,
    };

    if (webhook) {
      headers["X-Rondevu-Signature-256"] = createWebhookSignature({
        secret: webhook.secret,
        body: job.payload,
      });
    }
    fetchPromises.push(
      (async () => {
        try {
          const status = await postWebhookSafely({
            url: job.subscriberUrl,
            body: job.payload,
            headers,
          });
          if (status >= 200 && status < 300) {
            await prisma.webhookScheduledTriggers.delete({
              where: {
                id: job.id,
              },
            });
          } else {
            logger.error(
              `Webhook trigger for subscriber url ${job.subscriberUrl} returned non-2xx status: ${status}`
            );
          }
        } catch (error) {
          logger.error(
            `Webhook trigger for subscriber url ${job.subscriberUrl} failed with error: ${
              error instanceof Error ? error.message : String(error)
            }`
          );
        }
      })()
    );
  }

  await Promise.allSettled(fetchPromises);
}
