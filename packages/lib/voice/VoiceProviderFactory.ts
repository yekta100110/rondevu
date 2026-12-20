import process from "node:process";
import { NetgsmVoiceProvider } from "./NetgsmVoiceProvider";
import { TwilioVoiceProvider } from "./TwilioVoiceProvider";
import type { AdminVoiceConfigOverview, VoiceProvider, VoiceProviderId } from "./types";

const twilioProvider = new TwilioVoiceProvider();
const netgsmProvider = new NetgsmVoiceProvider();

export function getActiveVoiceProviderId(): VoiceProviderId {
  const raw = process.env.VOICE_PROVIDER?.trim().toLowerCase();
  if (raw === "netgsm") return "netgsm";
  return "twilio";
}

export function getVoiceProvider(providerId?: VoiceProviderId): VoiceProvider {
  const resolved = providerId ?? getActiveVoiceProviderId();
  return resolved === "netgsm" ? netgsmProvider : twilioProvider;
}

export function getAdminVoiceConfigOverview(): AdminVoiceConfigOverview {
  const activeId = getActiveVoiceProviderId();
  const twilioSummary = twilioProvider.getConfigSummary();
  const netgsmSummary = netgsmProvider.getConfigSummary();
  const activeSummary = activeId === "netgsm" ? netgsmSummary : twilioSummary;

  return {
    ...activeSummary,
    providers: {
      twilio: twilioSummary,
      netgsm: netgsmSummary,
    },
  };
}
