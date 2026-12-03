import { prisma } from "@rondevu/prisma";
import { TeamPermissionService } from "../services/TeamPermissionService";

let cachedService: TeamPermissionService | null = null;

export function getTeamPermissionService(): TeamPermissionService {
  if (!cachedService) {
    cachedService = new TeamPermissionService(prisma);
  }
  return cachedService;
}
