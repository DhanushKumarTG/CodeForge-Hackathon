import { Module } from '@nestjs/common';
import { AgentModule } from '../agent/agent.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { OAuthModule } from '../oauth/oauth.module';
import { ProductsModule } from '../products/products.module';
import { RemoteView } from './remote-view.service';
import { CallEngine } from './call-engine.service';
import { CallsController } from './calls.controller';
import { CallsService } from './calls.service';
import { DemoController } from './demo.controller';
import { HandoffsController } from './handoffs.controller';
import { InsightsService } from './insights.service';

@Module({
  imports: [AgentModule, ProductsModule, MeetingsModule, OAuthModule],
  controllers: [CallsController, DemoController, HandoffsController],
  providers: [CallEngine, CallsService, RemoteView, InsightsService],
})
export class CallsModule {}
