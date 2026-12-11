import { Module } from '@nestjs/common';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { AgentRuntimeService } from './runtime.service';
import { SpeechService } from './speech.service';

@Module({
  controllers: [AgentController],
  providers: [AgentService, SpeechService, AgentRuntimeService],
  exports: [AgentService, AgentRuntimeService],
})
export class AgentModule {}
