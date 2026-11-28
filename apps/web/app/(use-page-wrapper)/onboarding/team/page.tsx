import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { APP_NAME } from "@rondevu/lib/constants";
import { _generateMetadata } from "app/_utils";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { TeamOnboardingView } from "~/onboarding/team/team-onboarding-view";

export const generateMetadata = async () => {
  return await _generateMetadata(
    (t) => `${APP_NAME} - ${t("team_onboarding_title")}`,
    () => "",
    true,
    undefined,
    "/onboarding/team"
  );
};

const ServerPage = async () => {
  await requirePaidAccess();
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });

  if (!session?.user?.id) {
    return redirect("/auth/login");
  }

  const userEmail = session.user.email || "";
  const userName = session.user.name || "";

  return <TeamOnboardingView userEmail={userEmail} userName={userName} />;
};

export default ServerPage;
