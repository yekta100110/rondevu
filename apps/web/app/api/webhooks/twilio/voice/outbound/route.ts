import { getVoiceConfirmationService } from "@rondevu/features/voice-confirmation/di/VoiceConfirmationService.container";
import { buildGatherResponseTwiml } from "@rondevu/lib/twilioVoice";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import {
  parseTwilioFormParams,
  resolveAppBaseUrl,
  verifyTwilioWebhookRequest,
} from "../_verifyTwilioRequest";

const XML_HEADERS = { "Content-Type": "application/xml; charset=utf-8" };

async function handleOutbound(request: NextRequest) {
  const params = request.method === "POST" ? await parseTwilioFormParams(request) : {};
  if (!verifyTwilioWebhookRequest(request, params)) {
    return new NextResponse("Invalid Twilio signature", { status: 403 });
  }

  const callIdRaw = request.nextUrl.searchParams.get("callId");
  const callId = callIdRaw ? Number(callIdRaw) : Number.NaN;
  if (!Number.isInteger(callId) || callId <= 0) {
    return new NextResponse(buildGatherResponseTwiml({ digit: null }), {
      status: 400,
      headers: XML_HEADERS,
    });
  }

  try {
    const twiml = await getVoiceConfirmationService().buildOutboundTwimlForCall(
      callId,
      resolveAppBaseUrl(request)
    );
    return new NextResponse(twiml, { status: 200, headers: XML_HEADERS });
  } catch {
    return new NextResponse(buildGatherResponseTwiml({ digit: null }), {
      status: 404,
      headers: XML_HEADERS,
    });
  }
}

export const POST = handleOutbound;
export const GET = handleOutbound;
