import { randomBytes } from "node:crypto";

import dayjs from "@rondevu/dayjs";
import { WEBAPP_URL } from "@rondevu/lib/constants";
import { ErrorWithCode } from "@rondevu/lib/errors";
import { slugify } from "@rondevu/lib/slugify";
import { MembershipRole } from "@rondevu/prisma/enums";
import type { DisplayPrice } from "@rondevu/prisma/zod-utils";
import { displayPriceSchema } from "@rondevu/prisma/zod-utils";

import { createManagedStaffEmail, isManagedStaffEmail } from "../lib/managedStaff";
import type { BookingOrder } from "../lib/teamSettings";
import { readTeamSettings, writeTeamSettings } from "../lib/teamSettings";
import type { WorkingHours } from "../lib/workingHours";
import { DEFAULT_WORKING_HOURS, fromAvailabilityRows, toAvailabilityRows } from "../lib/workingHours";
import type { TeamRepository } from "../repositories/TeamRepository";

export type StaffKind = "owner" | "invited" | "managed";

export type TeamStaffDto = {
  id: number;
  name: string;
  email: string | null;
  avatarUrl: string | null;
  title: string;
  role: "OWNER" | "ADMIN" | "MEMBER";
  kind: StaffKind;
  /** Invitation sent but the person has not joined yet; they are not bookable until then. */
  pending: boolean;
  todayCount: number;
  serviceIds: number[];
  workingHours: WorkingHours | null;
};

export type TeamServiceDto = {
  id: number;
  title: string;
  slug: string;
  length: number;
  hidden: boolean;
  price: DisplayPrice | null;
  hostIds: number[];
};

export type TeamOverviewDto = {
  team: {
    id: number;
    name: string;
    slug: string;
    bio: string | null;
    logoUrl: string | null;
    bookingOrder: BookingOrder;
    publicPath: string;
  };
  viewerRole: "OWNER" | "ADMIN";
  staff: TeamStaffDto[];
  services: TeamServiceDto[];
};

export type PendingInviteDto = { teamId: number; name: string; logoUrl: string | null };

export type PublicTeamStaffDto = {
  id: number;
  name: string;
  avatarUrl: string | null;
  title: string;
  serviceIds: number[];
};

export type PublicTeamServiceDto = {
  id: number;
  title: string;
  slug: string;
  length: number;
  description: string | null;
  price: DisplayPrice | null;
  hostIds: number[];
  locations: unknown;
};

export type PublicTeamDto = {
  id: number;
  ownerId: number | null;
  name: string;
  slug: string;
  bio: string | null;
  logoUrl: string | null;
  brandColor: string | null;
  darkBrandColor: string | null;
  theme: string | null;
  bookingOrder: BookingOrder;
  staff: PublicTeamStaffDto[];
  services: PublicTeamServiceDto[];
};

export interface TeamEffects {
  uploadAvatar(input: { userId: number; data: string }): Promise<string>;
  uploadLogo(input: { teamId: number; data: string }): Promise<string>;
  sendInvite(input: {
    to: string;
    teamName: string;
    inviterName: string;
    joinLink: string;
    locale: string;
    hasAccount: boolean;
  }): Promise<void>;
}

export interface ITeamServiceDeps {
  teamRepository: TeamRepository;
}

const INVITE_TTL_DAYS = 7;
const SCHEDULE_NAME = "Çalışma saatleri";
const ADMIN_ROLES: ReadonlySet<string> = new Set([MembershipRole.OWNER, MembershipRole.ADMIN]);

