import { camelKeys, replaceKeys } from 'string-ts';
import z from 'zod';

import { DEFAULT_TIME_ZONE, isTimeZone } from '@/utils/time-zone';

const MIN_SECRET_LENGTH = 32;
const MIN_PORT = 1;
const MAX_PORT = 65_535;
const DEFAULT_PORT = 3001;
const DEFAULT_MAX_HTTP_HEADER_SIZE = 65_536;

const boolean = z.preprocess((v) => {
  if (typeof v === 'string') {
    return v.toLowerCase() === 'true';
  }
  return Boolean(v);
}, z.boolean());

const envShape = z.object({
  CHRONOS_ADMIN_EMAIL: z.email(),
  CHRONOS_API_KEY_RATE_LIMIT_MAX: z.coerce.number().default(120),
  CHRONOS_API_KEY_RATE_LIMIT_WINDOW_MS: z.coerce.number().default(60_000),
  CHRONOS_AUTH_SECRET: z.base64().min(MIN_SECRET_LENGTH),
  CHRONOS_BASE_URL: z.url(),
  CHRONOS_BKK_API_KEY: z.string().optional(),
  CHRONOS_DATABASE_URL: z.url(),
  CHRONOS_DRIZZLE_DEBUG: boolean.default(false),
  // Gates the three test-notification endpoints (`notifications.test`,
  // `sendTest`, `previewTest`). They can inject a notification of any type into
  // another user's inbox and send mail to an arbitrary address, so they are off
  // unless explicitly requested.
  CHRONOS_ENABLE_TEST_NOTIFICATIONS: boolean.default(false),
  CHRONOS_ENTRA_CLIENT_ID: z.string(),
  CHRONOS_ENTRA_CLIENT_SECRET: z.string().optional(),
  CHRONOS_ENTRA_TENANT_ID: z.string(),

  CHRONOS_FCM_CREDENTIALS: z.string().optional(),
  CHRONOS_FCM_PROJECT_ID: z.string().optional(),
  CHRONOS_FREERADIUS_IP: z.string().optional(),
  CHRONOS_FREERADIUS_SHARED_SECRET: z.string().optional(),
  // The mailbox Graph sends as; defaults to CHRONOS_SMTP_FROM_EMAIL.
  CHRONOS_GRAPH_MAILBOX: z.email().optional(),
  CHRONOS_KIOSK_WEATHER_LOCATION: z
    .string()
    .default('47.50535837979173,19.090123083749727'),
  // Operator-supplied KRÉTA name dictionary; defaults to `kreta-names.json`
  // in the process working directory.
  CHRONOS_KRETA_NAMES_PATH: z.string().optional(),
  CHRONOS_LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warning', 'error'])
    .default('info'),
  // A dedicated Entra app for mail, used by both transports: SMTP XOAUTH2
  // ("Office 365 Exchange Online", application permission SMTP.SendAsApp) and
  // Graph (Mail.Send). Unset, each field falls back to the sign-in app's
  // CHRONOS_ENTRA_* value, so one registration keeps working.
  CHRONOS_MAIL_ENTRA_CLIENT_ID: z.string().optional(),
  CHRONOS_MAIL_ENTRA_CLIENT_SECRET: z.string().optional(),
  CHRONOS_MAIL_ENTRA_TENANT_ID: z.string().optional(),
  // Which transport delivers notification email: "smtp" (Mailpit in
  // development) or "graph" (Microsoft Graph app-only Mail.Send).
  CHRONOS_MAIL_TRANSPORT: z.enum(['smtp', 'graph']).default('smtp'),
  // Bun's request-head cap (16 KiB by default) answers 431 before any route
  // runs; the OAuth proxy hands a preview its whole login payload in a query
  // string. An empty or whitespace-only value keeps the default, the way the
  // old `${CHRONOS_MAX_HTTP_HEADER_SIZE:-65536}` shell default did. The value
  // is digits only: Bun's `--max-http-header-size` flag (which the image passes
  // first) rejects `1e3`, `0x1000`, trailing spaces and the like, and the app
  // takes the narrower digits-only form.
  CHRONOS_MAX_HTTP_HEADER_SIZE: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z
      .string()
      .regex(/^\d+$/)
      .transform(Number)
      .pipe(z.number().int().positive())
      .default(DEFAULT_MAX_HTTP_HEADER_SIZE)
  ),
  // Defaults to production: the development branch opens the test-notification
  // endpoints to every signed-in user, echoes internal error messages to
  // clients and reflects any CORS origin. Making it explicit opt-in means a
  // deployment that forgets to set it fails safe. Set CHRONOS_MODE=development
  // to get the pretty logs and the test endpoints.
  CHRONOS_MODE: z.enum(['development', 'production']).default('production'),
  CHRONOS_NOTIFICATION_DELAY_ANNOUNCEMENT: z.coerce
    .number()
    .int()
    .min(0)
    .default(60),
  CHRONOS_NOTIFICATION_DELAY_BLOG_POST: z.coerce
    .number()
    .int()
    .min(0)
    .default(60),
  // Debounced types: an edit inside the window cancels and re-arms the timer,
  // so the window has to be at least one second. Zero would fire on the next
  // timer tick and defeat the debounce entirely.
  CHRONOS_NOTIFICATION_DELAY_MOVED_LESSON: z.coerce
    .number()
    .int()
    .min(1)
    .default(60),

  CHRONOS_NOTIFICATION_DELAY_SUBSTITUTION: z.coerce
    .number()
    .int()
    .min(1)
    .default(60),
  CHRONOS_NOTIFICATION_DELAY_SYSTEM_MESSAGE: z.coerce
    .number()
    .int()
    .min(0)
    .default(60),
  CHRONOS_OAUTH_PROXY_SECRET: z.string().optional(),
  // OAuth proxy: lets preview deployments sign in through the production
  // origin, because Entra rejects wildcard redirect URIs. Both must be set for
  // the plugin to be registered; see docs/entra-setup.md.
  CHRONOS_OAUTH_PROXY_URL: z.url().optional(),
  CHRONOS_PORT: z.coerce
    .number()
    .min(MIN_PORT)
    .max(MAX_PORT)
    .default(DEFAULT_PORT),
  CHRONOS_RATE_LIMIT_COOKIE_NAME: z.string().default('filc_rl_id'),
  CHRONOS_RATE_LIMIT_MAX: z.coerce.number().default(180),
  CHRONOS_RATE_LIMIT_WINDOW_MS: z.coerce.number().default(30_000),
  CHRONOS_REAL_IP_HEADER: z.string().optional(),

  CHRONOS_S3_ACCESS_KEY_ID: z.string().optional(),
  CHRONOS_S3_BUCKET: z.string().optional(),
  CHRONOS_S3_ENDPOINT: z.url().optional(),
  CHRONOS_S3_REGION: z.string().default('garage'),
  CHRONOS_S3_SECRET_ACCESS_KEY: z.string().optional(),
  CHRONOS_SENTRY_DSN: z.url().optional(),
  CHRONOS_SENTRY_ENVIRONMENT: z.string().optional(),
  CHRONOS_SENTRY_RELEASE: z.string().optional(),
  CHRONOS_SENTRY_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(1.0),
  CHRONOS_SENTRY_TRACES_SAMPLE_RATE: z.coerce
    .number()
    .min(0)
    .max(1)
    .default(0.1),
  CHRONOS_SMTP_AUTH: z.enum(['basic', 'oauth2']).default('basic'),
  CHRONOS_SMTP_FROM_EMAIL: z.string().optional(),
  CHRONOS_SMTP_FROM_NAME: z.string().optional(),

  CHRONOS_SMTP_HOST: z.string().optional(),
  CHRONOS_SMTP_PASS: z.string().optional(),
  CHRONOS_SMTP_PORT: z.coerce.number().default(587),
  CHRONOS_SMTP_SECURE: boolean.default(false),
  CHRONOS_SMTP_USER: z.string().optional(),
  CHRONOS_TIME_ZONE: z
    .string()
    .refine(isTimeZone, { message: 'Must be a valid IANA time zone' })
    // `prefault` (not `default`) so the fallback itself runs the refine: a
    // typo'd default must fail the env parse instead of shipping an unknown zone.
    .prefault(DEFAULT_TIME_ZONE),
  CHRONOS_TRUSTED_ORIGINS: z.preprocess(
    (v) => (typeof v === 'string' ? v.split(',').map((s) => s.trim()) : v),
    z.array(z.url()).optional()
  ),
  CHRONOS_WEATHER_API_KEY: z.string().optional(),
  CHRONOS_WIFI_CA_CERT_PATH: z.string().optional(),
  CHRONOS_WIFI_CONTROLLER_PROVIDER: z.enum(['none', 'unifi']).default('none'),
  CHRONOS_WIFI_ENABLED: boolean.default(false),
  CHRONOS_WIFI_ENCRYPTION_SECRET: z.string().optional(),
  CHRONOS_WIFI_SSID: z.string().optional(),
  UNIFI_HOST: z.string().optional(),
  UNIFI_INSECURE_TLS: boolean.default(false),
  UNIFI_PASSWORD: z.string().optional(),
  UNIFI_PORT: z.coerce.number().min(MIN_PORT).max(MAX_PORT).default(8443),
  UNIFI_USERNAME: z.string().optional(),
});

