import {
  type AuditEvent,
  recordActivity,
  registerAuditSink,
} from '@filcdev/kernel/audit';
import type { db as Db } from '@filcdev/kernel/db';
import { db } from '@filcdev/kernel/db';

import { activityLog } from './server/schema';

type TxOrDb =
  typeof db | Parameters<Parameters<(typeof Db)['transaction']>[0]>[0];

const persistAuditEvent = async (
  event: AuditEvent,
  tx?: unknown
): Promise<void> => {
  await ((tx ?? db) as TxOrDb).insert(activityLog).values({
    action: event.action,
    actorId: event.actorId,
    actorType: event.actorType,
    entityId: event.entityId,
    entityType: event.entityType,
    ipAddress: event.ipAddress,
    metadata: event.metadata ?? null,
    outcome: event.outcome,
    requestId: event.requestId,
    source: event.source,
    userAgent: event.userAgent,
  });
};

registerAuditSink(persistAuditEvent);

export { recordActivity };
