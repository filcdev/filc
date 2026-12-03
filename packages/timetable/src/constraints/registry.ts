import type { ConstraintKind } from '../types';

/**
 * Per-kind parameter validation. W1.1 replaces the stub with the exact rules
 * from `constraints.md`; the contract calls it from `constraintWriteSchema`'s
 * `superRefine`, so it returns the first problem or `null`.
 */
export function validateParamsByKind(
  _kind: ConstraintKind,
  _params: Readonly<Record<string, unknown>>
): string | null {
  throw new Error('not implemented');
}
