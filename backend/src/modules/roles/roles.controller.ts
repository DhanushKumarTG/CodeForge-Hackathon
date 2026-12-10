import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { PERMISSION_LABELS, TOPIC_LABELS } from '../../common/permissions';
import { ZodPipe } from '../../common/zod.pipe';
import { RoleDto, RolesService, roleSchema } from './roles.service';

@Controller('roles')
export class RolesController {
  constructor(private readonly roles: RolesService) {}

  @Get()
  @RequirePermission('users.read', 'roles.manage')
  async list(@CurrentUser() me: AuthUser) {
    return {
      roles: await this.roles.list(me.entityId),
      permissions: PERMISSION_LABELS,
      topics: TOPIC_LABELS,
    };
  }

  @Post()
  @RequirePermission('roles.manage')
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(roleSchema)) dto: RoleDto) {
    return this.roles.create(me, dto);
  }

  @Put(':id')
  @RequirePermission('roles.manage')
  update(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(roleSchema)) dto: RoleDto) {
    return this.roles.update(me, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('roles.manage')
  async remove(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.roles.remove(me, id);
  }
}
