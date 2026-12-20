import { afterEach, beforeAll, beforeEach, expect, mock, test } from 'bun:test';

const noop = () => undefined;
await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: noop,
    error: noop,
    info: noop,
    trace: noop,
    warn: noop,
    warning: noop,
  }),
}));
await mock.module('@filcdev/kernel/db', () => ({
  db: {
    select: () => ({
      from: () => ({ where: () => Promise.resolve([]) }),
    }),
  },
}));

const { applyModuleStateChanges, configureModules, resetModuleRuntime } =
  await import('@filcdev/kernel/module');
const { parseKioskConfig } = await import('@filcdev/module-kiosk/public');
const { registerNavigatorKioskKind } = await import('./kiosk-kind');
const { navigatorKioskConfigSchema } = await import('./schemas');

const manifests = [
  { dependsOn: [], id: 'kiosk', required: false, routeKeys: ['kiosk'] },
  {
    dependsOn: ['kiosk'],
    id: 'navigator',
    required: false,
    routeKeys: ['navigator'],
  },
] as const;

beforeAll(() => {
  registerNavigatorKioskKind();
});

beforeEach(() => {
  resetModuleRuntime();
  configureModules(manifests);
});

afterEach(() => {
  resetModuleRuntime();
});

test('navigator kiosk config migrates legacy keys and applies defaults', () => {
  const parsed = navigatorKioskConfigSchema.parse({
    idleResetMs: 120_000,
    petrikNewsFeedUrl: 'https://example.com/feed/',
  });
  expect(parsed.idleResetSeconds).toBe(120);
  expect(parsed.petrikNewsEnabled).toBe(false);
  expect(parsed.petrikNewsFeedUrl).toBe('https://example.com/feed/');
  expect(parsed.startLocation).toBeNull();
});

test('navigator kiosk kind validates while enabled and is rejected when disabled', async () => {
  expect(await parseKioskConfig('navigator', {})).toMatchObject({
    idleResetSeconds: 60,
    petrikNewsEnabled: false,
    startLocation: null,
  });

  applyModuleStateChanges([{ enabled: false, moduleId: 'navigator' }]);
  await expect(parseKioskConfig('navigator', {})).rejects.toMatchObject({
    code: 'MODULE_DISABLED',
    data: { moduleId: 'navigator' },
  });

  // TV kiosks continue to work while navigator is disabled.
  expect(await parseKioskConfig('tv', { departures: [] })).toBeTruthy();
});
