import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { _generateMetadata } from "app/_utils";
import { ShellMainAppDir } from "app/(use-page-wrapper)/(main-nav)/ShellMainAppDir";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import CashView from "~/dashboard/views/cash-view";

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
      <CashView />
    </ShellMainAppDir>
  );
};

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("dash_cash_page_title"),
    (t) => t("dash_cash_page_desc"),
    undefined,
    undefined,
    "/kasa"
  );

export default Page;
