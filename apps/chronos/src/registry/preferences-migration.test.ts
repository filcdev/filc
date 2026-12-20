import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SQL } from 'bun';
import { drizzle } from 'drizzle-orm/bun-sql';
import { migrate } from 'drizzle-orm/bun-sql/migrator';

const databaseUrl = process.env.CHRONOS_MIGRATION_TEST_DATABASE_URL;
const migrationsFolder = join(import.meta.dirname, '../database/migrations');

// Opt-in DB integration test: point CHRONOS_MIGRATION_TEST_DATABASE_URL at a
// throwaway Postgres (see apps/e2e/compose.test.yml) to run it; otherwise it
// is skipped so the regular suite needs no database. The test creates and
// drops its own uniquely named database.
const describeDb = databaseUrl ? describe : describe.skip;

const replaceDatabase = (url: string, database: string): string => {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
};

type LegacySeed = {
  id: string;
  email: string;
  language: string;
  theme: string;
  timetableView: string;
  notificationPreferences: Record<string, unknown>;
  colorScheme: string;
  siteThemeAcknowledged: string | null;
  siteThemeEnabled: boolean;
  timetableClassColors: Record<string, unknown>;
  timetableGroupDisplay: string;
  timetableNowHighlight: boolean;
  createdAt: string;
  updatedAt: string;
};

const legacySeeds: LegacySeed[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    email: 'legacy-one@example.test',
    language: 'en',
    theme: 'dark',
    timetableView: 'teacher',
    notificationPreferences: {
      blogPost: true,
      channelsEnabled: true,
      substitution: false,
    },
    colorScheme: 'nord',
    siteThemeAcknowledged: 'halloween',
    siteThemeEnabled: false,
    timetableClassColors: { math: 3 },
    timetableGroupDisplay: 'hide',
    timetableNowHighlight: false,
    createdAt: '2025-01-02 03:04:05',
    updatedAt: '2025-02-03 04:05:06',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    email: 'legacy-two@example.test',
    language: 'hu',
    theme: 'system',
    timetableView: 'class',
    notificationPreferences: {
      announcement: true,
      channelsEnabled: false,
    },
    colorScheme: 'default',
    siteThemeAcknowledged: null,
    siteThemeEnabled: true,
    timetableClassColors: {},
    timetableGroupDisplay: 'highlight',
    timetableNowHighlight: true,
    createdAt: '2025-03-04 05:06:07',
    updatedAt: '2025-04-05 06:07:08',
  },
];