const defaultEffects: TeamEffects = {
  async uploadAvatar({ userId, data }) {
    const { uploadAvatar } = await import("@rondevu/lib/server/avatar");
    return uploadAvatar({ userId, avatar: data });
  },
  async uploadLogo({ teamId, data }) {
    const { uploadLogo } = await import("@rondevu/lib/server/avatar");
    return uploadLogo({ teamId, logo: data });
  },
  async sendInvite(input) {
    const [{ sendTeamInviteEmail }, { getTranslation }] = await Promise.all([
      import("@rondevu/emails/organization-email-service"),
      import("@rondevu/i18n/server"),
    ]);
    await sendTeamInviteEmail({
      language: await getTranslation(input.locale, "common"),
      from: input.inviterName,
      to: input.to,
      teamName: input.teamName,
      joinLink: input.joinLink,
      isRondevuMember: input.hasAccount,
      isAutoJoin: false,
      isOrg: false,
      parentTeamName: undefined,
      isExistingUserMovedToOrg: false,
      prevLink: null,
      newLink: null,
    });
  },
};

export function toTeamSlug(value: string): string {
  return slugify(value.replace(/ı/g, "i").replace(/İ/g, "i")).slice(0, 48);
}

function isDataUrl(value: string | null | undefined): value is string {
  return !!value && value.startsWith("data:image/");
}

function parsePrice(metadata: unknown): DisplayPrice | null {
  if (typeof metadata !== "object" || metadata === null) return null;
  const parsed = displayPriceSchema.safeParse((metadata as Record<string, unknown>).displayPrice);
  return parsed.success ? parsed.data : null;
}

export class TeamService {
  constructor(
    private readonly deps: ITeamServiceDeps,
    private readonly effects: TeamEffects = defaultEffects
  ) {}

  private get repo() {
    return this.deps.teamRepository;
  }

  private async assertAdmin(teamId: number, actorId: number) {
    const membership = await this.repo.findMembership({ teamId, userId: actorId });
    if (!membership?.accepted || !ADMIN_ROLES.has(membership.role)) {
      throw ErrorWithCode.Factory.Forbidden("team_forbidden");
    }
    return membership;
  }

  private async findTargetMember(teamId: number, staffId: number) {
    const members = await this.repo.listMembers(teamId);
    const member = members.find((m) => m.user.id === staffId);
    if (!member) throw ErrorWithCode.Factory.NotFound("team_staff_not_found");
    return { member, members };
  }

  private async requireTeam(teamId: number) {
    const team = await this.repo.findById(teamId);
    if (!team) throw ErrorWithCode.Factory.NotFound("team_not_found");
    return team;
  }

  async listPendingInvites(actorId: number): Promise<PendingInviteDto[]> {
    const rows = await this.repo.findPendingInvites(actorId);
    return rows.map((row) => ({ teamId: row.teamId, name: row.team.name, logoUrl: row.team.logoUrl }));
  }

