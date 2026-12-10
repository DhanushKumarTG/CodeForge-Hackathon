import { Body, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { availabilitySchema, createUserSchema, listUsersQuery, updateUserSchema } from './users.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermission('users.read')
  list(@CurrentUser() me: AuthUser, @Query(new ZodPipe(listUsersQuery)) q: z.infer<typeof listUsersQuery>) {
    return this.users.list(me.entityId, q);
  }

  @Get(':id')
  @RequirePermission('users.read')
  get(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(me.entityId, id);
  }

  @Post()
  @RequirePermission('users.manage')
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(createUserSchema)) dto: z.infer<typeof createUserSchema>) {
    return this.users.create(me, dto);
  }

  @Patch(':id')
  @RequirePermission('users.manage')
  update(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(updateUserSchema)) dto: z.infer<typeof updateUserSchema>,
  ) {
    if (id === me.id && dto.status === 'inactive') throw new ForbiddenException('You cannot deactivate yourself');
    return this.users.update(me, id, dto);
  }

  @Post(':id/reset-password')
  @HttpCode(204)
  @RequirePermission('users.manage')
  async resetPassword(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.users.resetPassword(me, id);
  }

  /** A person may set their own availability; managers may set anyone's. */
  @Patch(':id/availability')
  setAvailability(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(availabilitySchema)) dto: z.infer<typeof availabilitySchema>,
  ) {
    if (id !== me.id && !me.permissions.includes('users.manage')) {
      throw new ForbiddenException('You can only change your own availability');
    }
    return this.users.setAvailability(me.entityId, id, dto.availability, dto.availabilityNote);
  }
}
