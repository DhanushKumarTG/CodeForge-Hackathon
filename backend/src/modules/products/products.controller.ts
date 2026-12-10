import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { ZodPipe } from '../../common/zod.pipe';
import { CreateProductDto, ProductsService, UpdateProductDto, createProductSchema, routeStatusSchema, updateProductSchema } from './products.service';
import { z } from 'zod';

@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermission('product.read')
  list(@CurrentUser() me: AuthUser) {
    return this.products.list(me.entityId);
  }

  @Get(':id')
  @RequirePermission('product.read')
  get(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(me.entityId, id);
  }

  @Post()
  @RequirePermission('product.manage')
  create(@CurrentUser() me: AuthUser, @Body(new ZodPipe(createProductSchema)) dto: CreateProductDto) {
    return this.products.create(me, dto);
  }

  @Patch(':id')
  @RequirePermission('product.manage')
  update(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(updateProductSchema)) dto: UpdateProductDto) {
    return this.products.update(me, id, dto);
  }

  @Post(':id/learn')
  @HttpCode(202)
  @RequirePermission('product.manage')
  learn(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.products.startLearning(me, id);
  }

  @Post(':id/approve')
  @RequirePermission('product.manage')
  approve(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.products.approve(me, id);
  }

  @Put(':id/routes/:routeId')
  @RequirePermission('product.manage')
  routeStatus(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('routeId', ParseUUIDPipe) routeId: string,
    @Body(new ZodPipe(routeStatusSchema)) dto: z.infer<typeof routeStatusSchema>,
  ) {
    return this.products.setRouteStatus(me, id, routeId, dto.status, dto.note);
  }
}
