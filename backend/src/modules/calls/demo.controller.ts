import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Public } from '../../common/decorators';
import { Strict } from '../../common/throttle';
import { ZodPipe } from '../../common/zod.pipe';
import { CallEngine, RequestDto, requestSchema } from './call-engine.service';

const token = z.string().regex(/^[A-Za-z0-9_-]{20,80}$/, 'Invalid link');
const tokenPipe = new ZodPipe(token);
const afterSchema = z.object({ after: z.coerce.number().int().min(0).default(0) });
const startSchema = z.object({ aiNoticeAccepted: z.boolean() });
const messageSchema = z.object({ text: z.string().trim().min(1).max(500) });
const endSchema = z.object({ rating: z.union([z.literal(1), z.literal(-1)]).optional() });

/** Public endpoints for the prospect. Access is by the unguessable link token only. */
@Controller('demo')
@Public()
export class DemoController {
  constructor(private readonly engine: CallEngine) {}

  @Get('workspaces/:slug')
  workspace(@Param('slug') slug: string) {
    return this.engine.workspace(slug);
  }

  @Post('requests')
  @Strict()
  request(@Body(new ZodPipe(requestSchema)) dto: RequestDto) {
    return this.engine.createRequest(dto);
  }

  @Get(':token')
  state(@Param('token', tokenPipe) t: string, @Query(new ZodPipe(afterSchema)) q: z.infer<typeof afterSchema>) {
    return this.engine.state(t, q.after);
  }

  @Get(':token/frame')
  @Header('Cache-Control', 'no-store')
  frame(@Param('token', tokenPipe) t: string, @Query('screen') screen?: string) {
    return this.engine.frame(t, (screen ?? '/').slice(0, 300));
  }

  @Post(':token/start')
  @HttpCode(200)
  @Strict()
  start(@Param('token', tokenPipe) t: string, @Body(new ZodPipe(startSchema)) b: z.infer<typeof startSchema>) {
    return this.engine.start(t, b.aiNoticeAccepted);
  }

  @Post(':token/message')
  @HttpCode(200)
  @Strict()
  message(@Param('token', tokenPipe) t: string, @Body(new ZodPipe(messageSchema)) b: z.infer<typeof messageSchema>) {
    return this.engine.message(t, b.text);
  }

  @Post(':token/end')
  @HttpCode(200)
  end(@Param('token', tokenPipe) t: string, @Body(new ZodPipe(endSchema)) b: z.infer<typeof endSchema>) {
    return this.engine.end(t, b.rating);
  }
}
