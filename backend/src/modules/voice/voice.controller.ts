import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { TicketDto, VoiceService, ticketSchema, ticketStatusSchema } from './voice.service';
import { z } from 'zod';

@Controller('voice')
export class VoiceController {
  constructor(private readonly voice: VoiceService) {}

  @Get()
  @RequirePermission('voice.read')
  insights(@CurrentUser() me: AuthUser) {
    return this.voice.insights(me);
  }

  @Get('tickets')
  @RequirePermission('voice.read', 'tickets.manage')
  tickets(@CurrentUser() me: AuthUser) {
    return this.voice.tickets(me);
  }

  @Post('tickets')
  @RequirePermission('tickets.manage')
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(ticketSchema)) dto: TicketDto) {
    return this.voice.createTicket(me, dto);
  }

  @Patch('tickets/:id')
  @RequirePermission('tickets.manage')
  status(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(ticketStatusSchema)) b: z.infer<typeof ticketStatusSchema>) {
    return this.voice.setTicketStatus(me, id, b.status);
  }
}
