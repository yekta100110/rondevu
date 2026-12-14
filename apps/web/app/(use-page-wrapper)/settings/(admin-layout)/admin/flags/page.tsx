import { requireAdminPage } from "@lib/auth/requireAdminPage";
import { _generateMetadata, getTranslate } from "app/_utils";

import { FlagListingView } from "@rondevu/web/modules/feature-flags/views/flag-listing-view";
import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("feature_flags"),
    (t) => t("admin_flags_description"),
    undefined,
    undefined,
    "/settings/admin/flags"
  );

const Page = async () => {
  await requireAdminPage("/settings/admin/flags");
  const t = await getTranslate();
  return (
    <SettingsHeader title={t("feature_flags")} description={t("admin_flags_description")}>
      <FlagListingView />
    </SettingsHeader>
  );
};

export default Page;
