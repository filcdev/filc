import {
  auditContextFromRequest,
  recordActivity,
  wasAuditRecorded,
  withAuditContext,
} from '@filcdev/kernel/audit';
import type { ChronosContext } from '@filcdev/kernel/context';
import type { apiErrors } from '@filcdev/kernel/contracts/errors';
import type {
  MiddlewareOptions,
  MiddlewareResult,
  ORPCErrorConstructorMap,
} from '@orpc/server';

import {
  deriveAuditAction,
  deriveAuditEntityType,
  deriveAuditOutcome,
  deriveAuditSource,
  extractAuditError,
  extractEntityId,
  isMutationMethod,
} from './audit';

type AuditMiddleware = <TOutput>(
  options: MiddlewareOptions<
    ChronosContext,
    TOutput,
    ORPCErrorConstructorMap<typeof apiErrors>,
    Record<never, never>
  >,
  input: unknown
) =>
  | MiddlewareResult<Record<never, never>, TOutput>
  | Promise<MiddlewareResult<Record<never, never>, TOutput>>;

type AuditRecorder = typeof recordActivity;

/**
 * Global mutation audit. Every non-GET procedure gets an audit row: success
 * with the derived action/entity, or failure/denied when the handler, guard,
 * validation or rate limiter throws. If the handler called `recordActivity`
 * itself, that richer row is used instead and this adds no generic duplicate.
 */
export const createAuditMiddleware =
  (record: AuditRecorder = recordActivity): AuditMiddleware =>
  (options, input) => {
    const route = options.procedure['~orpc'].route;
    const method = route.method ?? 'GET';
    if (!isMutationMethod(method)) {
      return Promise.resolve(options.next());
    }

    const path = options.path;
    const source = deriveAuditSource(path);
    const auditContext = auditContextFromRequest(options.context, { source });
    const baseMetadata = {
      automatic: true,
      method,
      operationId: route.operationId,
      path: path.join('.'),
      route: route.path,
    };

    return withAuditContext(auditContext, async () => {
      try {
        const result = await options.next();

        if (!wasAuditRecorded()) {
          await record(options.context, {
            action: deriveAuditAction(method),
            entityId: extractEntityId(input, result.output),
            entityType: deriveAuditEntityType(path),
            outcome: 'success',
            metadata: baseMetadata,
            source,
          });
        }

        return result;
      } catch (error) {
        if (!wasAuditRecorded()) {
          await record(options.context, {
            action: deriveAuditAction(method),
            entityId: extractEntityId(input, null),
            entityType: deriveAuditEntityType(path),
            metadata: {
              ...baseMetadata,
              error: extractAuditError(error),
            },
            outcome: deriveAuditOutcome(error),
            source,
          });
        }
        throw error;
      }
    });
  };
