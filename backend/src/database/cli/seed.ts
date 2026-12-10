import 'reflect-metadata';
import { hashPassword, encryptSecret } from '../../common/crypto';
import { SAMPLE_MAP, SAMPLE_ROUTES } from '../../modules/products/sample-map';
import { BUILTIN_ROLES, DEFAULT_ROUTES } from '../../modules/roles/builtin-roles';
import { planLimits } from '../../modules/tenants/tenants.service';
import { runMigrations } from '../migrator';
import { loadCliDataSource } from './shared';

type Row = Record<string, any>;

/** Small repeatable random source, so every seed run produces the same sample story. */
function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const PEOPLE = [
  { name: 'Anita Rao', user: 'anita.rao', role: 'owner', mobile: '+919810000001', dept: 'Leadership', langs: ['English', 'Hindi'] },
  { name: 'Vikram Shah', user: 'vikram.shah', role: 'admin', mobile: '+919810000002', dept: 'IT and Admin', langs: ['English', 'Gujarati'] },
  { name: 'Priya Sharma', user: 'priya.sharma', role: 'sales', mobile: '+919810000003', dept: 'Sales', langs: ['English', 'Hindi'], priority: 1 },
  { name: 'Rohan Mehta', user: 'rohan.mehta', role: 'sales', mobile: '+919810000004', dept: 'Sales', langs: ['English', 'Marathi'], priority: 2 },
  { name: 'Meera Nair', user: 'meera.nair', role: 'business_analyst', mobile: '+919810000005', dept: 'Solutions', langs: ['English', 'Tamil', 'Malayalam'], priority: 1 },
  { name: 'Arjun Das', user: 'arjun.das', role: 'business_analyst', mobile: '+919810000006', dept: 'Solutions', langs: ['English', 'Bengali'], priority: 2 },
  { name: 'Sanjay Iyer', user: 'sanjay.iyer', role: 'account_manager', mobile: '+919810000007', dept: 'Customer Success', langs: ['English', 'Tamil'], priority: 1 },
  { name: 'Kavya Menon', user: 'kavya.menon', role: 'product_manager', mobile: '+919810000008', dept: 'Product', langs: ['English', 'Malayalam'], priority: 1 },
  { name: 'Imran Khan', user: 'imran.khan', role: 'operations', mobile: '+919810000009', dept: 'Operations', langs: ['English', 'Hindi', 'Urdu'], priority: 1 },
  { name: 'Neha Joshi', user: 'neha.joshi', role: 'viewer', mobile: '+919810000010', dept: 'Finance', langs: ['English'] },
];

const PROSPECTS = [
  ['Rahul Verma', 'Swift Cargo'], ['Divya Menon', 'BlueLine Logistics'], ['Karan Malhotra', 'FreshKart'], ['Sneha Pillai', 'Harbor Freight India'],
  ['Amit Desai', 'Desai Transport'], ['Lakshmi Narayan', 'Southern Roadways'], ['Farhan Qureshi', 'QuickDrop'], ['Ritu Agarwal', 'Agarwal Distributors'],
  ['Naveen Reddy', 'Reddy Movers'], ['Pooja Bhatt', 'Metro Courier'], ['Siddharth Rao', 'Coastal Supply Co'], ['Anjali Kapoor', 'Kapoor Retail'],
  ['Mohit Saxena', 'Saxena Fleet'], ['Tanvi Kulkarni', 'Konkan Foods'], ['Varun Singh', 'Singh Warehousing'], ['Isha Banerjee', 'EastGate Parcels'],
];

