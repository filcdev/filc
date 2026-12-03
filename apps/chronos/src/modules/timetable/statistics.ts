import { permissions } from '@filcdev/api/permissions';
import type { Placement, TimetableModel } from '@filcdev/timetable';
import { buildModel, evaluate } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';

import { requireAuthorization } from '@/middleware/auth';
import { loadEditorPayload } from '@/modules/timetable/editor-payload';
import { base } from '@/orpc';

const logger = getLogger(['chronos', 'timetable', 'statistics']);

type Payload = Awaited<ReturnType<typeof loadEditorPayload>>;

type SlotMetrics = {
  cards: number;
  days: number;
  firstPeriod: number | null;
  gaps: number;
  lastPeriod: number | null;
  longestRun: number;
  maxGapsPerDay: number;
  periods: number;
};

const metricsFor = (
  placements: readonly Placement[],
  periodNumber: Map<string, number>
): SlotMetrics => {
  const slots = new Set<string>();
  const byDay = new Map<string, Set<number>>();

  for (const placement of placements) {
    const period = periodNumber.get(placement.periodId);
    if (period === undefined) {
      continue;
    }
    slots.add(`${placement.dayDefinitionId}|${placement.periodId}`);
    const day = byDay.get(placement.dayDefinitionId);
    if (day) {
      day.add(period);
    } else {
      byDay.set(placement.dayDefinitionId, new Set([period]));
    }
  }

  let firstPeriod: number | null = null;
  let lastPeriod: number | null = null;
  let gaps = 0;
  let maxGapsPerDay = 0;
  let longestRun = 0;

  for (const periods of byDay.values()) {
    const ordered = [...periods].sort((a, b) => a - b);
    const min = ordered[0] ?? 0;
    const max = ordered.at(-1) ?? 0;
    const dayGaps = max - min + 1 - ordered.length;
    gaps += dayGaps;
    maxGapsPerDay = Math.max(maxGapsPerDay, dayGaps);
    firstPeriod = firstPeriod === null ? min : Math.min(firstPeriod, min);
    lastPeriod = lastPeriod === null ? max : Math.max(lastPeriod, max);

    let run = 1;
    let best = 1;
    for (let index = 1; index < ordered.length; index += 1) {
      run = ordered[index] === ordered[index - 1] + 1 ? run + 1 : 1;
      best = Math.max(best, run);
    }
    longestRun = Math.max(longestRun, best);
  }

  return {
    cards: placements.length,
    days: byDay.size,
    firstPeriod,
    gaps,
    lastPeriod,
    longestRun: byDay.size > 0 ? longestRun : 0,
    maxGapsPerDay,
    periods: slots.size,
  };
};

const cohortIdsOf = (model: TimetableModel, placement: Placement) => {
  const ids = new Set(placement.cohortIds);
  for (const groupId of placement.groupIds) {
    const cohortId = model.groups.get(groupId)?.cohortId;
    if (cohortId) {
      ids.add(cohortId);
    }
  }
  if (ids.size === 0 && placement.requirementId) {
    for (const cohortId of model.requirements.get(placement.requirementId)
      ?.cohortIds ?? []) {
      ids.add(cohortId);
    }
  }
  return ids;
};

const teacherIdsOf = (model: TimetableModel, placement: Placement) => {
  if (placement.teacherIds.length > 0) {
    return placement.teacherIds;
  }
  const requirement = placement.requirementId
    ? model.requirements.get(placement.requirementId)
    : undefined;
  return requirement?.teacherIds ?? [];
};

const subjectIdOf = (model: TimetableModel, placement: Placement) =>
  placement.subjectId ??
  (placement.requirementId
    ? (model.requirements.get(placement.requirementId)?.subjectId ?? null)
    : null);

const buildingCount = (
  model: TimetableModel,
  placements: readonly Placement[]
) => {
  const buildings = new Set<string>();
  for (const placement of placements) {
    for (const classroomId of placement.classroomIds) {
      const buildingId = model.classrooms.get(classroomId)?.building_id;
      if (buildingId) {
        buildings.add(buildingId);
      }
    }
  }
  return buildings.size;
};

