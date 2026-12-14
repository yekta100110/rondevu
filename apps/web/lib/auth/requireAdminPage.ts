import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { getServerSession } from "@rondevu/features/auth/lib/getServerSession";
import { UserPermissionRole } from "@rondevu/prisma/enums";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

export async function requireAdminPage(callbackUrl?: string) {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });

  if (!session?.user) {
    const loginPath = callbackUrl
      ? `/auth/login?callbackUrl=${encodeURIComponent(callbackUrl)}`
      : "/auth/login";
    redirect(loginPath);
  }

  if (session.user.role !== UserPermissionRole.ADMIN) {
    redirect("/settings/my-account/profile");
  }

  return session;
}
