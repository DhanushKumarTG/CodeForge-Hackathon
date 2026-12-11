import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { Public } from '../../common/decorators';
import { Strict } from '../../common/throttle';
import { ZodPipe } from '../../common/zod.pipe';
import { MeetingsService } from '../meetings/meetings.service';
import { CallEngine, FeedbackDto, feedbackSchema, RequestDto, requestSchema } from './call-engine.service';

const token = z.string().regex(/^[A-Za-z0-9_-]{20,80}$/, 'Invalid link');
const tokenPipe = new ZodPipe(token);
const afterSchema = z.object({ after: z.coerce.number().int().min(0).default(0) });
const startSchema = z.object({ aiNoticeAccepted: z.boolean() });
const messageSchema = z.object({ text: z.string().trim().min(1).max(500) });
const meetingAgentSchema = z.object({ name: z.string().trim().min(1).max(80) });
const endSchema = z.object({
  rating: z.union([z.literal(1), z.literal(-1)]).optional(),
  feedback: feedbackSchema.optional(),
});

/** Public endpoints for the prospect. Access is by the unguessable link token only. */
@Controller('demo')
@Public()
export class DemoController {
  constructor(
    private readonly engine: CallEngine,
    private readonly meetings: MeetingsService,
  ) {}

  @Get('workspaces/:slug')
  workspace(@Param('slug') slug: string) {
    return this.engine.workspace(slug);
  }

  @Post('requests')
  @Strict()
  async request(@Body(new ZodPipe(requestSchema)) dto: RequestDto) {
    const { callId: _internal, ...publicPart } = await this.engine.createRequest(dto);
    return publicPart;
  }

  @Get(':token')
  state(@Param('token', tokenPipe) t: string, @Query(new ZodPipe(afterSchema)) q: z.infer<typeof afterSchema>) {
    return this.engine.state(t, q.after);
  }

  /**
   * The demo form for a meeting-room demo: records the request as usual (name, email, goal) and opens a
   * room for it. If a room cannot be made (video not configured), the plain demo call still works.
   */
  @Post('meeting-requests')
  @Strict()
  async meetingRequest(@Body(new ZodPipe(requestSchema)) dto: RequestDto) {
    const r = await this.engine.createRequest(dto);
    try {
      const m = await this.meetings.createForRequest(r.productId, r.callId);
      return { demoToken: r.token, meetingToken: m.joinUrl.split('/').filter(Boolean).pop() as string };
    } catch {
      return { demoToken: r.token, meetingToken: null };
    }
  }

  /** Opens the AI presenter for a meeting room. The meeting token is the proof that the caller was given the link. */
  @Post('meeting/:meetingToken')
  @HttpCode(200)
  @Strict()
  async forMeeting(@Param('meetingToken', tokenPipe) meetingToken: string, @Body(new ZodPipe(meetingAgentSchema)) b: z.infer<typeof meetingAgentSchema>) {
    const target = await this.meetings.agentTarget(meetingToken);
    return this.engine.startForMeeting(target, b.name);
  }

  @Get(':token/frame')
  @Header('Cache-Control', 'no-store')
  frame(@Param('token', tokenPipe) t: string, @Query('screen') screen?: string, @Query('point') point?: string) {
    return this.engine.frame(t, (screen ?? '/').slice(0, 300), (point ?? '').slice(0, 80));
  }

  @Get(':token/tts/:id')
  @Header('Cache-Control', 'no-store')
  tts(@Param('token', tokenPipe) t: string, @Param('id') id: string) {
    return this.engine.tts(t, id);
  }

  @Post(':token/audio')
  @HttpCode(200)
  @Strict()
  @UseInterceptors(FileInterceptor('audio', { limits: { fileSize: 4_000_000 } }))
  hear(@Param('token', tokenPipe) t: string, @UploadedFile() file?: { buffer: Buffer; mimetype: string }) {
    if (!file?.buffer?.length) throw new BadRequestException('No audio was uploaded');
    return this.engine.hear(t, file.buffer, file.mimetype || 'audio/webm');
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
    return this.engine.end(t, b.rating, b.feedback as FeedbackDto | undefined);
  }

  /** Feedback can be submitted after leaving, even if the call was already ended. */
  @Post(':token/feedback')
  @HttpCode(200)
  @Strict()
  feedback(@Param('token', tokenPipe) t: string, @Body(new ZodPipe(feedbackSchema)) b: FeedbackDto) {
    return this.engine.saveFeedbackForToken(t, b);
  }
}
