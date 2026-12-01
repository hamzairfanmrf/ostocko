import { Module } from '@nestjs/common';
import { AiGatewayChatService } from './ai-gateway-chat.service';

@Module({
  providers: [AiGatewayChatService],
  exports: [AiGatewayChatService],
})
export class AiModule {}
