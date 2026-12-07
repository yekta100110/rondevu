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
    (t) => t("feedback_tab_label"),
    (t) => t("feedback_empty_desc"),
    undefined,
    undefined,
    "/musteriler/geri-bildirim"
  );

const FeedbackPage = async () => {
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
      <CustomersView initialTab="feedback" />
    </ShellMainAppDir>
  );
};

export default FeedbackPage;
