import { Body, Controller, Get, Put } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { RoutingDto, RoutingService, routingSchema } from './routing.service';

@Controller('routing')
export class RoutingController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  @RequirePermission('routing.manage', 'users.read')
  get(@CurrentUser() me: AuthUser) {
    return this.routing.get(me.entityId);
  }

  @Put()
  @RequirePermission('routing.manage')
  save(@CurrentUser() me: AuthUser, @Body(new ZodPipe(routingSchema)) dto: RoutingDto) {
    return this.routing.save(me, dto);
  }
}
