import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { createEventSchema, rangeQuery, updateEventSchema } from './calendar.dto';
import { CalendarService } from './calendar.service';

@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  /** Your own meetings and blocked time. */
  @Get('events')
  list(@CurrentUser() me: AuthUser, @Query(new ZodPipe(rangeQuery)) q: z.infer<typeof rangeQuery>) {
    return this.calendar.list(me, q.from, q.to);
  }

  @Post('events')
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(createEventSchema)) dto: z.infer<typeof createEventSchema>) {
    return this.calendar.create(me, dto);
  }

  @Patch('events/:id')
  update(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateEventSchema)) dto: z.infer<typeof updateEventSchema>,
  ) {
    return this.calendar.update(me, id, dto);
  }

  @Delete('events/:id')
  @HttpCode(204)
  async cancel(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.calendar.cancel(me, id);
  }

  /** Your own availability: busy blocks and free time inside your working hours. */
  @Get('me')
  me(@CurrentUser() me: AuthUser, @Query(new ZodPipe(rangeQuery)) q: z.infer<typeof rangeQuery>) {
    return this.calendar.schedule(me.entityId, me.id, q.from, q.to);
  }

  /** A teammate's availability in the same workspace. Busy/free only: titles are never returned. */
  @Get('users/:id')
  @RequirePermission('users.read')
  user(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodPipe(rangeQuery)) q: z.infer<typeof rangeQuery>) {
    return this.calendar.schedule(me.entityId, id, q.from, q.to);
  }
}
