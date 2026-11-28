import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { _generateMetadata } from "app/_utils";
import { ShellMainAppDir } from "app/(use-page-wrapper)/(main-nav)/ShellMainAppDir";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import TeamView from "~/team/views/team-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("team"),
    (t) => t("team_meta_description"),
    undefined,
    undefined,
    "/ekip"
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
      <TeamView />
    </ShellMainAppDir>
  );
};

export default Page;