  async getOverview(actorId: number, teamId?: number): Promise<TeamOverviewDto | null> {
    const administered = await this.repo.findAdministeredTeamIds(actorId);
    const membership = teamId ? administered.find((m) => m.teamId === teamId) : administered[0];
    if (!membership) {
      if (teamId) throw ErrorWithCode.Factory.Forbidden("team_forbidden");
      return null;
    }

    const team = await this.requireTeam(membership.teamId);
    const settings = readTeamSettings(team.metadata);
    const [members, services] = await Promise.all([
      this.repo.listMembers(team.id),
      this.repo.listServices(team.id),
    ]);

    const today = dayjs().tz(team.timeZone || "Europe/Istanbul").startOf("day");
    const counts = await this.repo.countBookingsByUser({
      userIds: members.map((m) => m.user.id),
      from: today.toDate(),
      to: today.add(1, "day").toDate(),
    });

    const serviceIdsByUser = new Map<number, number[]>();
    for (const service of services) {
      for (const host of service.hosts) {
        const list = serviceIdsByUser.get(host.userId) ?? [];
        list.push(service.id);
        serviceIdsByUser.set(host.userId, list);
      }
    }

    const managedScheduleIds = members
      .filter((m) => isManagedStaffEmail(m.user.email) && m.user.defaultScheduleId)
      .map((m) => m.user.defaultScheduleId as number);
    const hoursBySchedule = new Map<number, WorkingHours>();
    await Promise.all(
      managedScheduleIds.map(async (scheduleId) => {
        hoursBySchedule.set(scheduleId, fromAvailabilityRows(await this.repo.findScheduleAvailability(scheduleId)));
      })
    );

    const staff: TeamStaffDto[] = members.map((m) => {
      const managed = isManagedStaffEmail(m.user.email);
      const kind: StaffKind = m.role === MembershipRole.OWNER ? "owner" : managed ? "managed" : "invited";
      const awaitingSignup = m.user.invitedTo === team.id && !m.user.password;
      return {
        id: m.user.id,
        name: m.user.name || m.user.email,
        email: managed ? null : m.user.email,
        avatarUrl: m.user.avatarUrl,
        title: settings.staffTitles[String(m.user.id)] ?? "",
        role: m.role,
        kind,
        pending: !m.accepted || (kind === "invited" && awaitingSignup),
        todayCount: counts.get(m.user.id) ?? 0,
        serviceIds: serviceIdsByUser.get(m.user.id) ?? [],
        workingHours:
          managed && m.user.defaultScheduleId ? (hoursBySchedule.get(m.user.defaultScheduleId) ?? []) : null,
      };
    });

    return {
      team: {
        id: team.id,
        name: team.name,
        slug: team.slug ?? "",
        bio: team.bio,
        logoUrl: team.logoUrl,
        bookingOrder: settings.bookingOrder,
        publicPath: `/team/${team.slug ?? ""}`,
      },
      viewerRole: membership.role === MembershipRole.OWNER ? "OWNER" : "ADMIN",
      staff,
      services: services.map((s) => ({
        id: s.id,
        title: s.title,
        slug: s.slug,
        length: s.length,
        hidden: s.hidden,
        price: parsePrice(s.metadata),
        hostIds: s.hosts.map((h) => h.userId),
      })),
    };
  }

  async create(actorId: number, input: { name: string; slug: string; bookingOrder?: BookingOrder }) {
    const slug = toTeamSlug(input.slug || input.name);
    if (!slug) throw ErrorWithCode.Factory.BadRequest("team_slug_invalid");
    if ((await this.repo.countOwnedTeams(actorId)) > 0) {
      throw ErrorWithCode.Factory.BadRequest("team_already_exists");
    }
    if (await this.repo.isSlugTaken(slug)) throw ErrorWithCode.Factory.BadRequest("team_slug_taken");

    const owner = await this.repo.findUserById(actorId);
    if (!owner) throw ErrorWithCode.Factory.NotFound("user_not_found");

    return this.repo.createWithOwner({
      name: input.name.trim(),
      slug,
      ownerId: actorId,
      // The public team page wears the owner's own brand colour.
      brandColor: owner.brandColor,
      darkBrandColor: owner.darkBrandColor,
      timeZone: owner.timeZone,
      metadata: writeTeamSettings(null, { bookingOrder: input.bookingOrder ?? "service" }),
    });
  }

  async update(
    actorId: number,
    input: {
      teamId: number;
      name?: string;
      slug?: string;
      bio?: string | null;
      logo?: string | null;
      bookingOrder?: BookingOrder;
    }
  ) {
    await this.assertAdmin(input.teamId, actorId);
    const team = await this.requireTeam(input.teamId);

    let slug: string | undefined;
    if (input.slug !== undefined) {
      slug = toTeamSlug(input.slug);
      if (!slug) throw ErrorWithCode.Factory.BadRequest("team_slug_invalid");
      if (slug !== team.slug && (await this.repo.isSlugTaken(slug, team.id))) {
        throw ErrorWithCode.Factory.BadRequest("team_slug_taken");
      }
    }

    let logoUrl: string | null | undefined;
    if (input.logo === null) logoUrl = null;
    else if (isDataUrl(input.logo)) logoUrl = await this.effects.uploadLogo({ teamId: team.id, data: input.logo });

    return this.repo.update(team.id, {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(slug !== undefined ? { slug } : {}),
      ...(input.bio !== undefined ? { bio: input.bio } : {}),
      ...(logoUrl !== undefined ? { logoUrl } : {}),
      ...(input.bookingOrder
        ? {
            metadata: writeTeamSettings(team.metadata, { bookingOrder: input.bookingOrder }),
          }
        : {}),
    });
  }

