import { Controller, Get, Header } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@/common/decorators/public.decorator';
import { SettingsCacheService } from '@/common/services/settings-cache.service';

@ApiTags('legal')
@Controller('legal')
export class LegalController {
  constructor(private readonly settingsCache: SettingsCacheService) {}

  @Public()
  @Get('privacy')
  @Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  @ApiOperation({ summary: 'Get privacy policy (public)' })
  async getPrivacyPolicy() {
    const s = await this.settingsCache.getSettings();
    return {
      content: s.privacyPolicy ?? null,
      updatedAt: s.privacyPolicyUpdatedAt ?? null,
    };
  }

  @Public()
  @Get('terms')
  @Header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300')
  @ApiOperation({ summary: 'Get terms of service (public)' })
  async getTermsOfService() {
    const s = await this.settingsCache.getSettings();
    return {
      content: s.termsOfService ?? null,
      updatedAt: s.termsOfServiceUpdatedAt ?? null,
    };
  }
}
