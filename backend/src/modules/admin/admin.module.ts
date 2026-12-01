import { Module } from '@nestjs/common';
import { EmailModule } from '@/modules/email/email.module';
import { NotificationModule } from '@/modules/notification/notification.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AiGatewayService } from './ai-gateway.service';

@Module({
  imports: [EmailModule, NotificationModule],
  controllers: [AdminController],
  providers: [AdminService, AiGatewayService],
})
export class AdminModule {}
