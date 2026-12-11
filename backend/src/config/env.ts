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
  // require: encrypted connection (hosted Postgres such as Neon); disable: plain local Postgres
  PGSSLMODE: z.enum(['disable', 'require']).default('disable'),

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

  // --- AI presenter, through OpenRouter. A blank or placeholder key keeps the built-in rule-based agent.
  OPENROUTER_API_KEY: z.string().default(''),
  OPENROUTER_BASE_URL: z.string().url().default('https://openrouter.ai/api/v1'),
  AGENT_BRAIN: z.enum(['llm', 'rules']).default('llm'),
  AGENT_MODEL: z.string().min(3).default('openai/gpt-4o-mini'),
  /** Comma-separated model ids OpenRouter tries if the main model is down or rate limited. */
  AGENT_FALLBACK_MODELS: z.string().default(''),
  /** 0 or unset = no cap: the model may think and write as long as it needs. */
  AGENT_MAX_TOKENS: z.coerce.number().int().min(0).default(0),
  AGENT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(20000),
  AGENT_HISTORY_TURNS: z.coerce.number().int().min(2).max(40).default(12),
  /** Lower is steadier and sticks to the product facts; 0.3 suits a presenter. */
  AGENT_TEMPERATURE: z.coerce.number().min(0).max(1.5).default(0.3),
  /** Model calls per turn: one to answer, more only when tools were used. */
  AGENT_MAX_ROUNDS: z.coerce.number().int().min(1).max(6).default(4),
  /** How hard the model thinks before answering. Low keeps the voice quick. */
  AGENT_REASONING_EFFORT: z.enum(['low', 'medium', 'high']).default('low'),
  AGENT_DEBUG: bool,
  LEARN_SAMPLE_STEP_MS: z.coerce.number().int().min(0).max(10000).default(1600),
  CRAWLER_PAGE_LIMIT: z.coerce.number().int().min(1).max(200).default(50),
  CRAWLER_TIMEOUT_MS: z.coerce.number().int().min(500).default(8000),
  CRAWLER_ALLOW_PRIVATE_HOSTS: bool,
  /** Learn with a real headless browser (signs in, handles single-page apps). Falls back to plain HTML when it cannot start. */
  CRAWLER_BROWSER: bool,
  /** Learn by doing: sign up a test account, sign in and create sample records. Only for products you own and can fill with test data. */
  CRAWLER_HANDS_ON: bool,
  /** After reading each page, click its buttons, tabs and rows to see what opens (dialogs, menus, detail pages). Safe: writes are blocked while it does. */
  CRAWLER_PROBE: bool,
  /** Most controls tried on each page. */
  CRAWLER_PROBE_PER_PAGE: z.coerce.number().int().min(1).max(40).default(10),
  /** Show signed-in products in the call window through a server-side browser (needs the learning browser). */
  REMOTE_VIEW: bool,
  /** Most signed-in product windows open at once. More are shown the plain way. */
  REMOTE_VIEW_MAX: z.coerce.number().int().min(1).max(20).default(3),
  /** Seconds without a request before a product window is closed. */
  REMOTE_VIEW_IDLE_SECONDS: z.coerce.number().int().min(20).default(120),
  /** Most browser actions the model may take in one learning run. */
  CRAWLER_HANDS_ON_STEPS: z.coerce.number().int().min(5).max(300).default(60),
  /** Path to Chrome or Edge. Leave empty to look in the usual places. */
  CRAWLER_BROWSER_PATH: z.string().default(''),
  CRAWLER_NAV_TIMEOUT_MS: z.coerce.number().int().min(1000).default(15000),

  /** Live demo operator: Playwright session that walks the approved product map. */
  AGENT_NAVIGATOR_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  AGENT_HEADLESS: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  AGENT_BROWSER_CHANNEL: z.string().default(''),
  OPENAI_API_KEY: z.string().default(''),
  GROQ_API_KEY: z.string().default(''),
  ELEVENLABS_API_KEY: z.string().default(''),
  ELEVENLABS_MODEL: z.string().default('eleven_turbo_v2_5'),
  TTS_PROVIDER: z.string().default(''),
  TTS_MODEL: z.string().default('elevenlabs/eleven-v4-turbo'),
  TTS_VOICE: z.string().default('george'),
  OPENAI_TTS_MODEL: z.string().default('gpt-4o-mini-tts'),
  OPENAI_TTS_VOICE: z.string().default('alloy'),
  STT_MODEL: z.string().default(''),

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

  // --- OAuth providers. Blank ids/secrets keep the provider disabled; the rest of the app is unaffected.
  // Google supports sign-up/sign-in and calendar free/busy. Microsoft is reserved for a later release.
  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),
  MICROSOFT_CLIENT_ID: z.string().default(''),
  MICROSOFT_CLIENT_SECRET: z.string().default(''),
  MICROSOFT_TENANT: z.string().default('common'),
  OAUTH_REDIRECT_BASE_URL: z.string().url().optional(),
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
