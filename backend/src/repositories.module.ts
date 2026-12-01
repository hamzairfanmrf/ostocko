import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '@/prisma/prisma.module';
import {
  UserRepository,
  OrganizationRepository,
  RoleRepository,
  RefreshTokenRepository,
  VerificationTokenRepository,
  PasswordResetTokenRepository,
  UserInviteRepository,
  OrganizationInviteRepository,
  PlatformSettingsRepository,
  AuditLogRepository,
  RfqRepository,
  SupplierInvitationRepository,
  QuotationRepository,
  AwardAllocationRepository,
  NotificationRepository,
  ActivityRepository,
  PurchaseOrderRepository,
  OrganizationVerificationRepository,
} from './repositories';

const repositories = [
  UserRepository,
  OrganizationRepository,
  RoleRepository,
  RefreshTokenRepository,
  VerificationTokenRepository,
  PasswordResetTokenRepository,
  UserInviteRepository,
  OrganizationInviteRepository,
  PlatformSettingsRepository,
  AuditLogRepository,
  RfqRepository,
  SupplierInvitationRepository,
  QuotationRepository,
  AwardAllocationRepository,
  NotificationRepository,
  ActivityRepository,
  PurchaseOrderRepository,
  OrganizationVerificationRepository,
];

@Global()
@Module({
  imports: [PrismaModule],
  providers: [...repositories],
  exports: [...repositories, PrismaModule],
})
export class RepositoriesModule {}
