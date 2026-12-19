import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { timestamps } from '@/database/helpers';
import { user } from '@/database/schema/authentication';
import type { NotificationPreferences } from '@/utils/notifications/types';
import { NOTIFICATION_PREFERENCES_COLUMN_DEFAULT } from '@/utils/notifications/types';

export const userPreferences = pgTable('user_preferences', {
  id: uuid('id').primaryKey().defaultRandom(),
  /** The visitor's own palette; see `colorSchemeIds` in `@filcdev/api`. */
  colorScheme: text('color_scheme').default('default').notNull(),
  language: text('language').default('hu').notNull(),
  notificationPreferences: jsonb('notification_preferences')
    // Partial: readers merge `DEFAULT_NOTIFICATION_PREFERENCES` over it.
    .$type<Partial<NotificationPreferences>>()
    .notNull()
    .default(NOTIFICATION_PREFERENCES_COLUMN_DEFAULT),
  /**
   * The seasonal skin this visitor has already been told about. It exists so a
   * skin is announced once, not on every visit, and it is the skin id rather
   * than a timestamp so switching to a new skin asks again.
   */
  siteThemeAcknowledged: text('site_theme_acknowledged'),
  /** Whether an active seasonal skin may paint over the visitor's palette. */
  siteThemeEnabled: boolean('site_theme_enabled').default(true).notNull(),
  theme: text('theme').default('system').notNull(),
  timetableClassColors: jsonb('timetable_class_colors')
    .$type<Record<string, number>>()
    .notNull()
    .default({}),
  /** How split (division) classes are shown: highlight the user's group, or hide the others. */
  timetableGroupDisplay: text('timetable_group_display')
    .default('highlight')
    .notNull(),
  /** Whether the timetable grid highlights today, the current and next lesson. */
  timetableNowHighlight: boolean('timetable_now_highlight')
    .default(true)
    .notNull(),
  timetableView: text('timetable_view').default('class').notNull(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: 'cascade' }),
  ...timestamps,
});

export const notification = pgTable(
  'notification',
  {
    content: text('content').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    id: uuid('id').primaryKey().defaultRandom(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    read: boolean('read').default(false).notNull(),
    title: text('title').notNull(),
    type: text('type').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [
    index('notification_user_id_created_at_idx').on(
      t.userId,
      t.createdAt.desc()
    ),
    index('notification_created_at_idx').on(t.createdAt),
  ]
);

export const fcmToken = pgTable(
  'fcm_token',
  {
    createdAt: timestamp('created_at').notNull().defaultNow(),
    deviceInfo: text('device_info'),
    id: uuid('id').primaryKey().defaultRandom(),
    token: text('token').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [uniqueIndex('fcm_token_user_id_token_unique').on(t.userId, t.token)]
);

export const notificationsSchema = { fcmToken, notification, userPreferences };
