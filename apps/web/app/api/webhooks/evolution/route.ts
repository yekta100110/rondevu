import { timingSafeEqual } from "node:crypto";
import process from "node:process";
import { parseEvolutionOptOut } from "@rondevu/features/whatsapp/lib/parseEvolutionOptOut";
import { WhatsAppConsentRepository } from "@rondevu/features/whatsapp/repositories/WhatsAppConsentRepository";
import logger from "@rondevu/lib/logger";
import { NextResponse } from "next/server";

const log = logger.getSubLogger({ prefix: ["api/webhooks/evolution"] });

function getConfiguredWebhookSecret(): string {
  return (process.env.EVOLUTION_WEBHOOK_SECRET || process.env.RONDEVU_EVOLUTION_WEBHOOK_SECRET || "").trim();
}

function extractPresentedSecret(request: Request): string {
  const ingressHeader = request.headers.get("x-rondevu-evolution-ingress")?.trim();
  if (ingressHeader) return ingressHeader;

  const authHeader = request.headers.get("authorization")?.trim();
  if (authHeader?.toLowerCase().startsWith("bearer ")) {
    return authHeader.slice(7).trim();
  }

  const apiKeyHeader = request.headers.get("apikey")?.trim();
  if (apiKeyHeader) return apiKeyHeader;

  return "";
}

function isAuthorized(request: Request, expectedSecret: string): boolean {
  const received = extractPresentedSecret(request);
  if (!expectedSecret || !received) return false;
  const expectedBuf = Buffer.from(expectedSecret);
  const receivedBuf = Buffer.from(received);
  return expectedBuf.length === receivedBuf.length && timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Direct Evolution API inbound webhook receiver (n8n-independent).
 * Handles authenticated MESSAGES_UPSERT events and revokes WhatsApp consent
 * when an individual user replies with STOP, DUR, or İPTAL.
 */
export async function POST(request: Request) {
  const expectedSecret = getConfiguredWebhookSecret();
  if (!expectedSecret) {
    return NextResponse.json(
      { error: "Evolution webhook secret is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!isAuthorized(request, expectedSecret)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  const body = await request.json().catch(() => null);
  if (body === null) {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const parsed = parseEvolutionOptOut(body);
  if (!parsed.shouldOptOut || !parsed.phoneNumber) {
    return NextResponse.json(
      { processed: true, optOut: false },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const repository = new WhatsAppConsentRepository();
    const revoked = await repository.revokeConsentByPhoneNumber(parsed.phoneNumber);
    return NextResponse.json(
      {
        processed: true,
        optOut: true,
        revoked: true,
        preferencesRevoked: revoked.preferencesRevoked,
        consentsRevoked: revoked.consentsRevoked,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    log.error("Failed to revoke WhatsApp consent from Evolution webhook", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { error: "Failed to process opt-out" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
