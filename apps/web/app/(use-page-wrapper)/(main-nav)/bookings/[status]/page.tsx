import { requirePaidAccess } from "@lib/billing/requirePaidAccess";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { FeaturesRepository } from "@rondevu/features/flags/features.repository";
import { TeamPermissionService } from "@rondevu/features/team-rbac/services/TeamPermissionService";
import { parseWorkspaceCookie, WORKSPACE_COOKIE_NAME } from "@rondevu/lib/workspace";
import { prisma } from "@rondevu/prisma";
import type { PageProps } from "app/_types";
import { _generateMetadata, getTranslate } from "app/_utils";
import { ShellMainAppDir } from "app/(use-page-wrapper)/(main-nav)/ShellMainAppDir";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { validStatuses } from "~/bookings/lib/validStatuses";
import BookingsList from "~/bookings/views/bookings-view";

const querySchema = z.object({
  status: z.enum(validStatuses),
});

export const generateMetadata = async ({ params }: { params: Promise<{ status: string }> }) =>
  await _generateMetadata(
    (t) => t("bookings"),
    (t) => t("bookings_description"),
    undefined,
    undefined,
    `/bookings/${(await params).status}`
  );

const Page = async ({ params }: PageProps) => {
  await requirePaidAccess();
  const parsed = querySchema.safeParse(await params);
  if (!parsed.success) {
    redirect("/bookings/upcoming");
  }
  const t = await getTranslate();
  const _headers = await headers();
  const _cookies = await cookies();
  const session = await getServerSession({ req: buildLegacyRequest(_headers, _cookies) });

  if (!session?.user?.id) {
    return redirect("/auth/login");
  }

  const userId = session.user.id;
  const featuresRepository = new FeaturesRepository(prisma);
  const workspacePref = parseWorkspaceCookie(_cookies.get(WORKSPACE_COOKIE_NAME)?.value);
  const workspaceAccess = await new TeamPermissionService(prisma).resolveActiveWorkspaceAccess(
    userId,
    workspacePref
  );
  const canReadOthersBookings =
    workspaceAccess.mode === "team" && workspaceAccess.permissions.canViewAllBookings;

  const bookingsV3Enabled = await featuresRepository.checkIfUserHasFeature(userId, "bookings-v3");

  return (
    <ShellMainAppDir
      {...(!bookingsV3Enabled
        ? {
            heading: t("bookings"),
            subtitle: t("bookings_description"),
          }
        : {})}>
      <BookingsList
        status={parsed.data.status}
        userId={userId}
        permissions={{ canReadOthersBookings }}
        bookingsV3Enabled={bookingsV3Enabled}
      />
    </ShellMainAppDir>
  );
};

export default Page;
