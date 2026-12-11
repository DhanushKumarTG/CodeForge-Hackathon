import 'reflect-metadata';
import { hashPassword } from '../../common/crypto';
import { runMigrations } from '../migrator';
import { loadCliDataSource } from './shared';

/**
 * Adds one sample teammate per built-in role to an existing workspace, so every role can be tried.
 * Safe to repeat: people who already exist are skipped.
 * Usage: npm run seed:users -- <workspace address>   (leave the address out to use every workspace)
 */
const SAMPLE = [
  { name: 'Sample Owner', user: 'sample.owner', role: 'owner', dept: 'Leadership', langs: ['English'] },
  { name: 'Sample Admin', user: 'sample.admin', role: 'admin', dept: 'IT and Admin', langs: ['English'] },
  { name: 'Sample Sales', user: 'sample.sales', role: 'sales', dept: 'Sales', langs: ['English', 'Hindi'] },
  { name: 'Sample Analyst', user: 'sample.analyst', role: 'business_analyst', dept: 'Solutions', langs: ['English'] },
  { name: 'Sample Account Manager', user: 'sample.accounts', role: 'account_manager', dept: 'Customer Success', langs: ['English'] },
  { name: 'Sample Product Manager', user: 'sample.product', role: 'product_manager', dept: 'Product', langs: ['English'] },
  { name: 'Sample Operations', user: 'sample.operations', role: 'operations', dept: 'Operations', langs: ['English'] },
  { name: 'Sample Viewer', user: 'sample.viewer', role: 'viewer', dept: 'Finance', langs: ['English'] },
];

(async () => {
  const { ds, env } = await loadCliDataSource();
  await runMigrations(ds);
  const slug = process.argv[2];
  const entities: { id: string; slug: string }[] = await ds.query(
    slug ? 'select id, slug from entities where slug = $1' : 'select id, slug from entities',
    slug ? [slug] : [],
  );
  if (!entities.length) {
    console.log(slug ? `No workspace with the address "${slug}".` : 'No workspaces yet. Sign up first.');
    await ds.destroy();
    return;
  }
  const hash = await hashPassword(env.DEFAULT_USER_PASSWORD);
  for (const e of entities) {
    let added = 0;
    for (const s of SAMPLE) {
      const role: { id: string }[] = await ds.query('select id from roles where entity_id = $1 and key = $2', [e.id, s.role]);
      if (!role[0]) continue;
      // People sign in with the username alone, so it must be unique across companies: a company that
      // comes after the first gets its own suffix, for example sample.admin.acme.
      const tag = e.slug.split(/[^a-z0-9]+/)[0];
      const taken: { entity_id: string; username: string }[] = await ds.query(
        'select entity_id, username from users where lower(username) = any($1)',
        [[s.user, `${s.user}.${tag}`]],
      );
      if (taken.some((t) => t.entity_id === e.id)) continue;
      const username = taken.length ? `${s.user}.${tag}` : s.user;
      const row: { id: string }[] = await ds.query(
        `insert into users (entity_id, full_name, username, email, department, timezone, work_start, work_end, languages, password_hash)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
        [e.id, s.name, username, `${username}@sample.example`, s.dept, env.SEED_TIMEZONE, env.SEED_WORK_START, env.SEED_WORK_END, s.langs, hash],
      );
      await ds.query('insert into user_roles (user_id, role_id, priority) values ($1,$2,$3)', [row[0]!.id, role[0].id, 100]);
      added++;
    }
    console.log(`${e.slug}: added ${added} sample user(s)`);
  }
  await ds.destroy();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
