import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import { buildGatherResponsePromptText } from "@rondevu/lib/voice";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  parseNetgsmWebhookPayload,
  resolveNetgsmAppBaseUrl,
  verifyNetgsmWebhookRequest,
} from "../_verifyNetgsmRequest";

export async function POST(request: NextRequest) {
  const { rawBody, params } = await parseNetgsmWebhookPayload(request);
  if (!verifyNetgsmWebhookRequest(request, rawBody)) {
    return NextResponse.json({ ok: false, message: "Invalid NetGSM webhook signature" }, { status: 403 });
  }

  const digit =
    params.digit ??
    params.dtmf ??
    params.Digits ??
    params.tus ??
    request.nextUrl.searchParams.get("digit") ??
    request.nextUrl.searchParams.get("Digits");

  if (request.nextUrl.searchParams.get("test") === "1") {
    const businessName = request.nextUrl.searchParams.get("businessName")?.trim() || undefined;
    const cleanDigit = digit?.trim();
    const promptText = buildGatherResponsePromptText({
      digit: cleanDigit,
      businessName,
      hasRetry: cleanDigit !== "1" && cleanDigit !== "2",
    });
    return NextResponse.json({
      ok: true,
      test: true,
      digit: cleanDigit ?? null,
      promptText,
    });
  }

  const callIdRaw = request.nextUrl.searchParams.get("callId") ?? params.callId;
  const callId = callIdRaw ? Number(callIdRaw) : null;
  const callSid =
    params.bulkid ?? params.jobid ?? params.uniqueid ?? params.callSid ?? params.CallSid ?? null;

  const result = await getVoiceConfirmationService().handleGatherCallback({
    callId: callId && Number.isInteger(callId) && callId > 0 ? callId : null,
    callSid,
    digit,
    appBaseUrl: resolveNetgsmAppBaseUrl(request),
  });

  return NextResponse.json({
    ok: true,
    status: result.status,
    promptText: result.promptText,
  });
}
