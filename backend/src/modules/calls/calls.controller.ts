import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { CallsService, ListCallsQuery, listCallsSchema } from './calls.service';

@Controller('calls')
@RequirePermission('calls.read_all', 'calls.read_own')
export class CallsController {
  constructor(private readonly calls: CallsService) {}

  @Get()
  list(@CurrentUser() me: AuthUser, @Query(new ZodPipe(listCallsSchema)) q: ListCallsQuery) {
    return this.calls.list(me, q);
  }

  @Get('stats')
  @RequirePermission('calls.read_all')
  stats(@CurrentUser() me: AuthUser) {
    return this.calls.stats(me);
  }

  @Get(':id')
  get(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.calls.get(me, id);
  }
}
