import { Injectable } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import * as bcrypt from 'bcrypt';
import { EmailService } from '@/modules/email/email.service';
import { generateToken, hashToken } from '@/common/helpers/crypto.helpers';
import {
  buildPaginationParams,
  resolveDateField,
} from '@/common/helpers/pagination.helpers';
import { AUTH_CONSTANTS } from '@/common/constants/auth.constants';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';
import { PrismaService } from '@/prisma/prisma.service';
import type { PaginationQueryDto } from '@/common/dto/pagination.dto';
import { toPaginatedResult } from '@/common/types/paginated-response.type';

const ALLOWED_USER_SORT = new Set([
  'createdAt',
  'updatedAt',
  'firstName',
  'lastName',
  'email',
]);

const USER_DATE_FIELDS = new Set(['createdAt', 'updatedAt']);

@Injectable()
export class UsersService {
  constructor(
    private readonly emailService: EmailService,
    private readonly userRepo: UserRepository,
    private readonly orgRepo: OrganizationRepository,
    private readonly roleRepo: RoleRepository,
    private readonly verificationTokenRepo: VerificationTokenRepository,
    private readonly refreshTokenRepo: RefreshTokenRepository,
    private readonly prisma: PrismaService,
  ) {}

  private isPrivilegedRole(name?: string | null): boolean {
    return name === 'organization_owner' || name === 'organization_admin';
  }

  async findAll(orgId: string, query: PaginationQueryDto) {
    const { skip, take, orderBy, page, limit } = buildPaginationParams(
      query,
      ALLOWED_USER_SORT,
    );
    const { search } = query;

    const [[data, total], ownerId] = await Promise.all([
      this.userRepo.findMembersPage(orgId, {
        search,
        dateFrom: query.dateFrom,
        dateTo: query.dateTo,
        dateField: resolveDateField(query.dateField, USER_DATE_FIELDS),
        orderBy,
        skip,
        take,
      }),
      this.orgRepo.getOwnerId(orgId),
    ]);

    const usersWithOwner = data.map((u) => ({
      ...u,
      isOwner: u.id === ownerId,
    }));
    return toPaginatedResult(usersWithOwner, total, page, limit);
  }

  async findOne(orgId: string, userId: string) {
    const user = await this.userRepo.findMemberByIdInOrg(userId, orgId);
    if (!user) raise('USER_NOT_IN_ORG');
    return user;
  }

  async create(
    orgId: string,
    data: {
      email: string;
      firstName: string;
      lastName: string;
      password: string;
      roleId?: string;
    },
  ) {
    // Org admins may only hand out organization-scoped roles — never a
    // platform role.
    if (data.roleId) {
      const role = await this.roleRepo.findById(data.roleId);
      if (!role || role.scope !== 'ORGANIZATION') raise('INVALID_ORG_ROLE');
    }

    const existing = await this.userRepo.findByEmail(data.email);
    if (existing) raise('EMAIL_ALREADY_EXISTS');

    const passwordHash = await bcrypt.hash(
      data.password,
      AUTH_CONSTANTS.BCRYPT_ROUNDS,
    );
    const roleId =
      data.roleId ??
      (await this.roleRepo.findByName('organization_member'))?.id;
    if (!roleId) raise('ROLE_CONFIG_MISSING');

    const user = await this.userRepo.createMember({
      email: data.email,
      passwordHash,
      firstName: data.firstName,
      lastName: data.lastName,
      userType: 'ORGANIZATION',
      roleId,
      organizationId: orgId,
      emailVerified: false,
      isActive: true,
    });

    const verificationToken = generateToken();
    const tokenHash = hashToken(verificationToken);
    await this.verificationTokenRepo.create({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(
        Date.now() + AUTH_CONSTANTS.VERIFICATION_TOKEN_TTL_MS,
      ),
    });
    await this.userRepo.resetVerificationResend(user.id);
    await this.emailService.sendVerificationEmail(
      data.email,
      verificationToken,
    );

    return user;
  }

  async update(
    orgId: string,
    userId: string,
    data: {
      firstName?: string;
      lastName?: string;
      email?: string;
      isActive?: boolean;
      roleId?: string;
    },
  ) {
    const org = await this.orgRepo.findById(orgId);
    if (!org) raise('ORG_NOT_FOUND');

    if (org.ownerId === userId && data.isActive !== undefined)
      raise('CANNOT_CHANGE_OWNER_STATUS');

    let newRoleName: string | null | undefined;
    if (data.roleId) {
      if (org.ownerId === userId) raise('CANNOT_CHANGE_OWNER_ROLE');
      const role = await this.roleRepo.findById(data.roleId);
      if (!role || role.scope !== 'ORGANIZATION') raise('INVALID_ORG_ROLE');
      newRoleName = role.name;
    }

    const user = await this.userRepo.findActiveInOrg(userId, orgId);
    if (!user) raise('USER_NOT_IN_ORG');

    // Enforce last-admin invariant: never demote/deactivate the final owner/admin
    const fullMember = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, role: { select: { name: true } } },
    });
    const currentRoleName = fullMember?.role?.name ?? null;
    const currentIsPriv =
      this.isPrivilegedRole(currentRoleName) && (fullMember?.isActive ?? true);
    const willBePriv = (() => {
      const roleName =
        newRoleName !== undefined ? newRoleName : currentRoleName;
      const active =
        data.isActive !== undefined
          ? data.isActive
          : (fullMember?.isActive ?? true);
      return this.isPrivilegedRole(roleName) && active;
    })();
    if (currentIsPriv && !willBePriv) {
      const adminCount = await this.prisma.user.count({
        where: {
          organizationId: orgId,
          deletedAt: null,
          isActive: true,
          role: { name: { in: ['organization_owner', 'organization_admin'] } },
        },
      });
      if (adminCount <= 1) raise('LAST_ADMIN_REQUIRED');
    }

    return this.userRepo.update(userId, data);
  }

  async remove(orgId: string, userId: string) {
    const org = await this.orgRepo.findById(orgId);
    if (!org) raise('ORG_NOT_FOUND');

    if (org.ownerId === userId) raise('CANNOT_REMOVE_OWNER');

    const member = await this.userRepo.findActiveInOrg(userId, orgId);
    if (!member) raise('USER_NOT_IN_ORG');

    const fullMember = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isActive: true, role: { select: { name: true } } },
    });
    if (
      this.isPrivilegedRole(fullMember?.role?.name) &&
      (fullMember?.isActive ?? true)
    ) {
      const adminCount = await this.prisma.user.count({
        where: {
          organizationId: orgId,
          deletedAt: null,
          isActive: true,
          role: { name: { in: ['organization_owner', 'organization_admin'] } },
        },
      });
      if (adminCount <= 1) raise('LAST_ADMIN_REQUIRED');
    }

    await this.userRepo.softDelete(userId);
    return { message: 'User removed' };
  }

  async resetPassword(orgId: string, userId: string, newPassword: string) {
    const user = await this.userRepo.findActiveInOrg(userId, orgId);
    if (!user) raise('USER_NOT_IN_ORG');

    const passwordHash = await bcrypt.hash(
      newPassword,
      AUTH_CONSTANTS.BCRYPT_ROUNDS,
    );
    await this.userRepo.updatePassword(userId, passwordHash);
    await this.refreshTokenRepo.revokeAllForUser(userId);
    return { message: 'Password reset successfully' };
  }
}
