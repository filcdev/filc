import type { AuditOutcome } from '@filcdev/kernel/audit';

const MUTATION_METHODS = new Set(['DELETE', 'PATCH', 'POST', 'PUT']);

export const isMutationMethod = (method: string): boolean =>
  MUTATION_METHODS.has(method.toUpperCase());

export const deriveAuditAction = (method: string): string => {
  switch (method.toUpperCase()) {
    case 'DELETE':
      return 'delete';
    case 'PATCH':
    case 'PUT':
      return 'update';
    default:
      return 'create';
  }
};

export const deriveAuditEntityType = (path: readonly string[]): string =>
  path[0] ?? 'unknown';

export const deriveAuditSource = (path: readonly string[]): string =>
  path[0] ?? 'unknown';

/** Authorization failures are denied; every other thrown mutation failed. */
export const deriveAuditOutcome = (error: unknown): AuditOutcome => {
  if (!error || typeof error !== 'object') {
    return 'failure';
  }
  const candidate = error as { code?: unknown; status?: unknown };
  if (
    candidate.status === 401 ||
    candidate.status === 403 ||
    candidate.code === 'UNAUTHORIZED' ||
    candidate.code === 'FORBIDDEN'
  ) {
    return 'denied';
  }
  return 'failure';
};

/** Safe error summary for failed/denied automatic audit rows (no raw message). */
export const extractAuditError = (
  error: unknown
): { code?: string; name: string; status?: number } => {
  if (error instanceof Error) {
    const candidate = error as Error & { code?: unknown; status?: unknown };
    return {
      ...(typeof candidate.code === 'string' ? { code: candidate.code } : {}),
      name: error.name,
      ...(typeof candidate.status === 'number'
        ? { status: candidate.status }
        : {}),
    };
  }
  if (error && typeof error === 'object') {
    const candidate = error as { code?: unknown; status?: unknown };
    return {
      ...(typeof candidate.code === 'string' ? { code: candidate.code } : {}),
      name: 'UnknownError',
      ...(typeof candidate.status === 'number'
        ? { status: candidate.status }
        : {}),
    };
  }
  return { name: 'UnknownError' };
};

const idOf = (value: unknown): string | null => {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = record.id ?? record.key ?? record.name;
  if (typeof id === 'string' || typeof id === 'number') {
    return String(id);
  }
  return null;
};

/**
 * Best-effort entity id for an automatic audit row: the response's id wins
 * (e.g. a freshly created row), then the input's id/name for updates/deletes.
 */
export const extractEntityId = (
  input: unknown,
  output: unknown
): string | null => idOf(output) ?? idOf(input);