const QUESTIONS: { text: string; topic: string | null; screen?: string; feature: string }[] = [
  { text: 'Can I see all deliveries on one board?', topic: null, screen: 'board', feature: 'Delivery board' },
  { text: 'How do I assign a delivery to a team?', topic: null, screen: 'assign', feature: 'Assign to a team' },
  { text: 'Can it remind us when a delivery is late?', topic: null, screen: 'reminders', feature: 'Reminders' },
  { text: 'Can I filter to just my team?', topic: null, screen: 'filter', feature: 'Team filter' },
  { text: 'How does manager approval work?', topic: null, screen: 'approvals', feature: 'Manager approval' },
  { text: 'Do you have weekly reports?', topic: null, screen: 'reports', feature: 'Reports' },
  { text: 'What does it cost for 25 users?', topic: 'pricing', feature: 'Pricing and terms' },
  { text: 'Does it connect to our ERP?', topic: 'integrations', feature: 'Integrations' },
  { text: 'Are you SOC 2 compliant?', topic: 'security', feature: 'Security and compliance' },
  { text: 'We have our own approval process. Can you fit it?', topic: 'custom_setup', feature: 'Custom setup' },
  { text: 'We already use TaskNest. How do we add seats?', topic: 'existing_account', feature: 'An existing account' },
];
const GAPS = ['WhatsApp alerts', 'Mobile app', 'GPS tracking', 'Offline mode', 'Gantt view'];
const TOPIC_ROLE: Record<string, string> = { pricing: 'sales', integrations: 'business_analyst', security: 'operations', custom_setup: 'business_analyst', existing_account: 'account_manager', missing_feature: 'product_manager' };

