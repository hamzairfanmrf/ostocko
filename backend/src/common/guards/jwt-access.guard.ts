import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { raise } from '@/common/errors/app-errors';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '@/common/decorators/public.decorator';
import { PrismaService } from '@/prisma/prisma.service';
import type { JwtPayload } from '@/common/types/authenticated-user.type';

@Injectable()
export class JwtAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const request = ctx
      .switchToHttp()
      .getRequest<Request & { user: unknown }>();
    const token = this.extractToken(request);

    if (!token) raise('MISSING_AUTH_TOKEN');

    const secret = this.config.getOrThrow<string>('JWT_SECRET');

    let payload: JwtPayload;
    try {
      payload = this.jwtService.verify(token, { secret });
    } catch {
      raise('INVALID_ACCESS_TOKEN');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub, deletedAt: null },
      include: {
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            type: true,
            status: true,
            email: true,
            phone: true,
            address: true,
            city: true,
            state: true,
            pinCode: true,
            country: true,
            currency: true,
            discoveryScope: true,
            verification: {
              select: {
                status: true,
                verificationDeadline: true,
              },
            },
          },
        },
        role: {
          select: { id: true, name: true, scope: true },
        },
      },
    });

    if (!user) raise('SESSION_INVALID');

    if (!user.isActive) raise('ACCOUNT_DEACTIVATED');

    request.user = user;
    return true;
  }

  private extractToken(request: Request): string | null {
    const auth = request.headers['authorization'];
    if (auth?.startsWith('Bearer ')) return auth.slice(7);

    const cookies = (request as Request & { cookies?: Record<string, string> })
      .cookies;
    return (cookies?.access_token ?? null) as string | null;
  }
}