/** The statistics payload (`editor.md` §6) from the same model the editor builds. */
export function computeStatistics(payload: Payload) {
  const model = buildModel(payload);
  const periodNumber = new Map(
    model.periods.map((period) => [period.id, period.period])
  );

  const teacherPlacements = new Map<string, Placement[]>();
  const classPlacements = new Map<string, Placement[]>();
  const roomPlacements = new Map<string, Placement[]>();
  const subjectPlacements = new Map<string, Placement[]>();

  const push = (
    map: Map<string, Placement[]>,
    id: string,
    placement: Placement
  ) => {
    const list = map.get(id);
    if (list) {
      list.push(placement);
    } else {
      map.set(id, [placement]);
    }
  };

  for (const placement of model.placements) {
    for (const teacherId of new Set(teacherIdsOf(model, placement))) {
      push(teacherPlacements, teacherId, placement);
    }
    for (const cohortId of cohortIdsOf(model, placement)) {
      push(classPlacements, cohortId, placement);
    }
    for (const roomId of new Set(placement.classroomIds)) {
      push(roomPlacements, roomId, placement);
    }
    const subjectId = subjectIdOf(model, placement);
    if (subjectId) {
      push(subjectPlacements, subjectId, placement);
    }
  }

  // A timetable class with no card still deserves a zero row.
  for (const cohort of model.cohorts.values()) {
    if (!classPlacements.has(cohort.id)) {
      classPlacements.set(cohort.id, []);
    }
  }

  const teachers = [...teacherPlacements.entries()]
    .map(([id, placements]) => {
      const teacher = model.teachers.get(id);
      return {
        ...metricsFor(placements, periodNumber),
        buildings: buildingCount(model, placements),
        cards: placements.length,
        id,
        name: teacher ? `${teacher.firstName} ${teacher.lastName}`.trim() : id,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const classes = [...classPlacements.entries()]
    .map(([id, placements]) => {
      const cohort = model.cohorts.get(id);
      return {
        ...metricsFor(placements, periodNumber),
        buildings: buildingCount(model, placements),
        cards: placements.length,
        cohortId: id,
        id,
        name: cohort?.name ?? id,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const rooms = [...roomPlacements.entries()]
    .map(([id, placements]) => {
      const room = model.classrooms.get(id);
      const metrics = metricsFor(placements, periodNumber);
      const range = metrics.periods + metrics.gaps;
      return {
        cards: placements.length,
        freePeriods: metrics.gaps,
        id,
        name: room?.name ?? id,
        usedPeriods: metrics.periods,
        utilisation:
          range === 0 ? 0 : Math.round((metrics.periods / range) * 1000) / 10,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const subjects = [...subjectPlacements.entries()]
    .map(([id, placements]) => {
      const subject = model.subjects.get(id);
      const cohortIds = new Set<string>();
      const teacherIds = new Set<string>();
      const periodsByClass = new Map<string, number>();

      for (const placement of placements) {
        const cohorts = cohortIdsOf(model, placement);
        for (const cohortId of cohorts) {
          cohortIds.add(cohortId);
          periodsByClass.set(cohortId, (periodsByClass.get(cohortId) ?? 0) + 1);
        }
        for (const teacherId of teacherIdsOf(model, placement)) {
          teacherIds.add(teacherId);
        }
      }

      return {
        classes: cohortIds.size,
        id,
        name: subject?.name ?? id,
        perClass: [...periodsByClass.entries()]
          .map(([cohortId, periods]) => ({ cohortId, periods }))
          .sort((a, b) => a.cohortId.localeCompare(b.cohortId)),
        periods: placements.length,
        teachers: teacherIds.size,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const violations = evaluate(model);
  const placedByRequirement = new Map<string, number>();
  for (const placement of model.placements) {
    if (placement.requirementId) {
      placedByRequirement.set(
        placement.requirementId,
        (placedByRequirement.get(placement.requirementId) ?? 0) + 1
      );
    }
  }
  let unplaced = 0;
  for (const requirement of model.requirements.values()) {
    const required = requirement.blockLengths.reduce(
      (sum, length) => sum + length,
      0
    );
    unplaced += Math.max(
      0,
      required - (placedByRequirement.get(requirement.id) ?? 0)
    );
  }

  const totals = {
    cards: model.placements.length,
    periods: new Set(
      model.placements.map(
        (placement) => `${placement.dayDefinitionId}|${placement.periodId}`
      )
    ).size,
    unplaced,
    violationsHard: violations.filter(
      (violation) => violation.severity === 'hard'
    ).length,
    violationsSoft: violations.filter(
      (violation) => violation.severity === 'soft'
    ).length,
  };

  logger.debug('statistics computed', {
    cards: totals.cards,
    classes: classes.length,
    rooms: rooms.length,
    subjects: subjects.length,
    teachers: teachers.length,
    unplaced,
  });

  return { classes, rooms, subjects, teachers, totals };
}

export const statistics = base.timetable.timetables.statistics
  .use(requireAuthorization(permissions.timetableEdit))
  .handler(async ({ context, input }) => {
    const payload = await loadEditorPayload(input.id);
    logger.debug('statistics requested', {
      requestId: context.requestId,
      timetableId: input.id,
    });
    return computeStatistics(payload);
  });
