import { Module } from '@nestjs/common';
import { NotificationModule } from '@/modules/notification/notification.module';
import { UploadsModule } from '@/modules/uploads/uploads.module';
import { VerificationController } from './verification.controller';
import { AdminVerificationController } from './admin-verification.controller';
import { VerificationService } from './verification.service';
import { VerificationScheduler } from './verification.scheduler';

/**
 * Organization verification: org-facing status/submit/documents API, admin
 * review + policy API, and the daily deadline-reminder scan. Repositories and
 * access services come from the global RepositoriesModule / CommonModule;
 * uploads storage and notifications are pulled from their feature modules.
 */
@Module({
  imports: [NotificationModule, UploadsModule],
  controllers: [VerificationController, AdminVerificationController],
  providers: [VerificationService, VerificationScheduler],
  exports: [VerificationService],
})
export class VerificationModule {}
