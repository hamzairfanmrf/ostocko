import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import { Reflector } from '@nestjs/core';
import { RoleRepository } from '@/repositories/role.repository';
import { PERMISSIONS_KEY } from '@/common/decorators/permission.decorator';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';

@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly cache = new Map<
    string,
    { keys: string[]; expiresAt: number }
  >();
  private readonly CACHE_TTL = 60_000;

  constructor(
    private readonly reflector: Reflector,
    private readonly roleRepo: RoleRepository,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) return true;

    const request = ctx
      .switchToHttp()
      .getRequest<{ user: { roleId?: string } }>();
    const user = request.user;

    if (!user) raise('NO_AUTHENTICATED_USER');

    if (!user.roleId) raise('NO_ROLE_ASSIGNED');

    const cached = this.cache.get(user.roleId);
    let userPermissionKeys: string[];

    if (cached && cached.expiresAt > Date.now()) {
      userPermissionKeys = cached.keys;
    } else {
      userPermissionKeys = await this.roleRepo.findPermissionKeysByRoleId(
        user.roleId,
      );
      this.cache.set(user.roleId, {
        keys: userPermissionKeys,
        expiresAt: Date.now() + this.CACHE_TTL,
      });
    }

    const missing = requiredPermissions.filter(
      (p) => !userPermissionKeys.includes(p),
    );
    if (missing.length > 0) {
      throw new ForbiddenException(
        `Missing required permissions: ${missing.join(', ')}`,
      );
    }

    return true;
  }
}
