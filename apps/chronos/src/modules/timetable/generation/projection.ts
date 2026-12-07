import type { PlannedPlacement } from '@filcdev/timetable';

import type { generationRun } from '@/modules/timetable/schema';

type RunRow = typeof generationRun.$inferSelect;

const toWirePlacement = (placement: PlannedPlacement) => ({
  classroomIds: [...placement.classroomIds],
  cohortIds: [...placement.cohortIds],
  dayDefinitionId: placement.dayDefinitionId,
  groupIds: [...placement.groupIds],
  id: placement.key,
  locked: placement.locked,
  periodId: placement.periodId,
  requirementId: placement.requirementId,
  subjectId: placement.subjectId,
  teacherIds: [...placement.teacherIds],
  weekDefinitionId: placement.weekDefinitionId,
});

/**
 * The placements of a finished run, for the editor's preview. A run that was
 * cancelled or failed has no usable result, so it previews as empty.
 */
export function toWireResult(row: RunRow) {
  return {
    placements:
      row.status === 'done' ? (row.result ?? []).map(toWirePlacement) : [],
  };
}

/** Project a stored run onto the polling payload; internals stay server-side. */
export function toWireRun(row: RunRow) {
  return {
    bestFitness: row.bestFitness,
    complexity: row.complexity,
    error: row.error,
    finishedAt: row.finishedAt,
    hardViolations: row.hardViolations,
    id: row.id,
    mode: row.mode,
    placed: row.placed,
    progress: row.progress,
    relaxedConstraintIds: row.relaxedConstraintIds ?? [],
    seed: row.seed,
    startedAt: row.startedAt,
    status: row.status,
    timetableId: row.timetableId,
    total: row.total,
    trace: row.trace ?? [],
    unplacedReasons: (row.unplacedReasons ?? []).map((reason) => ({
      ...reason,
    })),
    violations: (row.violations ?? []).map((violation) => ({
      ...violation,
      params: { ...violation.params },
      placementIds: [...violation.placementIds],
    })),
  };
}
