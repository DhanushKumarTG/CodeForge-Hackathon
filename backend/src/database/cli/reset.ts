import 'reflect-metadata';
import { loadCliDataSource } from './shared';

/** Drops every table and starts clean. Refuses to run in production. */
(async () => {
  const { ds, env } = await loadCliDataSource();
  if (env.NODE_ENV === 'production') throw new Error('Refusing to reset a production database');
  // A hosted database (Neon) is shared by the whole team, so wiping it needs an explicit yes.
  if (env.PGSSLMODE === 'require' && process.env.RESET_HOSTED !== 'yes')
    throw new Error('This is a hosted database shared by the team. Set RESET_HOSTED=yes to reset it anyway.');
  await ds.query('drop schema public cascade; create schema public;');
  console.log('Database emptied. Run "npm run migrate" and "npm run seed" next.');
  await ds.destroy();
})().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
