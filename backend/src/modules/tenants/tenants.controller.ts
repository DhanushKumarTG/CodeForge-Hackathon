import { Body, Controller, Get, Patch } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { TenantsService, UpdateEntityDto, updateEntitySchema } from './tenants.service';

@Controller('entity')
export class TenantsController {
  constructor(private readonly tenants: TenantsService) {}

  @Get()
  @RequirePermission('entity.read')
  get(@CurrentUser() me: AuthUser) {
    return this.tenants.getProfile(me.entityId);
  }

  @Patch()
  @RequirePermission('entity.manage')
  update(@CurrentUser() me: AuthUser, @Body(new ZodPipe(updateEntitySchema)) dto: UpdateEntityDto) {
    return this.tenants.update(me, dto);
  }
}
