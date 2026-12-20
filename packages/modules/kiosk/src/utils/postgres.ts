/**
 * The fields a Postgres driver error carries, and where its wrappers keep the
 * original. Bun's `SQL.PostgresError` is the source; Drizzle rethrows its own
 * error with the driver error on `cause`.
 */
export type PostgresErrorNode = {
  cause?: unknown;
  constraint?: unknown;
  errno?: unknown;
};

/** SQLSTATE for a unique-constraint violation. */
export const UNIQUE_VIOLATION = '23505';

/** Whether any node in an error's cause chain satisfies `match`. */
export const someErrorCause = (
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
