import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { z } from 'zod';
import { NotFoundException } from '@nestjs/common';
import { AuthUser, CurrentUser, RequirePermission } from '../../common/decorators';
import { Strict } from '../../common/throttle';
import { ZodPipe } from '../../common/zod.pipe';
import { screensForMap } from '../products/screens';
import { AgentService } from './agent.service';
import { loadRoutingContext } from './routing-context';

const trySchema = z.object({
  productId: z.string().uuid(),
  text: z.string().trim().min(1).max(500),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1000) })).max(20).default([]),
});
type TryDto = z.infer<typeof trySchema>;

@Controller('agent')
export class AgentController {
  constructor(
    private readonly agent: AgentService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  /** Which brain is answering and why. Never includes the key. */
  @Get('status')
  @RequirePermission('product.read')
  status() {
    return this.agent.status();
  }

  /** Ask the agent a question about a product, exactly as a prospect would, and see how it answered. */
  @Post('try')
  @HttpCode(200)
  @Strict()
  @RequirePermission('product.manage')
  async try(@CurrentUser() me: AuthUser, @Body(new ZodPipe(trySchema)) dto: TryDto) {
    const rows: { name: string; product_map: any }[] = await this.ds.query('select name, product_map from products where id = $1 and entity_id = $2', [dto.productId, me.entityId]);
    const p = rows[0];
    if (!p) throw new NotFoundException('Product not found');
    const ctx = await loadRoutingContext(this.ds, me.entityId);
    const map = p.product_map ?? {};
    const out = await this.agent.respond({
      productName: p.name,
      history: [...dto.history, { role: 'user', text: dto.text }],
      screens: screensForMap(map),
      text: dto.text,
      map,
      currentScreen: null,
      prospectName: 'Test Prospect',
      unknownStreak: 0,
      ...ctx,
    });
    return { ...out, status: this.agent.status() };
  }
}
