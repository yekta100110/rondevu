import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  parseTwilioFormParams,
  resolveAppBaseUrl,
  verifyTwilioWebhookRequest,
} from "../_verifyTwilioRequest";

const XML_HEADERS = { "Content-Type": "application/xml; charset=utf-8" };

export async function POST(request: NextRequest) {
  const params = await parseTwilioFormParams(request);
  if (!verifyTwilioWebhookRequest(request, params)) {
    return new NextResponse("Invalid Twilio signature", { status: 403 });
  }

  const callIdRaw = request.nextUrl.searchParams.get("callId");
  const callId = callIdRaw ? Number(callIdRaw) : null;
  const digit = params.Digits ?? request.nextUrl.searchParams.get("Digits");
  const callSid = params.CallSid ?? null;

  const { twiml } = await getVoiceConfirmationService().handleGatherCallback({
    callId: callId && Number.isInteger(callId) && callId > 0 ? callId : null,
    callSid,
    digit,
    appBaseUrl: resolveAppBaseUrl(request),
  });

  return new NextResponse(twiml, { status: 200, headers: XML_HEADERS });
}
