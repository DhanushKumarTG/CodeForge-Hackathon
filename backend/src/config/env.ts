import { z } from 'zod';

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

/** Every setting the API reads. Anything missing or malformed stops the process at boot. */
export const envSchema = z.object({
  APP_NAME: z.string().default('MetaMate'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['error', 'warn', 'log', 'debug', 'verbose']).default('log'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  PUBLIC_APP_URL: z.string().url().default('http://localhost:3000'),
  LIVEKIT_URL: z
    .string()
    .default('')
    .refine((url) => !url || /^wss?:\/\//.test(url), 'LIVEKIT_URL must use ws:// or wss://'),
  LIVEKIT_API_KEY: z.string().default(''),
  LIVEKIT_API_SECRET: z.string().default(''),

  PGHOST: z.string().default('localhost'),
  PGPORT: z.coerce.number().int().default(5432),
  PGUSER: z.string().min(1),
  PGPASSWORD: z.string().min(1, 'PGPASSWORD is empty in backend/.env'),
  PGDATABASE: z.string().min(1),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  JWT_EXPIRES_IN_HOURS: z.coerce.number().positive().default(12),
  COOKIE_NAME: z.string().default('mm_session'),
  COOKIE_SECURE: bool,
  SECRETS_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'SECRETS_KEY must be 64 hex characters'),
  PASSWORD_MIN_LENGTH: z.coerce.number().int().min(6).default(8),
  DEFAULT_USER_PASSWORD: z.string().min(6),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  LOGIN_RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().positive().default(60),

  HANDOFF_RESPECT_WORKING_HOURS: bool,
  HANDOFF_RESPONSE_SECONDS: z.coerce.number().int().positive().default(60),
  DEMO_SLOT_MINUTES: z.coerce.number().int().positive().default(30),
  REQUEST_LINK_TTL_HOURS: z.coerce.number().positive().default(72),

  LEARN_SAMPLE_STEP_MS: z.coerce.number().int().min(0).max(10000).default(1600),
  CRAWLER_PAGE_LIMIT: z.coerce.number().int().min(1).max(200).default(15),
  CRAWLER_TIMEOUT_MS: z.coerce.number().int().min(500).default(8000),
  CRAWLER_ALLOW_PRIVATE_HOSTS: bool,

  SEED_ENTITY_SLUG: z.string().default('tasknest'),
  SEED_ENTITY_NAME: z.string().default('TaskNest Pvt Ltd'),
  SEED_ENTITY_WEBSITE: z.string().default('https://tasknest.example'),
  SEED_PRODUCT_NAME: z.string().default('TaskNest'),
  SEED_PRODUCT_URL: z.string().default('https://tasknest.example'),
  SEED_PRODUCT_DEMO_USER: z.string().default('demo@tasknest.example'),
  SEED_PRODUCT_DEMO_PASSWORD: z.string().default('Demo@12345'),
  SEED_TIMEZONE: z.string().default('Asia/Kolkata'),
  SEED_WORK_START: z.string().default('09:00'),
  SEED_WORK_END: z.string().default('18:00'),
  SEED_SAMPLE_CALLS: z.coerce.number().int().min(0).max(200).default(14),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid configuration in backend/.env:\n${lines.join('\n')}`);
  }
  return parsed.data;
}
