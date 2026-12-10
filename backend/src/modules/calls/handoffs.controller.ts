import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { CallEngine } from './call-engine.service';

const afterSchema = z.object({ after: z.coerce.number().int().min(0).default(0) });
const saySchema = z.object({ text: z.string().trim().min(1).max(500) });
const screenSchema = z.object({ screen: z.string().trim().min(1).max(40) });
const completeSchema = z.object({ nextStep: z.string().trim().max(200).optional() });

/** What a teammate sees: alerts, the brief, the live call and the private whisper panel. */
@Controller('handoffs')
@RequirePermission('handoff.respond')
export class HandoffsController {
  constructor(private readonly engine: CallEngine) {}

  @Get('inbox')
  inbox(@CurrentUser() me: AuthUser) {
    return this.engine.inbox(me);
  }

  @Get(':id')
  detail(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodPipe(afterSchema)) q: z.infer<typeof afterSchema>) {
    return this.engine.detail(me, id, q.after);
  }

  @Post(':id/accept')
  @HttpCode(200)
  accept(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.engine.accept(me, id);
  }

  @Post(':id/decline')
  @HttpCode(200)
  decline(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.engine.decline(me, id);
  }

  @Post(':id/message')
  @HttpCode(200)
  say(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(saySchema)) b: z.infer<typeof saySchema>) {
    return this.engine.say(me, id, b.text);
  }

  @Post(':id/screen')
  @HttpCode(200)
  screen(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(screenSchema)) b: z.infer<typeof screenSchema>) {
    return this.engine.showScreen(me, id, b.screen);
  }

  @Post(':id/complete')
  @HttpCode(200)
  complete(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(completeSchema)) b: z.infer<typeof completeSchema>) {
    return this.engine.complete(me, id, b.nextStep);
  }
}