describeDb('preference backfill migrations (0036-0038)', () => {
  let admin: SQL | undefined;
  let client: SQL | undefined;
  let tempDir: string | undefined;
  const databaseName = `filc_preferences_migration_${crypto
    .randomUUID()
    .replaceAll('-', '')}`;

  beforeAll(async () => {
    if (!databaseUrl) {
      return;
    }
    admin = new SQL({
      adapter: 'postgres',
      prepare: false,
      url: replaceDatabase(databaseUrl, 'postgres'),
    });
    await admin.unsafe(`CREATE DATABASE "${databaseName}"`);

    client = new SQL({
      adapter: 'postgres',
      prepare: false,
      url: replaceDatabase(databaseUrl, databaseName),
    });

    tempDir = mkdtempSync(join(tmpdir(), 'filc-preferences-migration-'));
    cpSync(migrationsFolder, tempDir, { recursive: true });
    const journalPath = join(tempDir, 'meta/_journal.json');
    const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as {
      entries: Array<{ idx: number }>;
    };
    journal.entries = journal.entries.filter((entry) => entry.idx <= 36);
    writeFileSync(journalPath, JSON.stringify(journal));

    const db = drizzle({ client });
    // Bring the throwaway database up to the schema before 0037.
    await migrate(db, { migrationsFolder: tempDir });

    for (const seed of legacySeeds) {
      await client.unsafe(
        `INSERT INTO "user" ("id", "email", "name", "email_verified", "created_at", "updated_at")
         VALUES ($1, $2, $3, $4, $5::timestamp, $6::timestamp)`,
        [
          seed.id,
          seed.email,
          'Legacy User',
          false,
          seed.createdAt,
          seed.updatedAt,
        ]
      );
      await client.unsafe(
        `INSERT INTO "user_preferences" (
           "user_id", "language", "theme", "timetable_view",
           "notification_preferences", "created_at", "updated_at",
           "color_scheme", "site_theme_acknowledged", "site_theme_enabled",
           "timetable_class_colors", "timetable_group_display",
           "timetable_now_highlight"
         ) VALUES (
           $1, $2, $3, $4, $5::jsonb, $6::timestamp, $7::timestamp,
           $8, $9, $10, $11::jsonb, $12, $13
         )`,
        [
          seed.id,
          seed.language,
          seed.theme,
          seed.timetableView,
          JSON.stringify(seed.notificationPreferences),
          seed.createdAt,
          seed.updatedAt,
          seed.colorScheme,
          seed.siteThemeAcknowledged,
          seed.siteThemeEnabled,
          JSON.stringify(seed.timetableClassColors),
          seed.timetableGroupDisplay,
          seed.timetableNowHighlight,
        ]
      );
    }

    // Apply the real 0037 backfill and 0038 column drops.
    await migrate(db, { migrationsFolder });
  });

  afterAll(async () => {
    await client?.close();
    if (admin && databaseUrl) {
      await admin.unsafe(
        `DROP DATABASE IF EXISTS "${databaseName}" WITH (FORCE)`
      );
      await admin.close();
    }
    if (tempDir) {
      rmSync(tempDir, { force: true, recursive: true });
    }
  });

  test('backfills each legacy user_preferences column into its module payload and drops the old columns', async () => {
    if (!client) {
      throw new Error('migration test database client is not initialized');
    }

    const rows = (await client.unsafe(
      `SELECT "user_id", "module_id", "preferences"
       FROM "user_module_preferences"
       ORDER BY "user_id", "module_id"`
    )) as Array<Record<string, unknown>>;
    const payloads = new Map<string, Record<string, unknown>>();
    for (const row of rows) {
      const key = `${String(row.user_id)}:${String(row.module_id)}`;
      const preferences =
        typeof row.preferences === 'string'
          ? (JSON.parse(row.preferences) as Record<string, unknown>)
          : (row.preferences as Record<string, unknown>);
      payloads.set(key, preferences);
    }

    expect(payloads.size).toBe(6);
    for (const seed of legacySeeds) {
      expect(payloads.get(`${seed.id}:theme`)).toEqual({
        colorScheme: seed.colorScheme,
        theme: seed.theme,
        siteThemeAcknowledged: seed.siteThemeAcknowledged,
        siteThemeEnabled: seed.siteThemeEnabled,
      });
      expect(payloads.get(`${seed.id}:timetable`)).toEqual({
        timetableView: seed.timetableView,
        timetableClassColors: seed.timetableClassColors,
        timetableGroupDisplay: seed.timetableGroupDisplay,
        timetableNowHighlight: seed.timetableNowHighlight,
      });
      expect(payloads.get(`${seed.id}:notifications`)).toEqual({
        notificationPreferences: seed.notificationPreferences,
      });
    }

    const columns = (await client.unsafe(
      `SELECT "column_name"
       FROM "information_schema"."columns"
       WHERE "table_schema" = 'public' AND "table_name" = 'user_preferences'
       ORDER BY "ordinal_position"`
    )) as Array<Record<string, unknown>>;
    expect(columns.map((row) => String(row.column_name))).toEqual([
      'id',
      'user_id',
      'language',
      'created_at',
      'updated_at',
    ]);

    const coreRows = (await client.unsafe(
      `SELECT "user_id", "language"
       FROM "user_preferences"
       ORDER BY "user_id"`
    )) as Array<Record<string, unknown>>;
    expect(
      coreRows.map((row) => ({
        language: String(row.language),
        userId: String(row.user_id),
      }))
    ).toEqual(
      [...legacySeeds]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((seed) => ({ language: seed.language, userId: seed.id }))
    );

    const timestampRows = (await client.unsafe(
      `SELECT "user_id", "module_id", "created_at", "updated_at"
       FROM "user_module_preferences"
       WHERE "user_id" = $1
       ORDER BY "module_id"`,
      [legacySeeds[0]?.id]
    )) as Array<Record<string, unknown>>;
    for (const row of timestampRows) {
      expect(row.created_at).toBeInstanceOf(Date);
      expect(row.updated_at).toBeInstanceOf(Date);
      expect(
        (row.updated_at as Date).getTime() > (row.created_at as Date).getTime()
      ).toBe(true);
    }
  });
});
