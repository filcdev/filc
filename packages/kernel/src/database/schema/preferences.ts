import { jsonb, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

import { timestamps } from '../helpers';
import { user } from './authentication';

/**
 * Core per-user preferences. Domain preferences live in
 * `user_module_preferences`, one row per module registered through
 * `@filcdev/kernel/preferences`.
 */
export const userPreferences = pgTable('user_preferences', {
  id: uuid('id').primaryKey().defaultRandom(),
  language: text('language').default('hu').notNull(),
  ...timestamps,
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: 'cascade' }),
});

/**
 * One row per user and feature module: the module's opaque preference payload.
 * Module definitions registered in `@filcdev/kernel/preferences` own the
 * payload shape, defaults and patch semantics.
 */
export const userModulePreferences = pgTable(
  'user_module_preferences',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    moduleId: text('module_id').notNull(),
    preferences: jsonb('preferences')
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ...timestamps,
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [
    uniqueIndex('user_module_preferences_user_id_module_id_unique').on(
      table.userId,
      table.moduleId
    ),
  ]
);

export const preferencesSchema = { userPreferences, userModulePreferences };
