import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { _generateMetadata } from "app/_utils";
import VoiceConfirmationView from "~/settings/my-account/voice-confirmation-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("voice_settings_title"),
    (t) => t("voice_settings_subtitle"),
    undefined,
    undefined,
    "/settings/my-account/voice-confirmation"
  );

const Page = async () => {
  await requirePaidAccess();
  return <VoiceConfirmationView />;
};

export default Page;
