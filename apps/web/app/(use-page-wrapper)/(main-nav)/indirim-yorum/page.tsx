import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { _generateMetadata } from "app/_utils";
import { ShellMainAppDir } from "app/(use-page-wrapper)/(main-nav)/ShellMainAppDir";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import IncentivesReviewsView from "~/dashboard/views/incentives-reviews-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("dash_nav_incentives_reviews"),
    (t) => t("incentives_page_desc"),
    undefined,
    undefined,
    "/indirim-yorum"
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
      <IncentivesReviewsView />
    </ShellMainAppDir>
  );
};

export default Page;
