import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { raise } from '@/common/errors/app-errors';
import { AuthService } from './auth.service';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { Public } from '@/common/decorators/public.decorator';
import { TenantOpen } from '@/common/decorators/tenant-open.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ResendVerificationEmailDto } from './dto/resend-verification.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  buildCookieConfig,
  type CookieConfig,
} from '@/common/cookie/cookie-options.factory';
import type { User } from '@db';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly isProduction: boolean;
  private readonly cookieDomain?: string;

  constructor(
    private readonly authService: AuthService,
    private readonly settingsCache: SettingsCacheService,
    private readonly config: ConfigService,
  ) {
    this.isProduction = this.config.get<string>('NODE_ENV') === 'production';
    this.cookieDomain = this.config.get<string>('COOKIE_DOMAIN') ?? undefined;
  }

  /**
   * Build cookie options per request so the cookie is scoped to the domain
   * actually calling the API. In development, when the request origin is
   * cross-site (e.g. a frontend tunneled via ngrok), SameSite=None + Secure
   * is applied so the browser stores and returns the cookie. Same-site
   * requests (localhost) keep the lenient Lax / non-secure behaviour.
   */
  private buildCookies(req?: Request): CookieConfig {
    let crossSite = false;
    if (!this.isProduction && req?.headers?.origin) {
      try {
        const originHost = new URL(req.headers.origin).hostname;
        crossSite = originHost !== req.hostname;
      } catch {
        crossSite = false;
      }
    }
    return buildCookieConfig(this.isProduction, this.cookieDomain, crossSite);
  }

  @Public()
  @Get('public-settings')
  @ApiOperation({ summary: 'Get public platform settings' })
  async getPublicSettings() {
    const settings = await this.settingsCache.getSettings();
    return {
      allowSelfRegistration: settings.allowSelfRegistration,
      requireEmailVerification: settings.requireEmailVerification,
      maintenanceMode: settings.maintenanceMode,
      maintenanceMessage: settings.maintenanceMessage,
      platformName: settings.platformName,
    };
  }

  @Public()
  @Post('signup')
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Sign up' })
  signup(@Body() dto: SignupDto) {
    return this.authService.signup(dto);
  }

  @Public()
  @Post('login')
  @Throttle({ default: { ttl: 60000, limit: 50 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in' })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    const result = await this.authService.login(dto);

    const cookies = this.buildCookies(req);
    res.cookie('access_token', result.accessToken, cookies.accessToken);
    res.cookie('refresh_token', result.refreshToken, cookies.refreshToken);

    return {
      user: result.user,
      isFirstLogin: result.isFirstLogin,
      // Only on the login that completes two-step setup; shown once.
      ...(result.recoveryCodes && { recoveryCodes: result.recoveryCodes }),
    };
  }

  @Post('logout')
  @TenantOpen()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out' })
  async logout(
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
    @Req() req?: Request,
  ) {
    await this.authService.logout(user.id);

    const cookies = this.buildCookies(req);
    res.cookie('access_token', '', cookies.clearAccessToken);
    res.cookie('refresh_token', '', cookies.clearRefreshToken);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Refresh token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const requestCookies = (
      req as Request & { cookies?: Record<string, string> }
    ).cookies;
    const token = (requestCookies?.refresh_token as string | undefined) ?? null;

    if (!token) {
      raise('MISSING_REFRESH_TOKEN');
    }

    const result = await this.authService.refresh(token);

    const cookies = this.buildCookies(req);
    res.cookie('access_token', result.accessToken, cookies.accessToken);
    res.cookie('refresh_token', result.refreshToken, cookies.refreshToken);

    return { user: result.user };
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify email' })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto.token);
  }

  @Public()
  @Post('resend-verification')
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resend email verification link' })
  resendVerification(@Body() dto: ResendVerificationEmailDto) {
    return this.authService.resendVerificationEmail(dto.email);
  }

  @Public()
  @Post('forgot-password')
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Public()
  @Post('reset-password')
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.password);
  }

  @Get('me')
  @TenantOpen()
  @ApiOperation({ summary: 'Get current user' })
  getMe(@CurrentUser() user: User) {
    return this.authService.getMe(user.id);
  }

  @Patch('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update current user' })
  updateProfile(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
    return this.authService.updateProfile(user.id, dto);
  }
}
