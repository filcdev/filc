import { afterAll, beforeAll, describe, expect, it } from 'bun:test';

import z from 'zod';

import { configureEnv, defineEnvFragment, parseEnv } from './env';

const baseArgs = {
  CHRONOS_ADMIN_EMAIL: 'admin@example.com',
  CHRONOS_AUTH_SECRET: 'A'.repeat(44),
  CHRONOS_BASE_URL: 'http://localhost:3001',
  CHRONOS_DATABASE_URL: 'postgres://user:pass@localhost:5432/filc_test',
  CHRONOS_ENTRA_CLIENT_ID: 'client-id',
  CHRONOS_ENTRA_CLIENT_SECRET: 'client-secret',
  CHRONOS_ENTRA_TENANT_ID: 'tenant-id',
};

const kioskFragment = defineEnvFragment({
  CHRONOS_KIOSK_WEATHER_LOCATION: z.string().default('school'),
  CHRONOS_WEATHER_API_KEY: z.string().optional(),
  UNIFI_PORT: z.coerce.number().default(8443),
});

beforeAll(() => {
  configureEnv([]);
});

afterAll(() => {
  configureEnv([]);
});

describe('module env fragments', () => {
  it('composes module-owned fragments with core env and camel-cases keys', () => {
    configureEnv([kioskFragment]);
    const parsed = parseEnv({
      ...baseArgs,
      CHRONOS_WEATHER_API_KEY: 'weather-key',
    }) as Record<string, unknown>;

    expect(parsed.weatherApiKey).toBe('weather-key');
    expect(parsed.kioskWeatherLocation).toBe('school');
    expect(parsed.unifiPort).toBe(8443);
    expect(parsed.timeZone).toBe('Europe/Budapest');
  });

  it('falls back to the default zone when unset', () => {
    expect(
      parseEnv({ ...baseArgs, CHRONOS_TIME_ZONE: undefined }).timeZone
    ).toBe('Europe/Budapest');
  });

  it('rejects a zone Intl does not know', () => {
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_TIME_ZONE: 'Not/AZone' })
    ).toThrow(/time zone/i);
  });

  it('rejects duplicate env keys across core and module fragments', () => {
    expect(() =>
      configureEnv([defineEnvFragment({ CHRONOS_TIME_ZONE: z.string() })])
    ).toThrow(/declared more than once/);
  });
});
