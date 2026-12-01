import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TokenService } from './services/token.service';
import { PasswordService } from './services/password.service';
import { VerificationService } from './services/verification.service';
import { TwoFactorService } from './services/two-factor.service';
import { EmailModule } from '@/modules/email/email.module';
import { NotificationModule } from '@/modules/notification/notification.module';

@Module({
  imports: [JwtModule.register({}), EmailModule, NotificationModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    PasswordService,
    VerificationService,
    TwoFactorService,
  ],
  exports: [AuthService, TokenService, TwoFactorService],
})
export class AuthModule {}