  private async saveTitle(teamId: number, staffId: number, title: string | null) {
    const team = await this.requireTeam(teamId);
    const titles = { ...readTeamSettings(team.metadata).staffTitles };
    if (title?.trim()) titles[String(staffId)] = title.trim();
    else delete titles[String(staffId)];
    await this.repo.update(teamId, {
      metadata: writeTeamSettings(team.metadata, { staffTitles: titles }),
    });
  }

  private async validServiceIds(teamId: number, ids: number[]) {
    const unique = Array.from(new Set(ids));
    const valid = await this.repo.findTeamEventTypeIds({ teamId, ids: unique });
    if (valid.length !== unique.length) throw ErrorWithCode.Factory.Forbidden("team_service_forbidden");
    return valid;
  }

  async addManagedStaff(
    actorId: number,
    input: {
      teamId: number;
      name: string;
      title?: string;
      avatar?: string | null;
      workingHours?: WorkingHours;
      eventTypeIds?: number[];
    }
  ) {
    await this.assertAdmin(input.teamId, actorId);
    const team = await this.requireTeam(input.teamId);
    const actor = await this.repo.findUserById(actorId);
    const eventTypeIds = await this.validServiceIds(team.id, input.eventTypeIds ?? []);

    let hours = input.workingHours;
    if (!hours?.length && actor?.defaultScheduleId) {
      hours = fromAvailabilityRows(await this.repo.findScheduleAvailability(actor.defaultScheduleId));
    }
    if (!hours?.length) hours = DEFAULT_WORKING_HOURS;

    const created = await this.repo.createManagedStaff({
      teamId: team.id,
      name: input.name.trim(),
      email: createManagedStaffEmail(),
      avatarUrl: null,
      timeZone: team.timeZone || actor?.timeZone || "Europe/Istanbul",
      locale: actor?.locale ?? "tr",
      scheduleName: SCHEDULE_NAME,
      availability: toAvailabilityRows(hours),
    });

    if (isDataUrl(input.avatar)) {
      const avatarUrl = await this.effects.uploadAvatar({ userId: created.id, data: input.avatar });
      await this.repo.updateUser(created.id, { avatarUrl });
    }
    if (input.title) await this.saveTitle(team.id, created.id, input.title);
    if (eventTypeIds.length) {
      const memberId =
        created.membershipId ??
        (await this.repo.findMembership({ teamId: team.id, userId: created.id }))?.id ??
        null;
      await this.repo.setHostsForUser({ teamId: team.id, userId: created.id, memberId, eventTypeIds });
    }
    return { id: created.id };
  }

  async updateStaff(
    actorId: number,
    input: {
      teamId: number;
      staffId: number;
      name?: string;
      title?: string | null;
      avatar?: string | null;
      workingHours?: WorkingHours;
      role?: "ADMIN" | "MEMBER";
    }
  ) {
    const actorMembership = await this.assertAdmin(input.teamId, actorId);
    const { member } = await this.findTargetMember(input.teamId, input.staffId);
    const managed = isManagedStaffEmail(member.user.email);

    const touchesProfile =
      input.name !== undefined || input.avatar !== undefined || input.workingHours !== undefined;
    // People with their own account keep control of their name, photo and calendar.
    if (touchesProfile && !managed) throw ErrorWithCode.Factory.Forbidden("team_staff_not_managed");

    if (input.role !== undefined) {
      if (actorMembership.role !== MembershipRole.OWNER || member.role === MembershipRole.OWNER || managed) {
        throw ErrorWithCode.Factory.Forbidden("team_role_forbidden");
      }
      await this.repo.updateMembershipRole({ teamId: input.teamId, userId: input.staffId, role: input.role });
    }

    if (input.name !== undefined || input.avatar !== undefined) {
      let avatarUrl: string | null | undefined;
      if (input.avatar === null) avatarUrl = null;
      else if (isDataUrl(input.avatar)) {
        avatarUrl = await this.effects.uploadAvatar({ userId: input.staffId, data: input.avatar });
      }
      await this.repo.updateUser(input.staffId, {
        ...(input.name !== undefined ? { name: input.name.trim() } : {}),
        ...(avatarUrl !== undefined ? { avatarUrl } : {}),
      });
    }

    if (input.workingHours !== undefined) {
      await this.repo.replaceDefaultScheduleAvailability({
        userId: input.staffId,
        scheduleId: member.user.defaultScheduleId,
        scheduleName: SCHEDULE_NAME,
        timeZone: member.user.timeZone,
        availability: toAvailabilityRows(input.workingHours),
      });
    }

    if (input.title !== undefined) await this.saveTitle(input.teamId, input.staffId, input.title);
    return { id: input.staffId };
  }

