import 'reflect-metadata';
import { hashPassword } from '../../common/crypto';
import { BUILTIN_ROLES, DEFAULT_ROUTES } from '../../modules/roles/builtin-roles';
import { planLimits } from '../../modules/tenants/tenants.service';
import { runMigrations } from '../migrator';
import { loadCliDataSource } from './shared';

type Row = Record<string, any>;

/**
 * Creates a company (if needed) and an owner you can sign in with.
 * Safe to repeat: existing company/user rows are left as they are.
 *
 * Usage: npm run seed:company -- <address> [Company Name] [username]
 * Example: npm run seed:company -- kite "Kite Logistics" ria.owner
 */
(async () => {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const slug = (args[0] ?? 'kite').trim().toLowerCase();
  const name = (args[1] ?? 'Kite Logistics').trim();
  const username = (args[2] ?? 'ria.owner').trim();
  if (!/^[a-z0-9][a-z0-9 ,-]{1,38}[a-z0-9]$/.test(slug)) {
    console.error('Company address must be 3–40 letters, numbers, spaces, commas or dashes.');
    process.exit(1);
  }
  if (username.length < 3) {
    console.error('Username must be at least 3 characters.');
    process.exit(1);
  }

  const { ds, env } = await loadCliDataSource();
  await runMigrations(ds);

  const hash = await hashPassword(env.DEFAULT_USER_PASSWORD);
  const email = `${username.replace(/[^a-z0-9._+-]/gi, '.')}@${slug.replace(/[^a-z0-9]+/g, '')}.example`;

  const existing: Row[] = await ds.query('select id from entities where slug = $1', [slug]);
  let entityId: string;
  let createdCompany = false;
  if (existing[0]) {
    entityId = existing[0].id as string;
  } else {
    const limits = planLimits.team;
    const ent: Row[] = await ds.query(
      `insert into entities (slug, name, website, industry, plan, seats_limit, demo_minutes_limit, timezone, work_start, work_end)
       values ($1,$2,$3,'Software','team',$4,$5,$6,$7,$8) returning id`,
      [slug, name, `https://${slug.replace(/\s+/g, '-')}.example`, limits.seats, limits.minutes, env.SEED_TIMEZONE, env.SEED_WORK_START, env.SEED_WORK_END],
    );
    entityId = ent[0]!.id as string;
    const roleIds: Record<string, string> = {};
    for (const r of BUILTIN_ROLES) {
      const row: Row[] = await ds.query(
        `insert into roles (entity_id, key, name, responsibility, topics, can_join_calls, permissions, is_builtin) values ($1,$2,$3,$4,$5,$6,$7,true) returning id`,
        [entityId, r.key, r.name, r.responsibility, r.topics, r.canJoinCalls, r.permissions],
      );
      roleIds[r.key] = row[0]!.id;
    }
    for (const rt of DEFAULT_ROUTES) {
      await ds.query(`insert into routing_rules (entity_id, topic, role_id, backup_role_id, always_human) values ($1,$2,$3,$4,$5)`, [
        entityId,
        rt.topic,
        roleIds[rt.role],
        roleIds[rt.backup],
        rt.alwaysHuman,
      ]);
    }
    createdCompany = true;
  }

  const role: Row[] = await ds.query(`select id from roles where entity_id = $1 and key = 'owner'`, [entityId]);
  if (!role[0]) {
    console.error(`Workspace "${slug}" has no Owner role.`);
    await ds.destroy();
    process.exit(1);
  }

  const have: Row[] = await ds.query('select id from users where entity_id = $1 and lower(username) = lower($2)', [entityId, username]);
  let createdUser = false;
  if (!have[0]) {
    const row: Row[] = await ds.query(
      `insert into users (entity_id, full_name, username, email, department, timezone, work_start, work_end, languages, password_hash)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id`,
      [entityId, name.includes(' ') ? `${name.split(' ')[0]} Owner` : `${name} Owner`, username, email, 'Leadership', env.SEED_TIMEZONE, env.SEED_WORK_START, env.SEED_WORK_END, ['English'], hash],
    );
    await ds.query('insert into user_roles (user_id, role_id, priority) values ($1,$2,100)', [row[0]!.id, role[0].id]);
    createdUser = true;
  }

  console.log(createdCompany ? `Created workspace "${slug}" (${name}).` : `Workspace "${slug}" already exists.`);
  console.log(createdUser ? `Created user ${username}.` : `User ${username} already exists.`);
  console.log('Sign in at http://localhost:5173/login');
  console.log(`  Company address : ${slug}`);
  console.log(`  Username        : ${username}`);
  console.log('  Password        : the DEFAULT_USER_PASSWORD value in backend/.env');
  await ds.destroy();
})().catch((e) => {
  console.error(e instanceof Error ? e.stack : e);
  process.exit(1);
});
