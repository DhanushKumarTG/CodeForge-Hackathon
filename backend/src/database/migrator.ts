import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { DataSource } from 'typeorm';

const SQL_DIR = join(__dirname, 'migrations', 'sql');

/**
 * Plain SQL migrations, applied in file-name order inside one transaction each.
 * Applied names are recorded in schema_migrations, so running it twice is safe.
 */
export async function runMigrations(ds: DataSource): Promise<string[]> {
  await ds.query(`create table if not exists schema_migrations (
    name text primary key,
    applied_at timestamptz not null default now()
  )`);
  const done = new Set<string>(
    (await ds.query('select name from schema_migrations')).map((r: { name: string }) => r.name),
  );
  const files = readdirSync(SQL_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  const applied: string[] = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const sql = readFileSync(join(SQL_DIR, file), 'utf8');
    await ds.transaction(async (m) => {
      await m.query(sql);
      await m.query('insert into schema_migrations (name) values ($1)', [file]);
    });
    applied.push(file);
  }
  return applied;
}
