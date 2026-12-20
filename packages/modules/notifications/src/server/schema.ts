import { user } from '@filcdev/kernel/database/schema/authentication';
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

export const notificationsSchema = { fcmToken, notification };
