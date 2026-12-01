import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import { Reflector } from '@nestjs/core';
import type { User } from '@db';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import { ROLES_KEY } from '@/common/decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic === true) return true;

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [ctx.getHandler(), ctx.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = ctx
      .switchToHttp()
      .getRequest<{ user: User & { role?: { name: string } } }>();
    const user = request.user;

    if (!user) raise('NO_AUTHENTICATED_USER');

    const roleName = user.role?.name;

    if (!roleName || !requiredRoles.includes(roleName)) {
      throw new ForbiddenException(
        `Role ${roleName ?? 'none'} is not authorized to access this resource`,
      );
    }

    return true;
  }
}
