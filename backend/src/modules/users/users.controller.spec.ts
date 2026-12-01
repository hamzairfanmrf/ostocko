import { Test, TestingModule } from '@nestjs/testing';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { ForbiddenException } from '@nestjs/common';

describe('UsersController', () => {
  let controller: UsersController;
  let usersService: jest.Mocked<UsersService>;

  beforeEach(async () => {
    const mockUsersService = {
      findAll: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
      resetPassword: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockUsersService }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    usersService = module.get(UsersService);
  });

  function userWithOrg(orgId = 'org-1'): any {
    return { id: 'u1', organizationId: orgId };
  }

  function userWithoutOrg(): any {
    return { id: 'u1', organizationId: null };
  }

  describe('findAll', () => {
    it('throws ForbiddenException when user has no org', () => {
      expect(() => controller.findAll(userWithoutOrg(), {})).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to usersService.findAll', async () => {
      usersService.findAll.mockResolvedValue({
        data: [],
        total: 0,
        page: 1,
        limit: 20,
        totalPages: 0,
      });
      const user = userWithOrg();
      await controller.findAll(user, { page: 1, limit: 20 });
      expect(usersService.findAll).toHaveBeenCalledWith('org-1', {
        page: 1,
        limit: 20,
      });
    });
  });

  describe('findOne', () => {
    it('throws ForbiddenException when user has no org', () => {
      expect(() => controller.findOne(userWithoutOrg(), 'user-2')).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to usersService.findOne', async () => {
      usersService.findOne.mockResolvedValue({ id: 'user-2' } as any);
      await controller.findOne(userWithOrg(), 'user-2');
      expect(usersService.findOne).toHaveBeenCalledWith('org-1', 'user-2');
    });
  });

  describe('create', () => {
    it('throws ForbiddenException when user has no org', () => {
      const dto: any = {
        email: 'new@test.com',
        firstName: 'A',
        lastName: 'B',
        password: 'pass',
      };
      expect(() => controller.create(userWithoutOrg(), dto)).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to usersService.create', async () => {
      const dto: any = {
        email: 'new@test.com',
        firstName: 'A',
        lastName: 'B',
        password: 'pass',
      };
      usersService.create.mockResolvedValue({ id: 'u-new' } as any);
      await controller.create(userWithOrg(), dto);
      expect(usersService.create).toHaveBeenCalledWith('org-1', dto);
    });
  });

  describe('update', () => {
    it('throws ForbiddenException when user has no org', () => {
      expect(() => controller.update(userWithoutOrg(), 'u2', {})).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to usersService.update', async () => {
      usersService.update.mockResolvedValue({ id: 'u2' } as any);
      await controller.update(userWithOrg(), 'u2', { firstName: 'Updated' });
      expect(usersService.update).toHaveBeenCalledWith('org-1', 'u2', {
        firstName: 'Updated',
      });
    });
  });

  describe('resetPassword', () => {
    it('throws ForbiddenException when user has no org', () => {
      expect(() =>
        controller.resetPassword(userWithoutOrg(), 'u2', {
          newPassword: 'newpass',
        }),
      ).toThrow(ForbiddenException);
    });

    it('delegates to usersService.resetPassword', async () => {
      usersService.resetPassword.mockResolvedValue({
        message: 'Password reset successfully',
      });
      await controller.resetPassword(userWithOrg(), 'u2', {
        newPassword: 'newpass',
      });
      expect(usersService.resetPassword).toHaveBeenCalledWith(
        'org-1',
        'u2',
        'newpass',
      );
    });
  });

  describe('remove', () => {
    it('throws ForbiddenException when user has no org', () => {
      expect(() => controller.remove(userWithoutOrg(), 'u2')).toThrow(
        ForbiddenException,
      );
    });

    it('delegates to usersService.remove', async () => {
      usersService.remove.mockResolvedValue({ message: 'User removed' });
      await controller.remove(userWithOrg(), 'u2');
      expect(usersService.remove).toHaveBeenCalledWith('org-1', 'u2');
    });
  });
});
