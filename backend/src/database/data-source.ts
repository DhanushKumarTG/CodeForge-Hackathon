import { DataSourceOptions } from 'typeorm';
import { ALL_ENTITIES } from './entities';
import { SnakeNamingStrategy } from './naming';

export interface DbSettings {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl: boolean;
}

/** Shared by the Nest app and the migrate, seed and reset scripts. Schema changes go through migrations only. */
export function buildDataSourceOptions(db: DbSettings): DataSourceOptions {
  return {
    type: 'postgres',
    host: db.host,
    port: db.port,
    username: db.username,
    password: db.password,
    database: db.database,
    ssl: db.ssl,
    entities: ALL_ENTITIES,
    namingStrategy: new SnakeNamingStrategy(),
    synchronize: false,
    migrationsRun: false,
    logging: ['error', 'warn'],
  };
}
