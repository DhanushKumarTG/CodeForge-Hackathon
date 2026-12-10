import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { SkipThrottle } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { Public } from '../../common/decorators';

@Controller('health')
@Public()
@SkipThrottle({ default: true, strict: true })
export class HealthController {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  @Get()
  async check() {
    try {
      await this.ds.query('select 1');
      return { status: 'ok', time: new Date().toISOString() };
    } catch {
      throw new ServiceUnavailableException('Database is not reachable');
    }
  }
}
