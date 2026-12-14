import { requireAuthenticatedSession } from "@lib/billing/requirePaidAccess";
import { _generateMetadata } from "app/_utils";
import { getTranslate } from "app/_utils";

import SettingsHeader from "@rondevu/features/settings/appDir/SettingsHeader";

import PasswordViewWrapper from "~/settings/security/password-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("password"),
    (t) => t("password_description"),
    undefined,
    undefined,
    "/settings/security/password"
  );

const Page = async () => {
  await requireAuthenticatedSession({ callbackUrl: "/settings/security/password" });
  const t = await getTranslate();

  return (
    <SettingsHeader title={t("password")} description={t("password_description")} borderInShellHeader={true}>
      <PasswordViewWrapper />
    </SettingsHeader>
  );
};

export default Page;
