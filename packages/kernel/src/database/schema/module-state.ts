import { boolean, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

import { user } from './authentication';

/**
 * Persisted admin toggles for optional modules. Absence of a row means the
 * module is enabled; required modules stay enabled regardless of storage.
 */
export const moduleState = pgTable('module_state', {
  enabled: boolean('enabled').notNull().default(true),
  moduleId: text('module_id').primaryKey(),
  updatedAt: timestamp('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
  updatedBy: uuid('updated_by').references(() => user.id, {
    onDelete: 'set null',
  }),
});

export const moduleStateSchema = { moduleState };
