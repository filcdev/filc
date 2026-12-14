import type { editorPayloadSchema } from '@filcdev/api/domains/timetable/placement';
import { getLogger } from '@logtape/logtape';
import { asc, eq, inArray, or } from 'drizzle-orm';
import type { z } from 'zod';

import type { db as Db } from '@/database';
import { db } from '@/database';
import {
  classroom,
  classroomType,
  cohort,
  cohortGroup,
  cohortTimetableMtm,
  dayDefinition,
  division,
  lesson,
  lessonCohortMTM,
  lessonRequirement,
  period,
  subject,
  teacher,
  timeOff,
  timetable,
  timetableConstraint,
  timetableSetting,
  weekDefinition,
} from '@/modules/timetable/schema';
import { notFound } from '@/utils/http';

const logger = getLogger(['chronos', 'timetable', 'editor-payload']);

type EditorPayload = z.infer<typeof editorPayloadSchema>;
type TxOrDb =
  typeof db | Parameters<Parameters<(typeof Db)['transaction']>[0]>[0];

/** The same canonical mapping the bootstrap writes. */
function weekMask(weeks: readonly string[] | null): '01' | '10' | '11' {
  const tokens = (weeks ?? []).map((week) => week.trim().toUpperCase());
  const hasA = tokens.includes('A') || tokens.includes('1');
  const hasB = tokens.includes('B') || tokens.includes('2');
  if (hasA && !hasB) {
    return '10';
  }
  if (hasB && !hasA) {
    return '01';
  }
  return '11';
}

const DEFAULT_SETTINGS = {
  defaultTeacherMaxPerDay: null,
  defaultTeacherMaxPerWeek: null,
  latePeriodThreshold: 8,
  longBreakMinutes: 15,
};

/**
 * Everything the editor and the core model read, in one load. The caller owns
 * the timetable existence check's error shape; `executor` lets a save read the
 * payload inside its own transaction.
 */
