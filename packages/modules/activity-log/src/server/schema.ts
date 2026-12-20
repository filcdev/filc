import { timestamps } from '@filcdev/kernel/database/helpers';
import { user } from '@filcdev/kernel/database/schema/authentication';
import { index, jsonb, pgTable, serial, text, uuid } from 'drizzle-orm/pg-core';

/**
 * Durable audit trail for mutations and privileged actions by users, systems,
 * devices and services. Rows are best-effort: a failed insert logs a warning
 * and never fails the operation that produced the action.
 */
export const activityLog = pgTable(
  'activity_log',
  {
    action: text('action').notNull(),
    actorId: uuid('actor_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    actorType: text('actor_type').notNull().default('user'),
    createdAt: timestamps.createdAt,
    entityId: text('entity_id'),
    entityType: text('entity_type').notNull(),
    id: serial('id').primaryKey(),
    ipAddress: text('ip_address'),
    metadata: jsonb('metadata'),
    outcome: text('outcome').notNull().default('success'),
    requestId: text('request_id'),
    source: text('source').notNull().default('unknown'),
    userAgent: text('user_agent'),
  },
  (t) => [
    index('activity_log_actor_id_idx').on(t.actorId),
    index('activity_log_created_at_idx').on(t.createdAt),
    index('activity_log_entity_type_idx').on(t.entityType),
    index('activity_log_outcome_idx').on(t.outcome),
    index('activity_log_request_id_idx').on(t.requestId),
    index('activity_log_source_idx').on(t.source),
  ]
);

export const activityLogSchema = { activityLog };
