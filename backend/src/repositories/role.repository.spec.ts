import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '@/prisma/prisma.service';
import { RoleRepository } from './role.repository';

describe('RoleRepository', () => {
  let repo: RoleRepository;
  let prisma: {
    role: {
      findUnique: jest.Mock;
      findMany: jest.Mock;
    };
    rolePermission: {
      findMany: jest.Mock;
    };
  };

  beforeEach(async () => {
    prisma = {
      role: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      rolePermission: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [RoleRepository, { provide: PrismaService, useValue: prisma }],
    }).compile();

    repo = module.get(RoleRepository);
  });

  describe('findByName', () => {
    it('returns null when role not found', async () => {
      prisma.role.findUnique.mockResolvedValue(null);
      await expect(repo.findByName('admin')).resolves.toBeNull();
    });

    it('returns the role when found', async () => {
      const role = { id: 'r1', name: 'admin' };
      prisma.role.findUnique.mockResolvedValue(role);
      await expect(repo.findByName('admin')).resolves.toEqual(role);
      expect(prisma.role.findUnique).toHaveBeenCalledWith({
        where: { name: 'admin' },
      });
    });
  });

  describe('findById', () => {
    it('returns null when not found', async () => {
      prisma.role.findUnique.mockResolvedValue(null);
      await expect(repo.findById('r1')).resolves.toBeNull();
    });

    it('returns the role when found', async () => {
      const role = { id: 'r1', name: 'admin' };
      prisma.role.findUnique.mockResolvedValue(role);
      await expect(repo.findById('r1')).resolves.toEqual(role);
    });
  });

  describe('findOrganizationRoles', () => {
    it('returns roles scoped to ORGANIZATION', async () => {
      const roles = [{ id: 'r1', name: 'member', scope: 'ORGANIZATION' }];
      prisma.role.findMany.mockResolvedValue(roles);
      const result = await repo.findOrganizationRoles();
      expect(result).toEqual(roles);
      expect(prisma.role.findMany).toHaveBeenCalledWith({
        where: { scope: 'ORGANIZATION' },
        select: { id: true, name: true, scope: true, description: true },
        orderBy: { name: 'asc' },
      });
    });
  });

  describe('findPermissionKeysByRoleId', () => {
    it('returns permission keys for a role', async () => {
      prisma.rolePermission.findMany.mockResolvedValue([
        { permission: { key: 'rfq:create' } },
        { permission: { key: 'rfq:read' } },
      ]);
      const keys = await repo.findPermissionKeysByRoleId('r1');
      expect(keys).toEqual(['rfq:create', 'rfq:read']);
    });

    it('returns empty array when no permissions', async () => {
      prisma.rolePermission.findMany.mockResolvedValue([]);
      await expect(repo.findPermissionKeysByRoleId('r1')).resolves.toEqual([]);
    });
  });

  describe('findAll', () => {
    it('returns all roles with permissions', async () => {
      const roles = [{ id: 'r1', name: 'admin', rolePermissions: [] }];
      prisma.role.findMany.mockResolvedValue(roles);
      const result = await repo.findAll();
      expect(result).toEqual(roles);
      expect(prisma.role.findMany).toHaveBeenCalledWith({
        include: {
          rolePermissions: { include: { permission: true } },
        },
        orderBy: { name: 'asc' },
      });
    });
  });
});
