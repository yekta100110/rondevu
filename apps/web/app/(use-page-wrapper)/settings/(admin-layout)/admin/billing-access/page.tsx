import { requireAdminPage } from "@lib/auth/requireAdminPage";
import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";
import { _generateMetadata, getTranslate } from "app/_utils";
import BillingAccessAdminView from "~/settings/admin/billing-access-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("billing_manual_access"),
    (t) => t("billing_manual_access_description"),
    undefined,
    undefined,
    "/settings/admin/billing-access"
  );

const Page = async () => {
  await requireAdminPage("/settings/admin/billing-access");

  const t = await getTranslate();
  return (
    <SettingsHeader title={t("billing_manual_access")} description={t("billing_manual_access_description")}>
      <BillingAccessAdminView />
    </SettingsHeader>
  );
};

export default Page;