  async removeStaff(actorId: number, input: { teamId: number; staffId: number }) {
    const actorMembership = await this.assertAdmin(input.teamId, actorId);
    const { member } = await this.findTargetMember(input.teamId, input.staffId);
    if (member.role === MembershipRole.OWNER) throw ErrorWithCode.Factory.BadRequest("team_cannot_remove_owner");
    if (member.role === MembershipRole.ADMIN && actorMembership.role !== MembershipRole.OWNER) {
      throw ErrorWithCode.Factory.Forbidden("team_role_forbidden");
    }

    // Deleting a user cascades to their bookings, so staff with history are only detached from the team.
    const canDeleteUser =
      isManagedStaffEmail(member.user.email) && (await this.repo.countBookingsForUser(input.staffId)) === 0;
    if (canDeleteUser) await this.repo.deleteUser(input.staffId);
    else await this.repo.removeMember({ teamId: input.teamId, userId: input.staffId });

    await this.saveTitle(input.teamId, input.staffId, null);
    return { id: input.staffId };
  }

  private async issueInvite(input: {
    teamId: number;
    teamName: string;
    email: string;
    actorId: number;
    hasAccount: boolean;
  }) {
    const actor = await this.repo.findUserById(input.actorId);
    let joinLink = `${WEBAPP_URL}/ekip`;
    if (!input.hasAccount) {
      const token = randomBytes(32).toString("hex");
      await this.repo.createInviteToken({
        identifier: input.email,
        token,
        expires: dayjs().add(INVITE_TTL_DAYS, "day").toDate(),
        teamId: input.teamId,
      });
      // The signup page prefixes callbackUrl with the app URL itself.
      joinLink = `${WEBAPP_URL}/signup?token=${token}&callbackUrl=ekip`;
    }
    await this.effects.sendInvite({
      to: input.email,
      teamName: input.teamName,
      inviterName: actor?.name || actor?.email || input.teamName,
      joinLink,
      locale: actor?.locale ?? "tr",
      hasAccount: input.hasAccount,
    });
  }

  async inviteMember(
    actorId: number,
    input: { teamId: number; email: string; name?: string; role?: "ADMIN" | "MEMBER" }
  ) {
    const actorMembership = await this.assertAdmin(input.teamId, actorId);
    const team = await this.requireTeam(input.teamId);
    const email = input.email.trim().toLowerCase();
    if (isManagedStaffEmail(email)) throw ErrorWithCode.Factory.BadRequest("team_email_invalid");
    const role =
      input.role === "ADMIN" && actorMembership.role === MembershipRole.OWNER
        ? MembershipRole.ADMIN
        : MembershipRole.MEMBER;

    const existing = await this.repo.findUserByEmail(email);
    if (existing) {
      if (await this.repo.findMembership({ teamId: team.id, userId: existing.id })) {
        throw ErrorWithCode.Factory.BadRequest("team_member_exists");
      }
      // An address invited to another team but never signed up cannot take a second signup token.
      if (!existing.password) throw ErrorWithCode.Factory.BadRequest("team_email_pending_elsewhere");
      await this.repo.createMembership({ teamId: team.id, userId: existing.id, role });
      await this.issueInvite({ teamId: team.id, teamName: team.name, email, actorId, hasAccount: true });
      return { id: existing.id };
    }

    const user = await this.repo.createInvitedUser({ email, name: input.name?.trim() || null, teamId: team.id });
    if (role === MembershipRole.ADMIN) {
      await this.repo.updateMembershipRole({ teamId: team.id, userId: user.id, role });
    }
    await this.issueInvite({ teamId: team.id, teamName: team.name, email, actorId, hasAccount: false });
    return { id: user.id };
  }