const envSchema = envShape.refine(
  // A proxied environment (a preview) redirects to the proxy origin, which
  // exchanges the code and hands the profile back, so it never calls Entra's
  // token endpoint. Everyone else terminates the flow and needs a secret.
  (value) => {
    if (value.CHRONOS_ENTRA_CLIENT_SECRET !== undefined) {
      return true;
    }

    const {
      CHRONOS_OAUTH_PROXY_SECRET: proxySecret,
      CHRONOS_OAUTH_PROXY_URL: proxyUrl,
    } = value;

    // The proxy origin is not proxied: both origins match, better-auth stands
    // the plugin down there, and that environment exchanges codes itself.
    return (
      proxyUrl !== undefined &&
      proxySecret !== undefined &&
      new URL(proxyUrl).origin !== new URL(value.CHRONOS_BASE_URL).origin
    );
  },
  {
    message: 'Required unless CHRONOS_OAUTH_PROXY_URL points at another origin',
    path: ['CHRONOS_ENTRA_CLIENT_SECRET'],
  }
);

const makeTypedEnvironment =
  <T>(schema: (v: unknown) => T) =>
  (args: Record<string, unknown>) =>
    camelKeys(replaceKeys(schema({ ...args }), 'CHRONOS_', ''));

const getEnv = makeTypedEnvironment((v) => envSchema.parse(v));

export const env = getEnv(Bun.env);
export const parseEnv = getEnv;
