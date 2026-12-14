import { requireAdminPage } from "@lib/auth/requireAdminPage";
import { _generateMetadata, getTranslate } from "app/_utils";

import OAuthClientsAdminView from "~/settings/admin/oauth-clients-admin-view";

const Page = async () => {
  await requireAdminPage("/settings/admin/oauth");
  await getTranslate();

  return <OAuthClientsAdminView />;
};

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("oauth_clients_admin"),
    (t) => t("oauth_clients_admin_description"),
    undefined,
    undefined,
    "/settings/admin/oauth"
  );

export default Page;