export async function loadEditorPayload(
  timetableId: string,
  executor: TxOrDb = db
): Promise<EditorPayload> {
  const [timetableRow] = await executor
    .select()
    .from(timetable)
    .where(eq(timetable.id, timetableId))
    .limit(1);

  if (!timetableRow) {
    throw notFound('Timetable not found');
  }

  const cohortRows = await executor
    .select({ cohort })
    .from(cohort)
    .innerJoin(cohortTimetableMtm, eq(cohort.id, cohortTimetableMtm.cohortId))
    .where(eq(cohortTimetableMtm.timetableId, timetableId))
    .orderBy(asc(cohort.name));

  const cohorts = cohortRows.map((row) => row.cohort);
  const timetableCohortIds = cohorts.map((row) => row.id);
  const schoolYears = [...new Set(cohorts.map((row) => row.schoolYear))];

  const lessons = await executor
    .select()
    .from(lesson)
    .where(eq(lesson.timetableId, timetableId));
  const lessonIds = lessons.map((row) => row.id);
  const lessonCohortRows = lessonIds.length
    ? await executor
        .select()
        .from(lessonCohortMTM)
        .where(inArray(lessonCohortMTM.lessonId, lessonIds))
    : [];

  const cohortsByLesson = new Map<string, string[]>();
  for (const row of lessonCohortRows) {
    const list = cohortsByLesson.get(row.lessonId);
    if (list) {
      list.push(row.cohortId);
    } else {
      cohortsByLesson.set(row.lessonId, [row.cohortId]);
    }
  }

  const requirementIds = [
    ...new Set(
      lessons
        .map((row) => row.requirementId)
        .filter((id): id is string => id !== null)
    ),
  ];
  const requirementConditions = [];
  if (schoolYears.length) {
    requirementConditions.push(
      inArray(lessonRequirement.schoolYear, schoolYears)
    );
  }
  if (requirementIds.length) {
    requirementConditions.push(inArray(lessonRequirement.id, requirementIds));
  }

  const [
    divisions,
    groups,
    teachers,
    subjects,
    classrooms,
    classroomTypes,
    days,
    periods,
    weeks,
    requirements,
    timeOffRows,
    constraintRows,
    settingRows,
  ] = await Promise.all([
    timetableCohortIds.length
      ? executor
          .select()
          .from(division)
          .where(inArray(division.cohortId, timetableCohortIds))
          .orderBy(asc(division.order), asc(division.name))
      : Promise.resolve([] as (typeof division.$inferSelect)[]),
    timetableCohortIds.length
      ? executor
          .select()
          .from(cohortGroup)
          .where(inArray(cohortGroup.cohortId, timetableCohortIds))
          .orderBy(asc(cohortGroup.order), asc(cohortGroup.name))
      : Promise.resolve([] as (typeof cohortGroup.$inferSelect)[]),
    executor.select().from(teacher),
    executor.select().from(subject),
    executor.select().from(classroom),
    executor.select().from(classroomType),
    executor.select().from(dayDefinition),
    executor.select().from(period).orderBy(asc(period.period)),
    executor.select().from(weekDefinition),
    requirementConditions.length
      ? executor
          .select()
          .from(lessonRequirement)
          .where(
            requirementConditions.length === 1
              ? requirementConditions[0]
              : or(...requirementConditions)
          )
      : Promise.resolve([] as (typeof lessonRequirement.$inferSelect)[]),
    executor.select().from(timeOff),
    executor.select().from(timetableConstraint),
    executor.select().from(timetableSetting).limit(1),
  ]);

  const settings = settingRows[0] ?? DEFAULT_SETTINGS;

  const payload: EditorPayload = {
    classroomTypes: classroomTypes.map((row) => ({
      colorhex: row.colorhex,
      id: row.id,
      name: row.name,
    })),
    classrooms: classrooms.map((row) => ({
      building_id: row.building_id,
      capacity: row.capacity,
      id: row.id,
      name: row.name,
      short: row.short,
      type_id: row.type_id,
    })),
    cohorts: cohorts.map((row) => ({
      classroomIds: row.classroomIds ?? [],
      id: row.id,
      name: row.name,
      schoolYear: row.schoolYear,
      short: row.short,
    })),
    constraints: constraintRows.map((row) => ({
      createdAt: row.createdAt,
      enabled: row.enabled,
      id: row.id,
      kind: row.kind as EditorPayload['constraints'][number]['kind'],
      note: row.note,
      params: row.params,
      scopeIds: row.scopeIds,
      scopeType: row.scopeType,
      strict: row.strict,
      updatedAt: row.updatedAt,
      weekDefinitionId: row.weekDefinitionId,
    })),
    days: [...days]
      .sort(
        (a, b) =>
          Number(a.days?.[0] ?? Number.MAX_SAFE_INTEGER) -
          Number(b.days?.[0] ?? Number.MAX_SAFE_INTEGER)
      )
      .map((row, index) => ({
        id: row.id,
        index,
        name: row.name,
        short: row.short,
      })),
    divisions: divisions.map((row) => ({
      cohortId: row.cohortId,
      id: row.id,
      name: row.name,
      order: row.order,
    })),
    groups: groups.map((row) => ({
      cohortId: row.cohortId ?? '',
      divisionId: row.divisionId,
      entireClass: row.entireClass,
      id: row.id,
      name: row.name,
      order: row.order,
      studentCount: row.studentCount,
    })),
    periods: periods.map((row) => ({
      endTime: String(row.endTime),
      id: row.id,
      period: row.period,
      startTime: String(row.startTime),
    })),
    placements: lessons.map((row) => ({
      classroomIds: row.classroomIds ?? [],
      cohortIds: cohortsByLesson.get(row.id) ?? [],
      dayDefinitionId: row.dayDefinitionId,
      groupIds: row.groupsIds ?? [],
      id: row.id,
      locked: row.locked,
      periodId: row.periodId,
      requirementId: row.requirementId,
      subjectId: row.subjectId,
      teacherIds: row.teacherIds ?? [],
      weekDefinitionId: row.weeksDefinitionId,
    })),
    requirements: requirements.map((row) => ({
      allowedClassroomIds: row.allowedClassroomIds,
      blockLengths: row.blockLengths,
      cohortIds: row.cohortIds,
      createdAt: row.createdAt,
      groupIds: row.groupIds,
      id: row.id,
      minCapacity: row.minCapacity,
      notes: row.notes,
      pinnedDayId: row.pinnedDayId,
      pinnedPeriodId: row.pinnedPeriodId,
      priority: row.priority,
      requiredRoomTypeId: row.requiredRoomTypeId,
      schoolYear: row.schoolYear,
      subjectId: row.subjectId,
      teacherIds: row.teacherIds,
      updatedAt: row.updatedAt,
      weekDefinitionId: row.weeksDefinitionId,
    })),
    settings: {
      defaultTeacherMaxPerDay: settings.defaultTeacherMaxPerDay,
      defaultTeacherMaxPerWeek: settings.defaultTeacherMaxPerWeek,
      latePeriodThreshold: settings.latePeriodThreshold,
      longBreakMinutes: settings.longBreakMinutes,
    },
    subjects: subjects.map((row) => ({
      id: row.id,
      name: row.name,
      short: row.short,
    })),
    teachers: teachers.map((row) => ({
      color: row.color,
      email: row.email,
      firstName: row.firstName,
      id: row.id,
      lastName: row.lastName,
      short: row.short,
    })),
    timeOff: timeOffRows.map((row) => ({
      dayDefinitionId: row.dayDefinitionId,
      periodId: row.periodId,
      scope: row.scope,
      scopeId: row.scopeId,
      state: row.state,
      weekDefinitionId: row.weekDefinitionId,
    })),
    timetable: timetableRow,
    version: timetableRow.version,
    weeks: weeks.map((row) => ({
      id: row.id,
      mask: weekMask(row.weeks),
      name: row.name,
      short: row.short,
    })),
  };

  logger.debug('editor payload loaded', {
    cohorts: payload.cohorts.length,
    placements: payload.placements.length,
    requirements: payload.requirements.length,
    timetableId,
  });

  return payload;
}
