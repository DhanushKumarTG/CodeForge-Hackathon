import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig } from '../config/app-config.service';
import { buildDataSourceOptions } from './data-source';
import { ALL_ENTITIES } from './entities';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [AppConfig],
      useFactory: (cfg: AppConfig) =>
        buildDataSourceOptions({
          host: cfg.get('PGHOST'),
          port: cfg.get('PGPORT'),
          username: cfg.get('PGUSER'),
          password: cfg.get('PGPASSWORD'),
          database: cfg.get('PGDATABASE'),
          ssl: cfg.get('PGSSLMODE') === 'require',
        }),
    }),
    TypeOrmModule.forFeature(ALL_ENTITIES),
  ],
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
