import { buildGatherResponseTwiml, buildVoiceConfirmationTwiml } from "@rondevu/lib/twilioVoice";
import {
  buildGatherResponsePromptText,
  buildVoiceConfirmationPromptText,
  getAdminVoiceConfigOverview,
  getVoiceProvider,
  type VoiceFlowPreview,
} from "@rondevu/lib/voice";
import { z } from "zod";
import type { TrpcSessionUser } from "../../../types";

export const ZVerifyVoiceConfigSchema = z
  .object({
    provider: z.enum(["twilio", "netgsm"]).optional(),
  })
  .optional();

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

export type TVerifyVoiceConfigSchema = z.infer<typeof ZVerifyVoiceConfigSchema>;
export type TPreviewVoiceTwimlSchema = z.infer<typeof ZPreviewVoiceTwimlSchema>;
export type TSendTestVoiceCallSchema = z.infer<typeof ZSendTestVoiceCallSchema>;

export async function getVoiceConfigHandler(_opts: { ctx: { user: TrpcSessionUser } }) {
  return getAdminVoiceConfigOverview();
}

export async function verifyVoiceConfigHandler(opts: {
  ctx: { user: TrpcSessionUser };
  input?: TVerifyVoiceConfigSchema;
}) {
  const provider = getVoiceProvider(opts.input?.provider);
  return provider.verifyAccount();
}

export async function previewVoiceTwimlHandler({
  input,
}: {
  ctx: { user: TrpcSessionUser };
  input: TPreviewVoiceTwimlSchema;
}): Promise<VoiceFlowPreview> {
  const provider = getVoiceProvider();
  const summary = provider.getConfigSummary();
  const gatherActionUrl = provider.buildTestGatherUrl(summary.webhookBaseUrl, input.businessName);

  const outboundText = buildVoiceConfirmationPromptText({
    businessName: input.businessName,
    customerName: input.customerName || undefined,
    timeLabel: input.timeLabel,
  });
  const digit1Text = buildGatherResponsePromptText({ digit: "1", businessName: input.businessName });
  const digit2Text = buildGatherResponsePromptText({ digit: "2", businessName: input.businessName });
  const invalidDigitText = buildGatherResponsePromptText({
    digit: "9",
    businessName: input.businessName,
    hasRetry: true,
  });

  const outboundTwiml = provider.supportsRawTwiml
    ? buildVoiceConfirmationTwiml({
        businessName: input.businessName,
        customerName: input.customerName || undefined,
        timeLabel: input.timeLabel,
        gatherActionUrl,
      })
    : null;
  const digit1Twiml = provider.supportsRawTwiml
    ? buildGatherResponseTwiml({ digit: "1", businessName: input.businessName })
    : null;
  const digit2Twiml = provider.supportsRawTwiml
    ? buildGatherResponseTwiml({ digit: "2", businessName: input.businessName })
    : null;
  const invalidDigitTwiml = provider.supportsRawTwiml
    ? buildGatherResponseTwiml({
        digit: "9",
        businessName: input.businessName,
        retryActionUrl: gatherActionUrl,
      })
    : null;

  return {
    provider: provider.id,
    supportsRawTwiml: provider.supportsRawTwiml,
    gatherActionUrl,
    steps: {
      outbound: { text: outboundText, rawXml: outboundTwiml },
      digit1: { text: digit1Text, rawXml: digit1Twiml },
      digit2: { text: digit2Text, rawXml: digit2Twiml },
      invalidDigit: { text: invalidDigitText, rawXml: invalidDigitTwiml },
    },
    outbound: outboundTwiml ?? outboundText,
    digit1: digit1Twiml ?? digit1Text,
    digit2: digit2Twiml ?? digit2Text,
    invalidDigit: invalidDigitTwiml ?? invalidDigitText,
  };
}

export async function sendTestVoiceCallHandler({
  input,
}: {
  ctx: { user: TrpcSessionUser };
  input: TSendTestVoiceCallSchema;
}) {
  const provider = getVoiceProvider();
  const summary = provider.getConfigSummary();
  const gatherActionUrl = provider.buildTestGatherUrl(summary.webhookBaseUrl, input.businessName);
  const promptText = buildVoiceConfirmationPromptText({
    businessName: input.businessName,
    customerName: input.customerName || undefined,
    timeLabel: input.timeLabel,
  });

  const twiml = provider.supportsRawTwiml
    ? buildVoiceConfirmationTwiml({
        businessName: input.businessName,
        customerName: input.customerName || undefined,
        timeLabel: input.timeLabel,
        gatherActionUrl,
      })
    : undefined;

  const result = await provider.placeCall({
    to: input.phoneNumber,
    twiml,
    promptText,
    gatherActionUrl,
    businessName: input.businessName,
    customerName: input.customerName || undefined,
    timeLabel: input.timeLabel,
    forceSimulation: input.dryRun,
  });

  return {
    ...result,
    providerLabel: provider.label,
    fromNumberMasked: summary.fromNumberMasked,
    gatherActionUrl,
    twiml: twiml ?? null,
  };
}
