import type { TimetableModel } from './model';
import type { Id } from './types';

export type Violation = {
  /** `clash.teacher`, `unplaced`, or a constraint kind such as `subject.maxPerDay`. */
  code: string;
  severity: 'hard' | 'soft' | 'info';
  weight: number;
  params: Record<string, string | number>;
  placementIds: readonly Id[];
  requirementId: Id | null;
  /** Set when the violation comes from a configured constraint. */
  constraintId: Id | null;
};

/** Per-code weight overrides; the defaults are in `README.md` and `constraints.md`. */
export type WeightTable = Readonly<Record<string, number>>;

export type FitnessSummary = {
  hardPenalty: number;
  softScore: number;
  /** `hardPenalty * 1_000 + softScore`. */
  fitness: number;
};

export function evaluate(
  _model: TimetableModel,
  _weights?: WeightTable
): Violation[] {
  throw new Error('not implemented');
}

export function diagnose(_model: TimetableModel): Violation[] {
  throw new Error('not implemented');
}

export function score(_violations: readonly Violation[]): FitnessSummary {
  throw new Error('not implemented');
}
