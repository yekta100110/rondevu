import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { _generateMetadata } from "app/_utils";
import { ShellMainAppDir } from "app/(use-page-wrapper)/(main-nav)/ShellMainAppDir";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import CustomersView from "~/dashboard/views/customers-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("dash_customers_page_title"),
    (t) => t("dash_customers_page_desc"),
    undefined,
    undefined,
    "/musteriler"
  );

const Page = async () => {
  await requirePaidAccess();
  const _headers = await headers();
  const _cookies = await cookies();

  const session = await getServerSession({
    req: buildLegacyRequest(_headers, _cookies),
  });
  if (!session?.user?.id) {
    return redirect("/auth/login");
  }

  return (
    <ShellMainAppDir>
      <CustomersView />
    </ShellMainAppDir>
  );
};

export default Page;
