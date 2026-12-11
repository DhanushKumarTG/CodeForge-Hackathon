import { config as loadDotenv } from 'dotenv';
import { DataSource } from 'typeorm';
import { validateEnv } from '../../config/env';
import { buildDataSourceOptions } from '../data-source';

/** Reads and validates backend/.env, then connects. Shared by the migrate, seed and reset scripts. */
export async function loadCliDataSource() {
  loadDotenv();
  const env = validateEnv(process.env);
  const ds = new DataSource(
    buildDataSourceOptions({ host: env.PGHOST, port: env.PGPORT, username: env.PGUSER, password: env.PGPASSWORD, database: env.PGDATABASE, ssl: env.PGSSLMODE === 'require' }),
  );
  await ds.initialize();
  return { ds, env };
}
