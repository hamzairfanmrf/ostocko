import { Global, Module } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { UserRepository } from '@/repositories/user.repository';
import { OrganizationRepository } from '@/repositories/organization.repository';
import { RoleRepository } from '@/repositories/role.repository';
import { VerificationTokenRepository } from '@/repositories/verification-token.repository';
import { RefreshTokenRepository } from '@/repositories/refresh-token.repository';
import { PasswordResetTokenRepository } from '@/repositories/password-reset-token.repository';
import { UserInviteRepository } from '@/repositories/user-invite.repository';
import { OrganizationInviteRepository } from '@/repositories/organization-invite.repository';
import { PlatformSettingsRepository } from '@/repositories/platform-settings.repository';
import { RfqRepository } from '@/repositories/rfq.repository';
import { NotificationRepository } from '@/repositories/notification.repository';
import { PurchaseOrderRepository } from '@/repositories/purchase-order.repository';
import { ActivityRepository } from '@/repositories/activity.repository';
import { SettingsCacheService } from '@/common/services/settings-cache.service';
import { ActivityService } from '@/modules/activity/activity.service';

const mockRepo = () => ({});

@Global()
@Module({
  providers: [
    { provide: PrismaService, useValue: { $transaction: jest.fn() } },
    {
      provide: ConfigService,
      useValue: {
        get: jest.fn().mockReturnValue(undefined),
        getOrThrow: jest.fn().mockReturnValue('secret'),
      },
    },
    { provide: UserRepository, useValue: mockRepo() },
    { provide: OrganizationRepository, useValue: mockRepo() },
    { provide: RoleRepository, useValue: mockRepo() },
    { provide: VerificationTokenRepository, useValue: mockRepo() },
    { provide: RefreshTokenRepository, useValue: mockRepo() },
    { provide: PasswordResetTokenRepository, useValue: mockRepo() },
    { provide: UserInviteRepository, useValue: mockRepo() },
    { provide: OrganizationInviteRepository, useValue: mockRepo() },
    { provide: PlatformSettingsRepository, useValue: mockRepo() },
    { provide: RfqRepository, useValue: mockRepo() },
    { provide: NotificationRepository, useValue: mockRepo() },
    { provide: PurchaseOrderRepository, useValue: mockRepo() },
    { provide: ActivityRepository, useValue: mockRepo() },
    { provide: ActivityService, useValue: { record: jest.fn() } },
    {
      provide: SettingsCacheService,
      useValue: {
        getSettings: jest.fn().mockResolvedValue({
          platformName: 'TestPharma',
          supportEmail: 'test@test.com',
          platformUrl: 'http://localhost:3000',
          allowSelfRegistration: true,
          requireEmailVerification: true,
          enableAuditLogging: true,
          maintenanceMode: false,
          maintenanceMessage: null,
          maxUsersPerOrganization: 100,
        }),
        invalidateCache: jest.fn(),
      },
    },
  ],
  exports: [
    PrismaService,
    ConfigService,
    UserRepository,
    OrganizationRepository,
    RoleRepository,
    VerificationTokenRepository,
    RefreshTokenRepository,
    PasswordResetTokenRepository,
    UserInviteRepository,
    OrganizationInviteRepository,
    PlatformSettingsRepository,
    RfqRepository,
    NotificationRepository,
    PurchaseOrderRepository,
    ActivityRepository,
    ActivityService,
    SettingsCacheService,
  ],
})
export class MockRepositoriesModule {}
