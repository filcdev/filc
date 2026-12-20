/** The fields a Postgres driver error carries, and where its wrappers keep the
 * original. Drizzle rethrows the generated error with the driver error on
 * `cause`. */
type PostgresErrorNode = {
  cause?: unknown;
  constraint?: unknown;
  errno?: unknown;
};

/** Whether any node in an error's cause chain satisfies `match`. */
const someErrorCause = (
  error: unknown,
  match: (node: PostgresErrorNode) => boolean
): boolean => {
  let current: unknown = error;

  while (current !== null && typeof current === 'object') {
    if (match(current)) {
      return true;
    }
    current = (current as PostgresErrorNode).cause;
  }

  return false;
};

/**
 * Whether Postgres refused a delete because another row still references it:
 * SQLSTATE 23001 for a RESTRICT violation, 23503 for a foreign-key check on
 * the other side.
 */
export const isReferencedRowError = (error: unknown): boolean =>
  someErrorCause(
    error,
    (node) => node.errno === '23001' || node.errno === '23503'
  );

/**
 * Whether the error (or any wrapped cause) is a Postgres integrity-constraint
 * violation: SQLSTATE class 23 (unique, foreign-key, not-null, check, ...).
 */
export const isIntegrityViolation = (error: unknown): boolean =>
  someErrorCause(
    error,
    (node) => typeof node.errno === 'string' && node.errno.startsWith('23')
  );
