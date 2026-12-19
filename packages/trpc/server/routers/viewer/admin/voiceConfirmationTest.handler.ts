import {
  buildGatherResponseTwiml,
  buildVoiceConfirmationTwiml,
  getTwilioVoiceConfigSummary,
  placeTwilioVoiceCall,
  verifyTwilioVoiceAccount,
} from "@rondevu/lib/twilioVoice";
import { z } from "zod";
import type { TrpcSessionUser } from "../../../types";

export const ZPreviewVoiceTwimlSchema = z.object({
  businessName: z.string().trim().min(1).max(120).default("rOndevu Test İşletmesi"),
  customerName: z.string().trim().max(80).optional(),
  timeLabel: z.string().trim().min(1).max(40).default("saat 14:30"),
});

export const ZSendTestVoiceCallSchema = z.object({
  phoneNumber: z.string().trim().min(7).max(32),
  businessName: z.string().trim().min(1).max(120).default("rOndevu Test İşletmesi"),
  customerName: z.string().trim().max(80).optional(),
  timeLabel: z.string().trim().min(1).max(40).default("saat 14:30"),
  dryRun: z.boolean().default(true),
});

export type TPreviewVoiceTwimlSchema = z.infer<typeof ZPreviewVoiceTwimlSchema>;
export type TSendTestVoiceCallSchema = z.infer<typeof ZSendTestVoiceCallSchema>;

function buildTestGatherUrl(baseUrl: string, businessName: string): string {
  return `${baseUrl}/api/webhooks/twilio/voice/gather?test=1&businessName=${encodeURIComponent(businessName)}`;
}

export async function getVoiceConfigHandler(_opts: { ctx: { user: TrpcSessionUser } }) {
  return getTwilioVoiceConfigSummary();
}

export async function verifyVoiceConfigHandler(_opts: { ctx: { user: TrpcSessionUser } }) {
  return verifyTwilioVoiceAccount();
}

export async function previewVoiceTwimlHandler({
  input,
}: {
  ctx: { user: TrpcSessionUser };
  input: TPreviewVoiceTwimlSchema;
}) {
  const summary = getTwilioVoiceConfigSummary();
  const gatherActionUrl = buildTestGatherUrl(summary.webhookBaseUrl, input.businessName);

  const outbound = buildVoiceConfirmationTwiml({
    businessName: input.businessName,
    customerName: input.customerName || undefined,
    timeLabel: input.timeLabel,
    gatherActionUrl,
  });

  return {
    gatherActionUrl,
    outbound,
    digit1: buildGatherResponseTwiml({ digit: "1", businessName: input.businessName }),
    digit2: buildGatherResponseTwiml({ digit: "2", businessName: input.businessName }),
    invalidDigit: buildGatherResponseTwiml({
      digit: "9",
      businessName: input.businessName,
      retryActionUrl: gatherActionUrl,
    }),
  };
}

export async function sendTestVoiceCallHandler({
  input,
}: {
  ctx: { user: TrpcSessionUser };
  input: TSendTestVoiceCallSchema;
}) {
  const summary = getTwilioVoiceConfigSummary();
  const gatherActionUrl = buildTestGatherUrl(summary.webhookBaseUrl, input.businessName);
  const twiml = buildVoiceConfirmationTwiml({
    businessName: input.businessName,
    customerName: input.customerName || undefined,
    timeLabel: input.timeLabel,
    gatherActionUrl,
  });

  const result = await placeTwilioVoiceCall({
    to: input.phoneNumber,
    twiml,
    forceSimulation: input.dryRun,
  });

  return {
    ...result,
    fromNumberMasked: summary.fromNumberMasked,
    gatherActionUrl,
    twiml,
  };
}
