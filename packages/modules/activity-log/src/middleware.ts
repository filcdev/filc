import { createAuditMiddleware } from './middleware-core';
import { recordActivity } from './record';

/**
 * Global mutation audit: every non-GET procedure is logged through the
 * activity-log module unless the handler records its own richer entry.
 */
export const auditLog = createAuditMiddleware(recordActivity);
