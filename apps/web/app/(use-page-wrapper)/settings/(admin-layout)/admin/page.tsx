import { requireAdminPage } from "@lib/auth/requireAdminPage";
import { _generateMetadata } from "app/_utils";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("admin"),
    () => "",
    undefined,
    undefined,
    "/settings/admin"
  );

const Page = async () => {
  await requireAdminPage("/settings/admin");
  return <h1>Admin index</h1>;
};
export default Page;
