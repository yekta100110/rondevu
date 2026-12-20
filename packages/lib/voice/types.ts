export type VoiceProviderId = "twilio" | "netgsm";

export interface VoiceConfigCheckItem {
  key: string;
  label: string;
  ok: boolean;
  value?: string | null;
  envHint?: string | null;
}

export interface AdminVoiceConfigSummary {
  provider: VoiceProviderId;
  providerLabel: string;
  mode: "live" | "simulation";
  configured: boolean;
  forcedSimulation: boolean;
  fromNumberMasked: string | null;
  webhookBaseUrl: string;
  missingCount: number;
  checks: VoiceConfigCheckItem[];
  supportsRawTwiml: boolean;
}

export interface AdminVoiceConfigOverview extends AdminVoiceConfigSummary {
  providers: Record<VoiceProviderId, AdminVoiceConfigSummary>;
}

export interface VoiceProviderVerification {
  ok: boolean;
  provider: VoiceProviderId;
  accountStatus?: string;
  accountType?: string;
  friendlyName?: string;
  fromNumberMasked?: string | null;
  fromNumberMatch?: "incoming_voice" | "incoming_no_voice" | "outgoing_caller_id" | "not_found";
  incomingVoiceCount?: number;
  verifiedCallerIdCount?: number;
  balance?: string | null;
  error?: string;
}

export interface VoicePromptStepPreview {
  text: string;
  rawXml?: string | null;
}

export interface VoiceFlowPreview {
  provider: VoiceProviderId;
  supportsRawTwiml: boolean;
  gatherActionUrl: string;
  steps: {
    outbound: VoicePromptStepPreview;
    digit1: VoicePromptStepPreview;
    digit2: VoicePromptStepPreview;
    invalidDigit: VoicePromptStepPreview;
  };
  outbound: string;
  digit1: string;
  digit2: string;
  invalidDigit: string;
}

export interface VoiceOutboundCallInput {
  to: string;
  callId?: number;
  appBaseUrl?: string;
  twimlUrl?: string;
  twiml?: string;
  gatherActionUrl?: string;
  statusCallbackUrl?: string;
  promptText?: string;
  businessName?: string;
  customerName?: string | null;
  timeLabel?: string;
  forceSimulation?: boolean;
}

export interface VoiceOutboundCallResult {
  success: boolean;
  provider: VoiceProviderId;
  mode: "live" | "simulation";
  legacyMode: "twilio" | "netgsm" | "simulation";
  callSid?: string;
  normalizedTo?: string;
  error?: string;
}

export interface VoiceWebhookUrls {
  outboundUrl: string;
  gatherUrl: string;
  statusUrl: string;
}

export interface VoiceProvider {
  readonly id: VoiceProviderId;
  readonly label: string;
  readonly supportsRawTwiml: boolean;

  isConfigured(): boolean;
  isSimulationMode(): boolean;
  getConfigSummary(): AdminVoiceConfigSummary;
  verifyAccount(fetchImpl?: typeof fetch): Promise<VoiceProviderVerification>;
  buildWebhookUrls(params: { callId: number; appBaseUrl: string }): VoiceWebhookUrls;
  buildTestGatherUrl(baseUrl: string, businessName: string): string;
  placeCall(input: VoiceOutboundCallInput, fetchImpl?: typeof fetch): Promise<VoiceOutboundCallResult>;
}
