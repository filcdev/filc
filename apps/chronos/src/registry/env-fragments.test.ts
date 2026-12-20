import { beforeAll, describe, expect, it } from 'bun:test';

import { configureEnv, defineEnvFragment, parseEnv } from '@filcdev/kernel/env';
import { storageEnvFragment } from '@filcdev/kernel/storage';
import { activityLogEnvFragment } from '@filcdev/module-activity-log/env';
import { kioskEnvFragment } from '@filcdev/module-kiosk/env';
import { newsEnvFragment } from '@filcdev/module-news/env';
import { notificationsEnvFragment } from '@filcdev/module-notifications/env';
import { timetableEnvFragment } from '@filcdev/module-timetable/env';
import { wifiEnvFragment } from '@filcdev/module-wifi/env';
import z from 'zod';

const baseArgs = {
  CHRONOS_ADMIN_EMAIL: 'admin@example.com',
  CHRONOS_AUTH_SECRET: 'A'.repeat(44),
  CHRONOS_BASE_URL: 'http://localhost:3001',
  CHRONOS_DATABASE_URL: 'postgres://user:pass@localhost:5432/filc_test',
  CHRONOS_ENTRA_CLIENT_ID: 'client-id',
  CHRONOS_ENTRA_CLIENT_SECRET: 'client-secret',
  CHRONOS_ENTRA_TENANT_ID: 'tenant-id',
};

const fragments = [
  activityLogEnvFragment,
  kioskEnvFragment,
  newsEnvFragment,
  notificationsEnvFragment,
  storageEnvFragment,
  timetableEnvFragment,
  wifiEnvFragment,
];

beforeAll(() => {
  configureEnv(fragments);
});

describe('module env fragments', () => {
  it('composes defaults for every migrated module group', () => {
    const parsed = parseEnv(baseArgs) as Record<string, unknown>;

    expect(parsed.activityLogRetentionDays).toBe(180);
    expect(parsed.enableTestNotifications).toBe(false);
    expect(parsed.mailTransport).toBe('smtp');
    expect(parsed.smtpAuth).toBe('basic');
    expect(parsed.smtpPort).toBe(587);
    expect(parsed.smtpSecure).toBe(false);
    expect(parsed.notificationDelayAnnouncement).toBe(60);
    expect(parsed.notificationDelayBlogPost).toBe(60);
    expect(parsed.notificationDelaySystemMessage).toBe(60);
    expect(parsed.notificationDelayMovedLesson).toBe(60);
    expect(parsed.notificationDelaySubstitution).toBe(60);
    expect(parsed.s3Region).toBe('garage');
    expect(parsed.wifiEnabled).toBe(false);
    expect(parsed.wifiControllerProvider).toBe('none');
    expect(parsed.kioskWeatherLocation).toBe(
      '47.50535837979173,19.090123083749727'
    );
  });

  it('parses custom module values without changing their names', () => {
    const parsed = parseEnv({
      ...baseArgs,
      CHRONOS_ACTIVITY_LOG_RETENTION_DAYS: '90',
      CHRONOS_ENABLE_TEST_NOTIFICATIONS: 'true',
      CHRONOS_MAIL_TRANSPORT: 'graph',
      CHRONOS_SMTP_PORT: '2525',
      CHRONOS_SMTP_SECURE: 'true',
      CHRONOS_NOTIFICATION_DELAY_ANNOUNCEMENT: '0',
      CHRONOS_NOTIFICATION_DELAY_SUBSTITUTION: '1',
      CHRONOS_S3_ENDPOINT: 'https://storage.example.com',
      CHRONOS_S3_REGION: 'eu',
    }) as Record<string, unknown>;

    expect(parsed.activityLogRetentionDays).toBe(90);
    expect(parsed.enableTestNotifications).toBe(true);
    expect(parsed.mailTransport).toBe('graph');
    expect(parsed.smtpPort).toBe(2525);
    expect(parsed.smtpSecure).toBe(true);
    expect(parsed.notificationDelayAnnouncement).toBe(0);
    expect(parsed.notificationDelaySubstitution).toBe(1);
    expect(parsed.s3Endpoint).toBe('https://storage.example.com');
    expect(parsed.s3Region).toBe('eu');
  });

  it('rejects invalid module values', () => {
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_MAIL_TRANSPORT: 'pigeon' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_NOTIFICATION_DELAY_MOVED_LESSON: '0' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_NOTIFICATION_DELAY_SUBSTITUTION: '0' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_S3_ENDPOINT: 'not-a-url' })
    ).toThrow();
    expect(() =>
      parseEnv({ ...baseArgs, CHRONOS_ACTIVITY_LOG_RETENTION_DAYS: '0' })
    ).toThrow();
  });

  it('keeps module fragments key-disjoint and rejects duplicates', () => {
    const keys = fragments.flatMap((fragment) => Object.keys(fragment.shape));
    expect(new Set(keys).size).toBe(keys.length);

    expect(() =>
      configureEnv([
        ...fragments,
        defineEnvFragment({ CHRONOS_S3_ENDPOINT: z.string() }),
      ])
    ).toThrow(/declared more than once/);
  });
});
