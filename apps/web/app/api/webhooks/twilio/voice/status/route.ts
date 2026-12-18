import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { parseTwilioFormParams, verifyTwilioWebhookRequest } from "../_verifyTwilioRequest";

export async function POST(request: NextRequest) {
  const params = await parseTwilioFormParams(request);
  if (!verifyTwilioWebhookRequest(request, params)) {
    return NextResponse.json({ message: "Invalid Twilio signature" }, { status: 403 });
  }

  const callIdRaw = request.nextUrl.searchParams.get("callId");
  const callId = callIdRaw ? Number(callIdRaw) : null;
  const callSid = params.CallSid ?? null;
  const callStatus = params.CallStatus ?? null;

  const result = await getVoiceConfirmationService().handleStatusCallback({
    callId: callId && Number.isInteger(callId) && callId > 0 ? callId : null,
    callSid,
    callStatus,
  });

  return NextResponse.json({ ok: true, ...result });
}
