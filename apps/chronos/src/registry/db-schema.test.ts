import { describe, expect, test } from 'bun:test';

import { coreSchema, db } from '@filcdev/kernel/db';

import { moduleSchemas } from './generated-schemas';

// Importing the app composition root wires generated moduleSchemas into db.
await import('@/database');

describe('runtime database schema composition', () => {
  test('merges every module table into the Drizzle schema and relational query map', () => {
    const fullSchema: Record<string, unknown> = db._.fullSchema;
    const expectedTables = {
      ...coreSchema,
      ...moduleSchemas,
    };

    for (const tableName of Object.keys(expectedTables)) {
      expect(fullSchema[tableName]).toBeDefined();
      expect(
        (db._.schema as Record<string, unknown> | undefined)?.[tableName]
      ).toBeDefined();
      expect(db.query[tableName as keyof typeof db.query]).toBeDefined();
    }

    expect(Object.keys(moduleSchemas).length).toBeGreaterThan(0);
    expect(fullSchema.teacher).toBeDefined();
    expect(fullSchema.wifiUser).toBeDefined();
    expect(fullSchema.notification).toBeDefined();
  });
});