  async acceptInvite(actorId: number, input: { teamId: number }) {
    const membership = await this.repo.findMembership({ teamId: input.teamId, userId: actorId });
    if (!membership) throw ErrorWithCode.Factory.NotFound("team_invite_not_found");
    if (!membership.accepted) await this.repo.acceptMembership({ teamId: input.teamId, userId: actorId });
    return { teamId: input.teamId };
  }

  async convertStaffToInvite(actorId: number, input: { teamId: number; staffId: number; email: string }) {
    await this.assertAdmin(input.teamId, actorId);
    const team = await this.requireTeam(input.teamId);
    const { member } = await this.findTargetMember(input.teamId, input.staffId);
    if (!isManagedStaffEmail(member.user.email)) throw ErrorWithCode.Factory.BadRequest("team_staff_not_managed");

    const email = input.email.trim().toLowerCase();
    if (isManagedStaffEmail(email)) throw ErrorWithCode.Factory.BadRequest("team_email_invalid");
    if (await this.repo.findUserByEmail(email)) throw ErrorWithCode.Factory.BadRequest("team_email_in_use");

    // Membership stays accepted and hosts stay in place so the staff member keeps taking bookings
    // while the invitation is open; signup then claims this same user row.
    await this.repo.convertManagedToInvited({ userId: input.staffId, email, teamId: team.id });
    await this.issueInvite({ teamId: team.id, teamName: team.name, email, actorId, hasAccount: false });
    return { id: input.staffId };
  }

  async setStaffServices(actorId: number, input: { teamId: number; staffId: number; eventTypeIds: number[] }) {
    await this.assertAdmin(input.teamId, actorId);
    const { member } = await this.findTargetMember(input.teamId, input.staffId);
    if (!member.accepted) throw ErrorWithCode.Factory.BadRequest("team_staff_pending");
    const eventTypeIds = await this.validServiceIds(input.teamId, input.eventTypeIds);
    await this.repo.setHostsForUser({
      teamId: input.teamId,
      userId: input.staffId,
      memberId: member.id,
      eventTypeIds,
    });
    return { id: input.staffId, eventTypeIds };
  }

  async createService(
    actorId: number,
    input: {
      teamId: number;
      title: string;
      length: number;
      description?: string | null;
      price?: number | null;
      staffIds: number[];
    }
  ) {
    await this.assertAdmin(input.teamId, actorId);
    const members = await this.repo.listMembers(input.teamId);
    const memberByUser = new Map(members.filter((m) => m.accepted).map((m) => [m.user.id, m.id]));
    const hosts = Array.from(new Set(input.staffIds)).map((userId) => {
      const memberId = memberByUser.get(userId);
      if (!memberId) throw ErrorWithCode.Factory.Forbidden("team_staff_forbidden");
      return { userId, memberId };
    });

    const base = toTeamSlug(input.title) || "hizmet";
    let slug = base;
    for (let attempt = 2; await this.repo.isEventTypeSlugTaken({ teamId: input.teamId, slug }); attempt++) {
      if (attempt > 50) throw ErrorWithCode.Factory.BadRequest("team_service_slug_taken");
      slug = `${base}-${attempt}`;
    }

    const metadata =
      typeof input.price === "number"
        ? { displayPrice: { amount: input.price, currency: "TRY" as const } }
        : {};

    return this.repo.createService({
      teamId: input.teamId,
      title: input.title.trim(),
      slug,
      length: input.length,
      description: input.description ?? null,
      metadata,
      hosts,
    });
  }

