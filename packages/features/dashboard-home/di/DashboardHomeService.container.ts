import { getTeamPermissionService } from "@rondevu/features/team-rbac/di/TeamPermissionService.container";
import { prisma } from "@rondevu/prisma";
import { DashboardHomeRepository } from "../repositories/DashboardHomeRepository";
import { DashboardHomeService } from "../services/DashboardHomeService";

let cachedService: DashboardHomeService | null = null;

export function getDashboardHomeService(): DashboardHomeService {
  if (!cachedService) {
    cachedService = new DashboardHomeService(
      new DashboardHomeRepository(prisma),
      getTeamPermissionService()
    );
  }
  return cachedService;
}
