import type { PrismaClient } from "@rondevu/prisma";
import type { Prisma } from "@rondevu/prisma/client";
import { BookingStatus, MembershipRole, SchedulingType } from "@rondevu/prisma/enums";

type AvailabilityRow = { days: number[]; startTime: Date; endTime: Date };

const memberSelect = {
  id: true,
  role: true,
  accepted: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      avatarUrl: true,
      timeZone: true,
      defaultScheduleId: true,
      invitedTo: true,
      password: { select: { userId: true } },
    },
  },
} satisfies Prisma.MembershipSelect;

export class TeamRepository {
  constructor(private readonly prismaClient: PrismaClient) {}

  findMembership({ teamId, userId }: { teamId: number; userId: number }) {
    return this.prismaClient.membership.findUnique({
      where: { userId_teamId: { userId, teamId } },
      select: { id: true, role: true, accepted: true },
    });
  }

  /** Teams the user administers, oldest first, so the panel always opens the same one. */
  findAdministeredTeamIds(userId: number) {
    return this.prismaClient.membership.findMany({
      where: {
        userId,
        accepted: true,
        role: { in: [MembershipRole.OWNER, MembershipRole.ADMIN] },
        team: { isOrganization: false, parentId: null },
      },
      orderBy: { id: "asc" },
      select: { teamId: true, role: true },
    });
  }

  findPendingInvites(userId: number) {
    return this.prismaClient.membership.findMany({
      where: { userId, accepted: false, team: { isOrganization: false } },
      select: { teamId: true, team: { select: { name: true, slug: true, logoUrl: true } } },
    });
  }

  countOwnedTeams(userId: number) {
    return this.prismaClient.membership.count({
      where: { userId, role: MembershipRole.OWNER, team: { isOrganization: false } },
    });
  }

  async isSlugTaken(slug: string, excludeTeamId?: number) {
    const team = await this.prismaClient.team.findFirst({
      where: { slug, parentId: null, ...(excludeTeamId ? { id: { not: excludeTeamId } } : {}) },
      select: { id: true },
    });
    return !!team;
  }

  createWithOwner(data: {
    name: string;
    slug: string;
    ownerId: number;
    brandColor: string | null;
    darkBrandColor: string | null;
    timeZone: string;
    metadata: Prisma.InputJsonObject;
  }) {
    return this.prismaClient.team.create({
      data: {
        name: data.name,
        slug: data.slug,
        brandColor: data.brandColor,
        darkBrandColor: data.darkBrandColor,
        timeZone: data.timeZone,
        metadata: data.metadata,
        members: { create: { userId: data.ownerId, role: MembershipRole.OWNER, accepted: true } },
      },
      select: { id: true, slug: true },
    });
  }

  findById(teamId: number) {
    return this.prismaClient.team.findUnique({
      where: { id: teamId },
      select: {
        id: true,
        name: true,
        slug: true,
        bio: true,
        logoUrl: true,
        brandColor: true,
        metadata: true,
        timeZone: true,
      },
    });
  }

  update(
    teamId: number,
    data: {
      name?: string;
      slug?: string;
      bio?: string | null;
      logoUrl?: string | null;
      metadata?: Prisma.InputJsonObject;
      brandColor?: string | null;
      darkBrandColor?: string | null;
    }
  ) {
    return this.prismaClient.team.update({ where: { id: teamId }, data, select: { id: true, slug: true } });
  }

  listMembers(teamId: number) {
    return this.prismaClient.membership.findMany({
      where: { teamId },
      orderBy: { id: "asc" },
      select: memberSelect,
    });
  }

  listServices(teamId: number) {
    return this.prismaClient.eventType.findMany({
      where: { teamId },
      orderBy: [{ position: "desc" }, { id: "asc" }],
      select: {
        id: true,
        title: true,
        slug: true,
        length: true,
        hidden: true,
        metadata: true,
        hosts: { select: { userId: true } },
      },
    });
  }

  async countBookingsByUser({ userIds, from, to }: { userIds: number[]; from: Date; to: Date }) {
    if (!userIds.length) return new Map<number, number>();
    const rows = await this.prismaClient.booking.groupBy({
      by: ["userId"],
      where: {
        userId: { in: userIds },
        startTime: { gte: from, lt: to },
        status: { in: [BookingStatus.ACCEPTED, BookingStatus.PENDING] },
      },
      _count: { _all: true },
    });
    return new Map(rows.map((row) => [row.userId ?? 0, row._count._all]));
  }

