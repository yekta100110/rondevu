import { ErrorWithCode } from "@rondevu/lib/errors";
import type { PrismaClient } from "@rondevu/prisma";
import { prisma as defaultPrisma } from "@rondevu/prisma";
import { getTeamPermissionService } from "../di/TeamPermissionService.container";
import type { ConfirmationChannel } from "../lib/teamBookingConfig";
import {
  readTeamBookingConfig,
  resolveServiceConfirmationChannel,
  writeTeamBookingConfig,
} from "../lib/teamBookingConfig";

export type PublicTeamServiceBookingConfig = {
  confirmationChannel: ConfirmationChannel;
  requiresVerification: boolean;
};

export type PublicTeamBookingConfigDto = {
  allowAnyStaff: boolean;
  services: Record<number, PublicTeamServiceBookingConfig>;
};

export class TeamBookingConfigService {
  constructor(private readonly prismaClient: PrismaClient = defaultPrisma) {}

  async getAllowAnyStaff(teamId: number): Promise<boolean> {
    const team = await this.prismaClient.team.findUnique({
      where: { id: teamId },
      select: { metadata: true },
    });
    return readTeamBookingConfig(team?.metadata).allowAnyStaff;
  }

  async updateAllowAnyStaff(actorId: number, teamId: number, allowAnyStaff: boolean) {
    const access = await getTeamPermissionService().resolveTeamAccessForUser(actorId, teamId);
    if (!access || (access.staffRole !== "OWNER" && access.staffRole !== "ADMIN")) {
      throw ErrorWithCode.Factory.Forbidden("team_admin_required");
    }

    const team = await this.prismaClient.team.findUnique({
      where: { id: teamId },
      select: { id: true, metadata: true },
    });
    if (!team) {
      throw ErrorWithCode.Factory.NotFound("team_not_found");
    }

    const updated = await this.prismaClient.team.update({
      where: { id: teamId },
      data: {
        metadata: writeTeamBookingConfig(team.metadata, { allowAnyStaff }),
      },
      select: { id: true, slug: true },
    });

    return { ...updated, allowAnyStaff };
  }

  async getPublicBookingConfig(teamId: number): Promise<PublicTeamBookingConfigDto | null> {
    const team = await this.prismaClient.team.findFirst({
      where: { id: teamId, parentId: null, isOrganization: false },
      select: {
        id: true,
        metadata: true,
        eventTypes: {
          where: { hidden: false },
          select: {
            id: true,
            metadata: true,
            bookingFields: true,
            requiresBookerEmailVerification: true,
          },
        },
      },
    });

    if (!team) return null;

    const { allowAnyStaff } = readTeamBookingConfig(team.metadata);
    const services: Record<number, PublicTeamServiceBookingConfig> = {};

    for (const eventType of team.eventTypes) {
      const confirmationChannel = resolveServiceConfirmationChannel(
        eventType.bookingFields,
        eventType.metadata
      );
      services[eventType.id] = {
        confirmationChannel,
        requiresVerification: Boolean(eventType.requiresBookerEmailVerification),
      };
    }

    return {
      allowAnyStaff,
      services,
    };
  }
}

let singleton: TeamBookingConfigService | null = null;

export function getTeamBookingConfigService(): TeamBookingConfigService {
  if (!singleton) {
    singleton = new TeamBookingConfigService();
  }
  return singleton;
}