(async () => {
  const { ds, env } = await loadCliDataSource();
  await runMigrations(ds);

  const existing: Row[] = await ds.query('select id from entities where slug = $1', [env.SEED_ENTITY_SLUG]);
  if (existing[0]) {
    console.log(`Workspace "${env.SEED_ENTITY_SLUG}" already exists. Run "npm run db:reset && npm run migrate && npm run seed" to start over.`);
    await ds.destroy();
    return;
  }

  const passwordHash = await hashPassword(env.DEFAULT_USER_PASSWORD);
  const rand = rng(42);
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]!;

  await ds.transaction(async (m) => {
    // ---- company, roles and routing (same defaults as sign-up)
    const limits = planLimits.team;
    const ent: Row[] = await m.query(
      `insert into entities (slug, name, website, industry, plan, seats_limit, demo_minutes_limit, timezone, work_start, work_end)
       values ($1,$2,$3,'Logistics software','team',$4,$5,$6,$7,$8) returning id`,
      [env.SEED_ENTITY_SLUG, env.SEED_ENTITY_NAME, env.SEED_ENTITY_WEBSITE, limits.seats, limits.minutes, env.SEED_TIMEZONE, env.SEED_WORK_START, env.SEED_WORK_END],
    );
    const entityId: string = ent[0]!.id;
    const roleIds: Record<string, string> = {};
    for (const r of BUILTIN_ROLES) {
      const row: Row[] = await m.query(
        `insert into roles (entity_id, key, name, responsibility, topics, can_join_calls, permissions, is_builtin) values ($1,$2,$3,$4,$5,$6,$7,true) returning id`,
        [entityId, r.key, r.name, r.responsibility, r.topics, r.canJoinCalls, r.permissions],
      );
      roleIds[r.key] = row[0]!.id;
    }
    for (const rt of DEFAULT_ROUTES) {
      await m.query(`insert into routing_rules (entity_id, topic, role_id, backup_role_id, always_human) values ($1,$2,$3,$4,$5)`, [entityId, rt.topic, roleIds[rt.role], roleIds[rt.backup], rt.alwaysHuman]);
    }

    // ---- people
    const userIds: Record<string, string> = {};
    for (const p of PEOPLE) {
      const row: Row[] = await m.query(
        `insert into users (entity_id, full_name, username, email, mobile, department, timezone, work_start, work_end, languages, password_hash)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) returning id`,
        [entityId, p.name, p.user, `${p.user}@tasknest.example`, p.mobile, p.dept, env.SEED_TIMEZONE, env.SEED_WORK_START, env.SEED_WORK_END, p.langs, passwordHash],
      );
      userIds[p.user] = row[0]!.id;
      await m.query('insert into user_roles (user_id, role_id, priority) values ($1,$2,$3)', [row[0]!.id, roleIds[p.role], (p as any).priority ?? 100]);
    }

    // ---- product with a reviewed, approved product map
    const stages = ['Open the site', 'Find the pages', 'Read the pages', 'Practise the flows', 'Build the product map', 'Ready for review'].map((label, i) => ({ key: `s${i}`, label, status: 'done' }));
    const prod: Row[] = await m.query(
      `insert into products (entity_id, name, url, demo_username, demo_secret_enc, allowed_domains, page_limit, status, learn_progress, product_map, learned_at, approved_at)
       values ($1,$2,$3,$4,$5,$6,$7,'approved',$8,$9, now() - interval '2 days', now() - interval '2 days') returning id`,
      [entityId, env.SEED_PRODUCT_NAME, env.SEED_PRODUCT_URL, env.SEED_PRODUCT_DEMO_USER, encryptSecret(env.SEED_PRODUCT_DEMO_PASSWORD, env.SECRETS_KEY), [new URL(env.SEED_PRODUCT_URL).hostname], env.CRAWLER_PAGE_LIMIT, JSON.stringify({ stage: 6, stages }), JSON.stringify(SAMPLE_MAP)],
    );
    const productId: string = prod[0]!.id;
    for (const r of SAMPLE_ROUTES) {
      await m.query('insert into product_routes (product_id, name, persona, steps, status, note) values ($1,$2,$3,$4,$5,$6)', [productId, r.name, r.persona, JSON.stringify(r.steps), r.status, r.note]);
    }

    // ---- sample calls so dashboards and Product Voice have a story on day one
    const people = PEOPLE.reduce<Record<string, string[]>>((acc, p) => ((acc[p.role] ??= []).push(p.user), acc), {});
    for (let i = 0; i < env.SEED_SAMPLE_CALLS; i++) {
      const [name, company] = PROSPECTS[i % PROSPECTS.length]!;
      const daysAgo = Math.floor((i / Math.max(1, env.SEED_SAMPLE_CALLS)) * 13) + (i % 2 === 0 ? 0 : 1);
      const duration = 240 + Math.floor(rand() * 660);
      const started = new Date(Date.now() - daysAgo * 86400_000 - Math.floor(rand() * 6) * 3600_000 - 3600_000);
      const asked = [...QUESTIONS].sort(() => rand() - 0.5).slice(0, 2 + Math.floor(rand() * 3));
      const gap = rand() < 0.45 ? pick(GAPS) : null;
      const confusedOn = rand() < 0.35 ? pick(['approvals', 'assign', 'reminders']) : null;
      const wantsHuman = rand() < 0.6;
      const humanTopic = wantsHuman ? (asked.find((q) => q.topic)?.topic ?? (gap ? 'missing_feature' : null)) : null;
      const humanUser = humanTopic ? pick(people[TOPIC_ROLE[humanTopic]!] ?? people['sales']!) : null;
      const rating = rand() < 0.8 ? 1 : -1;

      const call: Row[] = await m.query(
        `insert into calls (entity_id, product_id, prospect_name, prospect_email, prospect_company, goal, mode, status, ai_notice_accepted, started_at, ended_at, duration_sec, rating, is_sample, created_at)
         values ($1,$2,$3,$4,$5,$6,'team','ended',true,$7,$8,$9,$10,true,$7) returning id`,
        [entityId, productId, name, `${name.toLowerCase().replace(/ /g, '.')}@${company.toLowerCase().replace(/[^a-z]/g, '')}.example`, company, 'Track deliveries and know who owns what', started, new Date(started.getTime() + duration * 1000), duration, rating],
      );
      const callId: string = call[0]!.id;
      let t = 0;
      const ev = async (type: string, body: string, extra: { topic?: string | null; screen?: string | null; meta?: object } = {}) => {
        t += 8 + Math.floor(rand() * 40);
        await m.query('insert into call_events (call_id, at_sec, type, topic, screen, body, meta, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8)', [callId, Math.min(t, duration), type, extra.topic ?? null, extra.screen ?? null, body, JSON.stringify(extra.meta ?? {}), new Date(started.getTime() + t * 1000)]);
      };
      await ev('agent_said', `Hi ${name.split(' ')[0]}, I’m MetaMate, an AI assistant for TaskNest. Let’s start with the delivery board.`);
      await ev('action', 'Opens Delivery board', { screen: 'board' });
      for (const q of asked) {
        await ev('prospect_said', q.text);
        await ev('question', q.text, { topic: q.topic, screen: q.screen ?? null, meta: { feature: q.feature } });
        if (q.screen) await ev('action', `Opens ${q.feature}`, { screen: q.screen });
        await ev('agent_said', q.topic ? 'That is best answered by a person. Shall I bring in a teammate?' : 'Sure. I’m showing it on screen now.');
      }
      if (confusedOn) {
        await ev('prospect_said', 'Sorry, where was that button again?');
        await ev('confusion', 'Sorry, where was that button again?', { screen: confusedOn });
        await ev('agent_said', 'No problem. Let me show that again, a little slower.');
      }
      if (gap) {
        await ev('prospect_said', `Do you have ${gap.toLowerCase()}?`);
        await ev('question', `Do you have ${gap.toLowerCase()}?`, { topic: 'missing_feature', meta: { feature: gap } });
        await ev('feature_gap', gap, { meta: { feature: gap } });
        await ev('agent_said', `I don’t see ${gap.toLowerCase()} in the product today.`);
      }
      let summaryHuman: string | null = null;
      let nextStep = 'Our team will follow up by email.';
      let nextOwner: string | null = null;
      if (humanUser && humanTopic) {
        const role = BUILTIN_ROLES.find((r) => r.key === TOPIC_ROLE[humanTopic])!;
        await m.query(
          `insert into handoffs (call_id, entity_id, topic, role_id, user_id, status, attempt, brief, invited_at, responded_at)
           values ($1,$2,$3,$4,$5,'completed',1,$6,$7,$8)`,
          [callId, entityId, humanTopic, roleIds[role.key], userIds[humanUser], JSON.stringify({ topic: humanTopic }), new Date(started.getTime() + (t + 5) * 1000), new Date(started.getTime() + (t + 20) * 1000)],
        );
        const person = PEOPLE.find((p) => p.user === humanUser)!;
        await ev('handoff', `${person.name} (${role.name}) joined the call`, { topic: humanTopic, meta: { stage: 'joined', name: person.name, role: role.name } });
        await ev('teammate_said', 'Happy to help with that. Let me share the details.', { meta: { name: person.name } });
        summaryHuman = person.name;
        nextStep = `${person.name} to follow up with ${name}`;
        nextOwner = userIds[humanUser]!;
      }
      const covered = [...new Set(['board', ...asked.filter((q) => q.screen).map((q) => q.screen!)])];
      const parts = [`${name} saw ${covered.join(', ')} in a ${Math.round(duration / 60)}-minute demo.`, `${asked.length} questions came up.`];
      if (confusedOn) parts.push('1 moment of confusion.');
      if (gap) parts.push(`Asked about: ${gap}.`);
      if (summaryHuman) parts.push(`${summaryHuman} joined the call.`);
      await m.query('update calls set summary = $2, next_step = $3, next_owner_id = $4 where id = $1', [callId, parts.join(' '), nextStep, nextOwner]);
    }

    // ---- a few product tickets drafted from Product Voice
    for (const [feature, title] of [['WhatsApp alerts', 'Send delivery reminders over WhatsApp'], ['GPS tracking', 'Show live vehicle location on a card']] as const) {
      await m.query(`insert into tickets (entity_id, title, body, source, status, created_by) values ($1,$2,$3,$4,'draft',$5)`, [entityId, title, 'Raised by several prospects during demos.', JSON.stringify({ origin: 'product_voice', feature }), userIds['kavya.menon']]);
    }
  });

  console.log('Seeded.');
  console.log(`  Workspace address : ${env.SEED_ENTITY_SLUG}`);
  console.log('  Sign in as        : anita.rao (Owner), vikram.shah (Admin), priya.sharma (Sales), meera.nair (Business Analyst), kavya.menon (Product)');
  console.log('  Password          : the DEFAULT_USER_PASSWORD value in backend/.env');
  await ds.destroy();
})().catch((e) => {
  console.error(e instanceof Error ? e.stack : e);
  process.exit(1);
});
