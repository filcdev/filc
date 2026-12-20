import {
  type CamelKeys,
  camelKeys,
  type ReplaceKeys,
  replaceKeys,
} from 'string-ts';
import z from 'zod';

import { DEFAULT_TIME_ZONE, isTimeZone } from './time-zone';

const MIN_SECRET_LENGTH = 32;
const MIN_PORT = 1;
const MAX_PORT = 65_535;
const DEFAULT_PORT = 3001;
const DEFAULT_MAX_HTTP_HEADER_SIZE = 65_536;

/** Shared boolean parser for core and module-owned env fragments. */
export const envBoolean = z.preprocess((v) => {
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
  CHRONOS_DATABASE_URL: z.url(),
  CHRONOS_DRIZZLE_DEBUG: envBoolean.default(false),
  CHRONOS_ENTRA_CLIENT_ID: z.string(),
  CHRONOS_ENTRA_CLIENT_SECRET: z.string().optional(),
  CHRONOS_ENTRA_TENANT_ID: z.string(),

  CHRONOS_LOG_LEVEL: z
    .enum(['trace', 'debug', 'info', 'warning', 'error'])
    .default('info'),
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

  CHRONOS_SENTRY_DSN: z.url().optional(),
  CHRONOS_SENTRY_ENVIRONMENT: z.string().optional(),
  CHRONOS_SENTRY_RELEASE: z.string().optional(),
  CHRONOS_SENTRY_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(1.0),
  CHRONOS_SENTRY_TRACES_SAMPLE_RATE: z.coerce
    .number()
    .min(0)
    .max(1)
    .default(0.1),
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
});

const authRefinement = {
  message: 'Required unless CHRONOS_OAUTH_PROXY_URL points at another origin',
  path: ['CHRONOS_ENTRA_CLIENT_SECRET'],
};

const isAuthConfigValid = (value: z.infer<typeof envShape>): boolean => {
  // A proxied environment (a preview) redirects to the proxy origin, which
  // exchanges the code and hands the profile back, so it never calls Entra's
  // token endpoint. Everyone else terminates the flow and needs a secret.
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
};

/** One module-owned env fragment, composed with the core env at boot. */
export type EnvFragment<TShape extends z.ZodRawShape = z.ZodRawShape> = {
  readonly shape: TShape;
};

/**
 * Declare a module-owned group of env variables. Keys use the same
 * `CHRONOS_`/plain naming convention as the core schema; the kernel composes
 * every registered fragment, rejects duplicate keys and produces the same
 * camelCase `env` shape modules read through `moduleEnv`.
 */
export const defineEnvFragment = <const TShape extends z.ZodRawShape>(
  shape: TShape
): EnvFragment<TShape> => ({ shape });

type FragmentOutput<TShape extends z.ZodRawShape> = {
  [K in keyof TShape]: z.infer<TShape[K]>;
};

export type FragmentEnv<TShape extends z.ZodRawShape> = CamelKeys<
  ReplaceKeys<FragmentOutput<TShape>, 'CHRONOS_', ''>
>;

export type CoreEnv = CamelKeys<
  ReplaceKeys<z.infer<ReturnType<typeof envShape.refine>>, 'CHRONOS_', ''>
>;

type AnyEnvFragment = EnvFragment<z.ZodRawShape>;

let fragments: readonly AnyEnvFragment[] = [];
let parsedEnv: CoreEnv & Record<string, unknown> = {} as CoreEnv &
  Record<string, unknown>;
let envParsed = false;

type CoreZodType = z.core.$ZodType;

const composeShape = (
  moduleFragments: readonly AnyEnvFragment[]
): Record<string, CoreZodType> => {
  const shape = { ...envShape.shape } as Record<string, CoreZodType>;
  for (const fragment of moduleFragments) {
    for (const [key, schema] of Object.entries(fragment.shape)) {
      if (key in shape) {
        throw new Error(
          `Environment key "${key}" is declared more than once (core env or overlapping module fragments)`
        );
      }
      shape[key] = schema;
    }
  }
  return shape;
};

const parseWithFragments = (
  args: Record<string, unknown>,
  moduleFragments: readonly AnyEnvFragment[]
): CoreEnv & Record<string, unknown> => {
  const schema = z
    .object(composeShape(moduleFragments))
    .refine(
      isAuthConfigValid as (value: Record<string, unknown>) => boolean,
      authRefinement
    );
  return camelKeys(replaceKeys(schema.parse(args), 'CHRONOS_', '')) as CoreEnv &
    Record<string, unknown>;
};

/**
 * Register the module-owned env fragments composed by the kernel. Call once at
 * boot (the Chronos `env-config` side-effect import) before anything reads
 * `env`; duplicate keys or late configuration fail loudly.
 */
export const configureEnv = (
  moduleFragments: readonly AnyEnvFragment[] = []
): void => {
  if (envParsed) {
    throw new Error(
      'Environment was already read; configure module env fragments before the first env access'
    );
  }
  // Validate overlaps eagerly, before the first property access.
  composeShape(moduleFragments);
  fragments = moduleFragments;
};

const getParsedEnv = (): CoreEnv & Record<string, unknown> => {
  if (!envParsed) {
    parsedEnv = parseWithFragments(Bun.env, fragments);
    envParsed = true;
  }
  return parsedEnv;
};

/**
 * The core environment object. It is a lazy proxy so module env fragments can
 * be registered by the composition root before the first env read, while
 * `import { env } from '@filcdev/kernel/env'` stays a plain object at call
 * sites.
 */
export const env: CoreEnv = new Proxy({} as CoreEnv, {
  get(_target, property) {
    if (typeof property !== 'string') {
      return undefined;
    }
    const values = getParsedEnv();
    return values[property];
  },
  has(_target, property) {
    return typeof property === 'string' && property in getParsedEnv();
  },
  ownKeys() {
    return Reflect.ownKeys(getParsedEnv());
  },
  getOwnPropertyDescriptor(_target, property) {
    if (typeof property !== 'string') {
      return undefined;
    }
    const values = getParsedEnv();
    if (!(property in values)) {
      return undefined;
    }
    return {
      configurable: true,
      enumerable: true,
      value: values[property],
      writable: false,
    };
  },
});

export const parseEnv = (args: Record<string, unknown>): CoreEnv =>
  parseWithFragments(args, fragments);

/**
 * A typed view over one module-owned env fragment. The fragment is
 * self-registered when the environment has not been read yet, so importing a
 * module in isolation (a script or test) still works; the composition root
 * should register every fragment with `configureEnv` at boot.
 */
export const moduleEnv = <const TShape extends z.ZodRawShape>(
  fragment: EnvFragment<TShape>
): FragmentEnv<TShape> => {
  const resolve = (): CoreEnv & Record<string, unknown> => {
    if (!fragments.includes(fragment) && !envParsed) {
      fragments = [...fragments, fragment];
    }
    if (!fragments.includes(fragment)) {
      throw new Error(
        'Module env fragment was not registered before the environment was read; add it to configureEnv at boot'
      );
    }
    return getParsedEnv();
  };

  return new Proxy({} as FragmentEnv<TShape>, {
    get(_target, property) {
      if (typeof property !== 'string') {
        return undefined;
      }
      const values = resolve();
      return values[property];
    },
    has(_target, property) {
      return typeof property === 'string' && property in resolve();
    },
  });
};