  countBookingsForUser(userId: number) {
    return this.prismaClient.booking.count({ where: { userId } });
  }

  findUserById(userId: number) {
    return this.prismaClient.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        locale: true,
        timeZone: true,
        brandColor: true,
        darkBrandColor: true,
        defaultScheduleId: true,
      },
    });
  }

  findUserByEmail(email: string) {
    return this.prismaClient.user.findUnique({
      where: { email },
      select: { id: true, invitedTo: true, password: { select: { userId: true } } },
    });
  }

  findScheduleAvailability(scheduleId: number) {
    return this.prismaClient.availability.findMany({
      where: { scheduleId },
      select: { days: true, startTime: true, endTime: true, date: true },
    });
  }

  createManagedStaff(data: {
    teamId: number;
    name: string;
    email: string;
    avatarUrl: string | null;
    timeZone: string;
    locale: string | null;
    scheduleName: string;
    availability: AvailabilityRow[];
  }) {
    return this.prismaClient.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name,
          email: data.email,
          avatarUrl: data.avatarUrl,
          timeZone: data.timeZone,
          locale: data.locale,
          completedOnboarding: true,
          metadata: { managedStaff: true },
          teams: { create: { teamId: data.teamId, role: MembershipRole.MEMBER, accepted: true } },
        },
        select: {
          id: true,
          teams: {
            where: { teamId: data.teamId },
            select: { id: true },
            take: 1,
          },
        },
      });
      const schedule = await tx.schedule.create({
        data: {
          userId: user.id,
          name: data.scheduleName,
          timeZone: data.timeZone,
          availability: { create: data.availability.map((row) => ({ ...row, userId: user.id })) },
        },
        select: { id: true },
      });
      await tx.user.update({ where: { id: user.id }, data: { defaultScheduleId: schedule.id } });
      return { id: user.id, membershipId: user.teams[0]?.id ?? null };
    });
  }

  updateUser(userId: number, data: { name?: string; avatarUrl?: string | null }) {
    return this.prismaClient.user.update({ where: { id: userId }, data, select: { id: true } });
  }

  replaceDefaultScheduleAvailability(data: {
    userId: number;
    scheduleId: number | null;
    scheduleName: string;
    timeZone: string;
    availability: AvailabilityRow[];
  }) {
    return this.prismaClient.$transaction(async (tx) => {
      const rows = data.availability.map((row) => ({ ...row, userId: data.userId }));
      if (data.scheduleId) {
        await tx.availability.deleteMany({ where: { scheduleId: data.scheduleId, date: null } });
        await tx.availability.createMany({
          data: rows.map((row) => ({ ...row, scheduleId: data.scheduleId })),
        });
        return data.scheduleId;
      }
      const schedule = await tx.schedule.create({
        data: {
          userId: data.userId,
          name: data.scheduleName,
          timeZone: data.timeZone,
          availability: { create: rows },
        },
        select: { id: true },
      });
      await tx.user.update({ where: { id: data.userId }, data: { defaultScheduleId: schedule.id } });
      return schedule.id;
    });
  }

  updateMembershipRole({ teamId, userId, role }: { teamId: number; userId: number; role: MembershipRole }) {
    return this.prismaClient.membership.update({
      where: { userId_teamId: { userId, teamId } },
      data: { role },
      select: { id: true },
    });
  }

  acceptMembership({ teamId, userId }: { teamId: number; userId: number }) {
    return this.prismaClient.membership.update({
      where: { userId_teamId: { userId, teamId } },
      data: { accepted: true },
      select: { id: true },
    });
  }

  /** Hosts and membership go together so a removed member can never be routed a booking. */
  removeMember({ teamId, userId }: { teamId: number; userId: number }) {
    return this.prismaClient.$transaction([
      this.prismaClient.host.deleteMany({ where: { userId, eventType: { teamId } } }),
      this.prismaClient.membership.delete({ where: { userId_teamId: { userId, teamId } } }),
    ]);
  }

  deleteUser(userId: number) {
    return this.prismaClient.user.delete({ where: { id: userId }, select: { id: true } });
  }

  async findTeamEventTypeIds({ teamId, ids }: { teamId: number; ids: number[] }) {
    if (!ids.length) return [];
    const rows = await this.prismaClient.eventType.findMany({
      where: { teamId, id: { in: ids } },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  setHostsForUser({
    teamId,
    userId,
    memberId,
    eventTypeIds,
  }: {
    teamId: number;
    userId: number;
    memberId: number | null;
    eventTypeIds: number[];
  }) {
    return this.prismaClient.$transaction([
      this.prismaClient.host.deleteMany({
        where: { userId, eventType: { teamId }, eventTypeId: { notIn: eventTypeIds } },
      }),
      this.prismaClient.host.createMany({
        data: eventTypeIds.map((eventTypeId) => ({
          userId,
          eventTypeId,
          ...(memberId ? { memberId } : {}),
          isFixed: false,
        })),
        skipDuplicates: true,
      }),
    ]);
  }

  async isEventTypeSlugTaken({ teamId, slug }: { teamId: number; slug: string }) {
    const row = await this.prismaClient.eventType.findFirst({ where: { teamId, slug }, select: { id: true } });
    return !!row;
  }

  createService(data: {
    teamId: number;
    title: string;
    slug: string;
    length: number;
    description: string | null;
    metadata: Prisma.InputJsonObject;
    hosts: { userId: number; memberId: number }[];
  }) {
    return this.prismaClient.eventType.create({
      data: {
        title: data.title,
        slug: data.slug,
        length: data.length,
        description: data.description,
        metadata: data.metadata,
        schedulingType: SchedulingType.ROUND_ROBIN,
        assignAllTeamMembers: false,
        team: { connect: { id: data.teamId } },
        hosts: {
          createMany: {
            data: data.hosts.map((host) => ({ userId: host.userId, memberId: host.memberId, isFixed: false })),
          },
        },
      },
      select: { id: true, slug: true },
    });
  }

  findServiceById({ teamId, eventTypeId }: { teamId: number; eventTypeId: number }) {
    return this.prismaClient.eventType.findFirst({
      where: { id: eventTypeId, teamId },
      select: { id: true, title: true, slug: true, length: true, description: true, hidden: true, metadata: true },
    });
  }

  updateService(
    eventTypeId: number,
    data: {
      title?: string;
      length?: number;
      description?: string | null;
      hidden?: boolean;
      metadata?: Prisma.InputJsonObject;
    }
  ) {
    return this.prismaClient.eventType.update({
      where: { id: eventTypeId },
      data,
      select: { id: true, slug: true },
    });
  }

  deleteService(eventTypeId: number) {
    return this.prismaClient.eventType.delete({
      where: { id: eventTypeId },
      select: { id: true },
    });
  }

  findPublicBySlug(slug: string) {
    return this.prismaClient.team.findFirst({
      where: { slug, parentId: null, isOrganization: false },
      select: {
        id: true,
        name: true,
        slug: true,
        bio: true,
        logoUrl: true,
        brandColor: true,
        darkBrandColor: true,
        theme: true,
        metadata: true,
        timeZone: true,
        members: {
          where: { accepted: true },
          orderBy: { id: "asc" },
          select: {
            id: true,
            role: true,
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                avatarUrl: true,
                brandColor: true,
                darkBrandColor: true,
                theme: true,
              },
            },
          },
        },
        eventTypes: {
          where: { hidden: false },
          orderBy: [{ position: "desc" }, { id: "asc" }],
          select: {
            id: true,
            title: true,
            slug: true,
            length: true,
            description: true,
            locations: true,
            metadata: true,
            hosts: {
              select: { userId: true },
            },
          },
        },
      },
    });
  }

  createInvitedUser({ email, name, teamId }: { email: string; name: string | null; teamId: number }) {
    return this.prismaClient.user.create({
      data: {
        email,
        name,
        invitedTo: teamId,
        teams: { create: { teamId, role: MembershipRole.MEMBER, accepted: false } },
      },
      select: { id: true },
    });
  }

  createMembership({ teamId, userId, role }: { teamId: number; userId: number; role: MembershipRole }) {
    return this.prismaClient.membership.create({
      data: { teamId, userId, role, accepted: false },
      select: { id: true },
    });
  }

  /** Keeps the user row (bookings, hosts, schedule) and swaps the placeholder for the real address. */
  convertManagedToInvited({ userId, email, teamId }: { userId: number; email: string; teamId: number }) {
    return this.prismaClient.user.update({
      where: { id: userId },
      data: { email, invitedTo: teamId, metadata: { managedStaff: false } },
      select: { id: true },
    });
  }

  createInviteToken(data: { identifier: string; token: string; expires: Date; teamId: number }) {
    return this.prismaClient.verificationToken.create({
      data: { ...data, expiresInDays: 7 },
      select: { id: true },
    });
  }
}
