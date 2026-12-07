import type { FitnessSummary, Violation, WeightTable } from '../evaluate';
import type { Placement, PlannedPlacement } from '../types';

export type GenerationMode = 'normal' | 'draft' | 'test';

export type GenerationSubset = {
  cohortIds?: readonly string[];
  teacherIds?: readonly string[];
  classroomIds?: readonly string[];
  subjectIds?: readonly string[];
};

export type GenerationProgress = {
  generation: number;
  bestFitness: number;
  progressPercent: number;
};

export type GeneratorOptions = {
  mode: GenerationMode;
  subset: GenerationSubset;
  seed: number;
  /** Hard cap; the run may finish earlier by generations. */
  timeLimitMs: number;
  maxGenerations: number;
  populationSize?: number;
  eliteCount?: number;
  mutationRate?: number;
  weights?: WeightTable;
  fixedPlacements?: readonly Placement[];
  now?: () => number;
  signal?: AbortSignal;
  /** Cheap, throttled progress hook; never called more than every 10 generations. */
  onProgress?: (progress: GenerationProgress) => void;
};

export type UnplacedReason = {
  requirementId: string;
  missing: number;
  reason:
    'no-slot' | 'teacher-busy' | 'class-busy' | 'room' | 'time-off' | 'block';
};

export type GenerationResult = {
  placements: PlannedPlacement[];
  violations: Violation[];
  fitness: FitnessSummary;
  placed: number;
  total: number;
  relaxedConstraintIds: string[];
  unplacedReasons: UnplacedReason[];
  trace: { generation: number; fitness: number }[];
  generations: number;
  elapsedMs: number;
  stoppedBy: 'generations' | 'time' | 'cancel';
  seed: number;
};
