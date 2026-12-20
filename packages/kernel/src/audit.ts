import { AsyncLocalStorage } from 'node:async_hooks';

import { getLogger } from '@logtape/logtape';

import type { ChronosContext } from './context';

export const AUDIT_OUTCOMES = ['success', 'failure', 'denied'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export const AUDIT_ACTOR_TYPES = [
  'user',
  'system',
  'device',
  'service',
] as const;
export type AuditActorType = (typeof AUDIT_ACTOR_TYPES)[number];

/**
 * A durable audit record, independent of persistence. Modules emit events
 * through this kernel port; the activity-log module registers the database
 * sink, so modules never import the activity-log package themselves.
 */
export type AuditEvent = {
  action: string;
  actorId: string | null;
  actorType: AuditActorType;
  entityId: string | null;
  entityType: string;
  ipAddress: string | null;
  metadata: unknown;
  outcome: AuditOutcome;
  requestId: string | null;
  source: string;
  userAgent: string | null;
};

export type AuditEventInput = {
  action: string;
  actorId?: string | null;
  actorType?: AuditActorType;
  entityId?: string | null;
  entityType: string;
  ipAddress?: string | null;
  metadata?: unknown;
  outcome?: AuditOutcome;
  requestId?: string | null;
  source?: string | null;
  userAgent?: string | null;
};

export type AuditSink = (event: AuditEvent, tx?: unknown) => Promise<void>;

export type AuditContext = {
  actorId: string | null;
  actorType: AuditActorType;
  ipAddress: string | null;
  requestId: string | null;
  source: string | null;
  userAgent: string | null;
};

type AuditRequestState = {
  commitDepth: number;
  context: AuditContext | null;
  pendingRecorded: number;
  recorded: boolean;
};

const auditRequestContext = new AsyncLocalStorage<AuditRequestState>();

let auditSink: AuditSink | null = null;
const logger = getLogger(['chronos', 'audit']);

/**
 * Install the active audit sink. Returns an unregister function that restores
 * the previous sink, which keeps tests isolated.
 */
export const registerAuditSink = (sink: AuditSink): (() => void) => {
  const previous = auditSink;
  auditSink = sink;
  return () => {
    if (auditSink === sink) {
      auditSink = previous;
    }
  };
};

export const withAuditContext = <T>(
  context: AuditContext,
  fn: () => Promise<T> | T
): Promise<T> =>
  auditRequestContext.run(
    { commitDepth: 0, context, pendingRecorded: 0, recorded: false },
    async () => fn()
  );

export const getAuditContext = (): AuditContext | null =>
  auditRequestContext.getStore()?.context ?? null;

export const markAuditRecorded = (): void => {
  const state = auditRequestContext.getStore();
  if (state) {
    state.recorded = true;
  }
};

const markAuditRecordedAfterTx = (tx: unknown): void => {
  const state = auditRequestContext.getStore();
  if (!state) {
    return;
  }
  if (tx === undefined) {
    state.recorded = true;
  } else {
    // The row was written through the caller's transaction; only treat the
    // request as recorded once `withAuditCommit` sees that transaction commit.
    state.pendingRecorded += 1;
  }
};

/**
 * Wrap a transaction promise whose body called `recordActivity(..., tx)`.
 * Explicit rows written inside the transaction mark the request recorded only
 * when the transaction commits; a rollback discards the pending marker so the
 * middleware still records the failure/outcome row.
 */
export const withAuditCommit = async <T>(run: () => Promise<T>): Promise<T> => {
  const state = auditRequestContext.getStore();
  if (!state) {
    return run();
  }
  const pendingBefore = state.pendingRecorded;
  state.commitDepth += 1;
  try {
    const result = await run();
    state.commitDepth -= 1;
    if (state.commitDepth === 0) {
      if (state.pendingRecorded > pendingBefore) {
        state.recorded = true;
      }
      state.pendingRecorded = pendingBefore;
    }
    return result;
  } catch (error) {
    state.commitDepth -= 1;
    state.pendingRecorded = pendingBefore;
    throw error;
  }
};

export const wasAuditRecorded = (): boolean =>
  auditRequestContext.getStore()?.recorded ?? false;

export const auditContextFromRequest = (
  context: Pick<
    ChronosContext,
    'clientIp' | 'reqHeaders' | 'requestId' | 'user'
  >,
  overrides: Partial<AuditContext> = {}
): AuditContext => ({
  actorId:
    overrides.actorId !== undefined
      ? overrides.actorId
      : (context.user?.id ?? null),
  actorType: overrides.actorType ?? (context.user?.id ? 'user' : 'service'),
  ipAddress:
    overrides.ipAddress !== undefined
      ? overrides.ipAddress
      : (context.clientIp ?? null),
  requestId:
    overrides.requestId !== undefined
      ? overrides.requestId
      : (context.requestId ?? null),
  source: overrides.source ?? null,
  userAgent:
    overrides.userAgent !== undefined
      ? overrides.userAgent
      : (context.reqHeaders?.get('user-agent') ?? null),
});

const SENSITIVE_KEY =
  /(pass(word|phrase)?|secret|token|api[-_]?key|authorization|cookie|credential|private[-_]?key|session|card[-_]?data|card[-_]?uid|^uid$|^body$|^rawBody$|^file$|^files$|^buffer$)/i;

const MAX_DEPTH = 8;
const MAX_STRING_LENGTH = 4000;

const sanitizeValue = (
  value: unknown,
  depth: number,
  seen: WeakSet<object>
): unknown => {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}…`
      : value;
  }
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return typeof value === 'bigint' ? value.toString() : value;
  }
  if (typeof value !== 'object') {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value) ||
    (typeof Blob !== 'undefined' && value instanceof Blob)
  ) {
    return '[binary]';
  }
  if (depth >= MAX_DEPTH) {
    return '[truncated]';
  }
  if (seen.has(value)) {
    return '[circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1, seen));
  }

  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = SENSITIVE_KEY.test(key)
      ? '[redacted]'
      : sanitizeValue(item, depth + 1, seen);
  }
  return out;
};

/** Strip secrets, binary/file bodies and oversized values from audit metadata. */
export const sanitizeAuditMetadata = (metadata: unknown): unknown =>
  metadata === undefined ? null : sanitizeValue(metadata, 0, new WeakSet());

const buildAuditEvent = (
  input: AuditEventInput,
  defaults: AuditContext
): AuditEvent => ({
  action: input.action,
  actorId: input.actorId !== undefined ? input.actorId : defaults.actorId,
  actorType: input.actorType ?? defaults.actorType,
  entityId: input.entityId ?? null,
  entityType: input.entityType,
  ipAddress:
    input.ipAddress !== undefined ? input.ipAddress : defaults.ipAddress,
  metadata: sanitizeAuditMetadata(input.metadata),
  outcome: input.outcome ?? 'success',
  requestId:
    input.requestId !== undefined ? input.requestId : defaults.requestId,
  source: input.source ?? defaults.source ?? 'unknown',
  userAgent:
    input.userAgent !== undefined ? input.userAgent : defaults.userAgent,
});

/**
 * Send an already-normalized event to the registered sink. Best effort:
 * returns whether the event was actually persisted so callers only mark a
 * request as audited when a row really landed.
 */
export const emitAuditEvent = async (
  event: AuditEvent,
  tx?: unknown
): Promise<boolean> => {
  if (!auditSink) {
    logger.debug('No audit sink registered, dropping audit event', {
      action: event.action,
      entityType: event.entityType,
    });
    return false;
  }

  try {
    await auditSink(event, tx);
    return true;
  } catch (error) {
    logger.warn('Failed to persist audit event', {
      action: event.action,
      entityType: event.entityType,
      error,
    });
    return false;
  }
};

/**
 * Low-level audit emission for non-request paths (cron, devices, HTML forms)
 * and any caller that already knows the actor context. Missing fields are
 * filled from the active audit context when present.
 */
export const recordAuditEvent = async (
  input: AuditEventInput,
  tx?: unknown
): Promise<void> => {
  const current = getAuditContext();
  const defaults: AuditContext = current ?? {
    actorId: null,
    actorType: 'system',
    ipAddress: null,
    requestId: null,
    source: null,
    userAgent: null,
  };
  const event = buildAuditEvent(input, defaults);
  const persisted = await emitAuditEvent(event, tx);
  if (persisted && current) {
    markAuditRecordedAfterTx(tx);
  }
};

/**
 * Request-oriented audit helper kept compatible with the old `recordActivity`
 * shape. Derives actor, request id, IP and user agent from the oRPC context
 * (falling back to the active audit context), sanitizes metadata and marks the
 * request as explicitly recorded so the automatic mutation middleware does not
 * add a duplicate.
 */
export const recordActivity = async (
  context: Pick<
    ChronosContext,
    'clientIp' | 'reqHeaders' | 'requestId' | 'user'
  >,
  log: AuditEventInput,
  tx?: unknown
): Promise<void> => {
  const current = getAuditContext();
  const defaults: AuditContext = {
    actorId: context.user?.id ?? current?.actorId ?? null,
    actorType: context.user?.id ? 'user' : (current?.actorType ?? 'service'),
    ipAddress: context.clientIp ?? current?.ipAddress ?? null,
    requestId: context.requestId ?? current?.requestId ?? null,
    source: current?.source ?? null,
    userAgent:
      context.reqHeaders?.get('user-agent') ?? current?.userAgent ?? null,
  };
  const event = buildAuditEvent(log, defaults);
  const persisted = await emitAuditEvent(event, tx);
  if (persisted) {
    markAuditRecordedAfterTx(tx);
  }
};
