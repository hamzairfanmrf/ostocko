import { Injectable } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';

// ---------------------------------------------------------------------------
// Reusable select / include shapes
// ---------------------------------------------------------------------------

const ROLE_WITH_PERMISSIONS_INCLUDE = {
  rolePermissions: {
    include: {
      permission: true,
    },
  },
} as const;

// ---------------------------------------------------------------------------
// Repository
// ---------------------------------------------------------------------------

@Injectable()
export class RoleRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Find a role by name.
   * Returns null when not found.
   */
  async findByName(name: string) {
    return (await this.prisma.role.findUnique({ where: { name } })) ?? null;
  }

  /**
   * Find a role by id.
   * Returns null when not found.
   */
  async findById(id: string) {
    return (await this.prisma.role.findUnique({ where: { id } })) ?? null;
  }

  /**
   * Return all roles with scope === 'ORGANIZATION', ordered by name ascending.
   * Used when listing assignable roles for org members.
   */
  async findOrganizationRoles() {
    return this.prisma.role.findMany({
      where: { scope: 'ORGANIZATION' },
      select: { id: true, name: true, scope: true, description: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Return the permission keys held by a role.
   * Used by PermissionGuard to check route access.
   */
  async findPermissionKeysByRoleId(roleId: string): Promise<string[]> {
    const rolePermissions = await this.prisma.rolePermission.findMany({
      where: { roleId },
      include: { permission: true },
    });
    return rolePermissions.map((rp) => rp.permission.key);
  }

  /**
   * Return all roles with their rolePermissions and nested permission included.
   * Used by the admin listRoles endpoint.
   */
  async findAll() {
    return this.prisma.role.findMany({
      include: ROLE_WITH_PERMISSIONS_INCLUDE,
      orderBy: { name: 'asc' },
    });
  }
}
