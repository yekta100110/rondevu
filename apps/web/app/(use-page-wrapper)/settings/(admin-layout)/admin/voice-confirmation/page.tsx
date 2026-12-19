import { requireAdminPage } from "@lib/auth/requireAdminPage";
import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";
import { _generateMetadata, getTranslate } from "app/_utils";
import VoiceConfirmationAdminView from "~/settings/admin/voice-confirmation-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("admin_voice_confirmation"),
    (t) => t("admin_voice_confirmation_description"),
    undefined,
    undefined,
    "/settings/admin/voice-confirmation"
  );

const Page = async () => {
  await requireAdminPage("/settings/admin/voice-confirmation");
  const t = await getTranslate();
  return (
    <SettingsHeader
      title={t("admin_voice_confirmation")}
      description={t("admin_voice_confirmation_description")}>
      <VoiceConfirmationAdminView />
    </SettingsHeader>
  );
};

export default Page;
