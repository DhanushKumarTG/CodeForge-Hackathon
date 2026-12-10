import 'reflect-metadata';
import { loadCliDataSource } from './shared';
import { runMigrations } from '../migrator';

(async () => {
  const { ds } = await loadCliDataSource();
  const applied = await runMigrations(ds);
  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is up to date.');
  await ds.destroy();
})().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
