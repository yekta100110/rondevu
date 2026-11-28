import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { checkOnboardingRedirect } from "@rondevu/features/auth/lib/onboardingUtils";
import { _generateMetadata } from "app/_utils";
import { ShellMainAppDir } from "app/(use-page-wrapper)/(main-nav)/ShellMainAppDir";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import TodayView from "~/dashboard/views/today-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("today"),
    (t) => t("dash_today_meta_description"),
    undefined,
    undefined,
    "/bugun"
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

  const organizationId = session.user.profile?.organizationId ?? null;
  const onboardingPath = await checkOnboardingRedirect(session.user.id, {
    checkEmailVerification: true,
    organizationId,
  });
  if (onboardingPath) {
    return redirect(onboardingPath);
  }

  return (
    <ShellMainAppDir>
      <TodayView />
    </ShellMainAppDir>
  );
};

export default Page;
