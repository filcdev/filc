import { appContract } from '@filcdev/api/contract';
import type { ChronosContext } from '@filcdev/kernel/context';
import { auditLog as activityLogAuditMiddleware } from '@filcdev/module-activity-log/public';
import { implement } from '@orpc/server';

/**
 * The implementer every Chronos procedure is built from. Because it is bound
 * to the contract, `.handler()`'s input and output types come from
 * `@filcdev/api/contract` and `base.router({...})` fails to compile when a
 * procedure is missing, extra, or mistyped.
 */
export const base = implement(appContract).$context<ChronosContext>();

/** The activity-log module's global mutation audit middleware. */
export const auditLog = activityLogAuditMiddleware;
