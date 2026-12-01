import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { EmailModule } from '@/modules/email/email.module';
import { NotificationModule } from '@/modules/notification/notification.module';

@Module({
  imports: [EmailModule, NotificationModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService],
  exports: [OrganizationsService],
})
export class OrganizationsModule {}
