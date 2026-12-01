import { Global, Module } from '@nestjs/common';
import { SettingsCacheService } from './services/settings-cache.service';
import { SubscriptionRequirementService } from './services/subscription-requirement.service';
import { OrganizationVerificationAccessService } from './services/organization-verification-access.service';
import { RepositoriesModule } from '@/repositories.module';

@Global()
@Module({
  imports: [RepositoriesModule],
  providers: [
    SettingsCacheService,
    SubscriptionRequirementService,
    OrganizationVerificationAccessService,
  ],
  exports: [
    SettingsCacheService,
    SubscriptionRequirementService,
    OrganizationVerificationAccessService,
  ],
})
export class CommonModule {}
