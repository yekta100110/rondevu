import { computeTwilioSignature } from "@rondevu/lib/twilioVoice";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildCandidateWebhookUrls,
  resolvePublicRequestUrl,
  verifyTwilioWebhookRequest,
} from "../_verifyTwilioRequest";

const TEST_AUTH_TOKEN = "test-twilio-auth-token-secret";

function createSignedRequest({
  requestUrl,
  signedUrl,
  params,
  headers = {},
  includeSignature = true,
}: {
  requestUrl: string;
  signedUrl: string;
  params: Record<string, string>;
  headers?: Record<string, string>;
  includeSignature?: boolean;
}): NextRequest {
  const body = new URLSearchParams(params).toString();
  const reqHeaders = new Headers({
    "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
    ...headers,
  });

  if (includeSignature) {
    reqHeaders.set("x-twilio-signature", computeTwilioSignature(signedUrl, params, TEST_AUTH_TOKEN));
  }

  return new NextRequest(requestUrl, {
    method: "POST",
    headers: reqHeaders,
    body,
  });
}

describe("_verifyTwilioRequest", () => {
  beforeEach(() => {
    vi.stubEnv("TWILIO_SID", "AC_test_sid");
    vi.stubEnv("TWILIO_TOKEN", TEST_AUTH_TOKEN);
    vi.stubEnv("TWILIO_VOICE_FROM_NUMBER", "+14155553253");
    vi.stubEnv("NEXT_PUBLIC_WEBAPP_URL", "https://rondevu.org");
    vi.stubEnv("TWILIO_VOICE_SIMULATION", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("verifies Twilio signature when NextRequest normalizes %20 spaces to + in query params", () => {
    const twilioSignedUrl =
      "https://rondevu.org/api/webhooks/twilio/voice/gather?test=1&businessName=rOndevu%20Test%20%C4%B0%C5%9Fletmesi";
    const nextNormalizedUrl =
      "http://127.0.0.1:3000/api/webhooks/twilio/voice/gather?test=1&businessName=rOndevu+Test+%C4%B0%C5%9Fletmesi";
    const params = { Digits: "1", CallSid: "CA1234567890", From: "+14155553253", To: "+905521191987" };

    const req = createSignedRequest({
      requestUrl: nextNormalizedUrl,
      signedUrl: twilioSignedUrl,
      params,
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "rondevu.org",
      },
    });

    expect(buildCandidateWebhookUrls(req)).toContain(twilioSignedUrl);
    expect(verifyTwilioWebhookRequest(req, params)).toBe(true);
  });

  it("verifies Twilio signature with RFC 3986 / encodeURIComponent special characters in query params", () => {
    const businessName = "Dr. Ali'nin Kliniği (Merkez)!";
    const twilioSignedUrl = `https://rondevu.org/api/webhooks/twilio/voice/gather?test=1&businessName=${encodeURIComponent(
      businessName
    )}`;
    const nextSearch = new URLSearchParams({ test: "1", businessName }).toString();
    const nextNormalizedUrl = `http://localhost:3000/api/webhooks/twilio/voice/gather?${nextSearch}`;
    const params = { Digits: "1", CallSid: "CA999" };

    const req = createSignedRequest({
      requestUrl: nextNormalizedUrl,
      signedUrl: twilioSignedUrl,
      params,
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "rondevu.org",
      },
    });

    expect(verifyTwilioWebhookRequest(req, params)).toBe(true);
  });

  it("verifies Twilio signature via NEXT_PUBLIC_WEBAPP_URL fallback when proxy headers are missing", () => {
    const twilioSignedUrl =
      "https://rondevu.org/api/webhooks/twilio/voice/gather?test=1&businessName=rOndevu%20Test%20%C4%B0%C5%9Fletmesi";
    const internalRequestUrl =
      "http://rondevu-caldiy:3000/api/webhooks/twilio/voice/gather?test=1&businessName=rOndevu+Test+%C4%B0%C5%9Fletmesi";
    const params = { Digits: "2", CallSid: "CA888" };

    const req = createSignedRequest({
      requestUrl: internalRequestUrl,
      signedUrl: twilioSignedUrl,
      params,
    });

    expect(resolvePublicRequestUrl(req)).toBe(internalRequestUrl);
    expect(verifyTwilioWebhookRequest(req, params)).toBe(true);
  });

  it("verifies standard callId gather webhook behind reverse proxy", () => {
    const twilioSignedUrl = "https://rondevu.org/api/webhooks/twilio/voice/gather?callId=42";
    const params = { Digits: "1", CallSid: "CA42" };

    const req = createSignedRequest({
      requestUrl: "http://127.0.0.1:3000/api/webhooks/twilio/voice/gather?callId=42",
      signedUrl: twilioSignedUrl,
      params,
      headers: {
        "x-forwarded-proto": "https, http",
        "x-forwarded-host": "rondevu.org",
      },
    });

    expect(verifyTwilioWebhookRequest(req, params)).toBe(true);
  });

  it("rejects tampered POST params and missing signature in live mode", () => {
    vi.stubEnv("NODE_ENV", "production");
    const twilioSignedUrl =
      "https://rondevu.org/api/webhooks/twilio/voice/gather?test=1&businessName=rOndevu%20Test";
    const params = { Digits: "1", CallSid: "CA555" };

    const tamperedReq = createSignedRequest({
      requestUrl: "http://127.0.0.1:3000/api/webhooks/twilio/voice/gather?test=1&businessName=rOndevu+Test",
      signedUrl: twilioSignedUrl,
      params,
      headers: {
        "x-forwarded-proto": "https",
        "x-forwarded-host": "rondevu.org",
      },
    });

    expect(verifyTwilioWebhookRequest(tamperedReq, { ...params, Digits: "2" })).toBe(false);

    const unsignedReq = createSignedRequest({
      requestUrl: "http://127.0.0.1:3000/api/webhooks/twilio/voice/gather?test=1&businessName=rOndevu+Test",
      signedUrl: twilioSignedUrl,
      params,
      includeSignature: false,
    });

    expect(verifyTwilioWebhookRequest(unsignedReq, params)).toBe(false);
  });
});
