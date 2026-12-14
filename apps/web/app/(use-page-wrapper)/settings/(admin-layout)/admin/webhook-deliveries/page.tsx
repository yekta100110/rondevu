import { requireAdminPage } from "@lib/auth/requireAdminPage";
import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";
import { getTranslate } from "app/_utils";
import { WebhookDeliveryAdmin } from "~/settings/admin/WebhookDeliveryAdmin";

export default async function Page() {
  await requireAdminPage("/settings/admin/webhook-deliveries");
  const t = await getTranslate();
  return (
    <SettingsHeader
      title={t("platform_webhook_deliveries")}
      description={t("platform_webhook_deliveries_description")}>
      <WebhookDeliveryAdmin />
    </SettingsHeader>
  );
}
