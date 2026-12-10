import { Module } from '@nestjs/common';
import { CallEngine } from './call-engine.service';
import { CallsController } from './calls.controller';
import { CallsService } from './calls.service';
import { DemoController } from './demo.controller';
import { HandoffsController } from './handoffs.controller';

@Module({
  controllers: [CallsController, DemoController, HandoffsController],
  providers: [CallEngine, CallsService],
})
export class CallsModule {}