  async updateService(
    actorId: number,
    input: {
      teamId: number;
      eventTypeId: number;
      title?: string;
      length?: number;
      description?: string | null;
      price?: number | null;
      hidden?: boolean;
    }
  ) {
    await this.assertAdmin(input.teamId, actorId);
    const existing = await this.repo.findServiceById({
      teamId: input.teamId,
      eventTypeId: input.eventTypeId,
    });
    if (!existing) throw ErrorWithCode.Factory.NotFound("team_service_not_found");

    let metadata: Record<string, unknown> | undefined;
    if (input.price !== undefined) {
      const currentMeta =
        typeof existing.metadata === "object" && existing.metadata !== null && !Array.isArray(existing.metadata)
          ? { ...(existing.metadata as Record<string, unknown>) }
          : {};
      if (input.price === null) {
        delete currentMeta.displayPrice;
      } else {
        currentMeta.displayPrice = { amount: input.price, currency: "TRY" as const };
      }
      metadata = currentMeta;
    }

    return this.repo.updateService(existing.id, {
      ...(input.title !== undefined ? { title: input.title.trim() } : {}),
      ...(input.length !== undefined ? { length: input.length } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.hidden !== undefined ? { hidden: input.hidden } : {}),
      ...(metadata !== undefined ? { metadata: metadata as never } : {}),
    });
  }

  async deleteService(actorId: number, input: { teamId: number; eventTypeId: number }) {
    await this.assertAdmin(input.teamId, actorId);
    const existing = await this.repo.findServiceById({
      teamId: input.teamId,
      eventTypeId: input.eventTypeId,
    });
    if (!existing) throw ErrorWithCode.Factory.NotFound("team_service_not_found");
    return this.repo.deleteService(existing.id);
  }

  async getPublicBySlug(slug: string): Promise<PublicTeamDto | null> {
    const team = await this.repo.findPublicBySlug(slug);
    if (!team || !team.slug) return null;

    const settings = readTeamSettings(team.metadata);
    const owner = team.members.find((m) => m.role === MembershipRole.OWNER)?.user ?? null;

    const serviceIdsByUser = new Map<number, number[]>();
    for (const service of team.eventTypes) {
      for (const host of service.hosts) {
        const list = serviceIdsByUser.get(host.userId) ?? [];
        list.push(service.id);
        serviceIdsByUser.set(host.userId, list);
      }
    }

    const staff: PublicTeamStaffDto[] = team.members
      .filter((m) => (serviceIdsByUser.get(m.user.id)?.length ?? 0) > 0)
      .map((m) => ({
        id: m.user.id,
        name: m.user.name || "",
        avatarUrl: m.user.avatarUrl,
        title: settings.staffTitles[String(m.user.id)] ?? "",
        serviceIds: serviceIdsByUser.get(m.user.id) ?? [],
      }))
      .filter((s) => s.name.length > 0);

    const services: PublicTeamServiceDto[] = team.eventTypes
      .filter((s) => s.hosts.length > 0)
      .map((s) => ({
        id: s.id,
        title: s.title,
        slug: s.slug,
        length: s.length,
        description: s.description,
        price: parsePrice(s.metadata),
        hostIds: s.hosts.map((h) => h.userId),
        locations: s.locations,
      }));

    return {
      id: team.id,
      ownerId: owner?.id ?? null,
      name: team.name,
      slug: team.slug,
      bio: team.bio,
      logoUrl: team.logoUrl,
      brandColor: owner?.brandColor ?? team.brandColor,
      darkBrandColor: owner?.darkBrandColor ?? team.darkBrandColor,
      theme: owner?.theme ?? team.theme,
      bookingOrder: settings.bookingOrder,
      staff,
      services,
    };
  }
}
