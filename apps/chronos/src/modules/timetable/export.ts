import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { DateRangeQueryInput } from '@filcdev/api/domains/timetable/export';
import type { editorPayloadSchema } from '@filcdev/api/domains/timetable/placement';
import { permissions } from '@filcdev/api/permissions';
import { getLogger } from '@logtape/logtape';
import { desc, eq, gte, inArray, lte, type SQL } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import type { z } from 'zod';

import { db } from '@/database';
import { requireAuthentication, requireAuthorization } from '@/middleware/auth';
import {
  classroom,
  cohort,
  dayDefinition,
  lesson,
  lessonCohortMTM,
  movedLesson,
  movedLessonLessonMTM,
  period,
  subject,
  substitution,
  substitutionLessonMTM,
  teacher,
} from '@/modules/timetable/schema';
import { base } from '@/orpc';
import { csvFile } from '@/utils/csv';
import { andAll } from '@/utils/drizzle';
import { env } from '@/utils/environment';
import { conflict } from '@/utils/http';

import { loadEditorPayload } from './editor-payload';

const logger = getLogger(['chronos', 'timetable', 'export']);

type EditorPayload = z.infer<typeof editorPayloadSchema>;
/** The payload slices the three exports read. */
export type ExportSource = Pick<
  EditorPayload,
  | 'classrooms'
  | 'cohorts'
  | 'days'
  | 'divisions'
  | 'groups'
  | 'periods'
  | 'placements'
  | 'requirements'
  | 'subjects'
  | 'teachers'
  | 'weeks'
>;

const buildDateFilters = (
  filters: SQL<unknown>[],
  query: DateRangeQueryInput,
  column: SQL<unknown>
) => {
  if (query.from) {
    filters.push(gte(column, new Date(query.from)));
  }
  if (query.to) {
    filters.push(lte(column, new Date(query.to)));
  }
};

export const exportSubstitutionsRoute = base.timetable.substitutions.export
  .use(requireAuthentication)
  .use(requireAuthorization(permissions.substitutionCreate))
  .handler(async ({ input }) => {
    const query = input;

    const filters: SQL<unknown>[] = [];
    buildDateFilters(
      filters,
      query,
      substitution.date as unknown as SQL<unknown>
    );

    const combined = andAll(filters);

    const substitutions = await db
      .select({
        comment: substitution.comment,
        date: substitution.date,
        id: substitution.id,
        substituter: substitution.substituter,
        teacherFirstName: teacher.firstName,
        teacherLastName: teacher.lastName,
        teacherShort: teacher.short,
      })
      .from(substitution)
      .leftJoin(teacher, eq(substitution.substituter, teacher.id))
      .where(combined)
      .orderBy(desc(substitution.date));

    const substitutionIds = substitutions.map((s) => s.id);

    const lessonLinks = substitutionIds.length
      ? await db
          .select({
            lessonId: substitutionLessonMTM.lessonId,
            substitutionId: substitutionLessonMTM.substitutionId,
          })
          .from(substitutionLessonMTM)
          .where(inArray(substitutionLessonMTM.substitutionId, substitutionIds))
      : [];

    const lessonIds = Array.from(new Set(lessonLinks.map((l) => l.lessonId)));

    const lessonInfo = lessonIds.length
      ? await db
          .select({
            cohortName: cohort.name,
            id: lesson.id,
            subjectName: subject.name,
            subjectShort: subject.short,
          })
          .from(lesson)
          .leftJoin(subject, eq(lesson.subjectId, subject.id))
          .leftJoin(lessonCohortMTM, eq(lesson.id, lessonCohortMTM.lessonId))
          .leftJoin(cohort, eq(lessonCohortMTM.cohortId, cohort.id))
          .where(inArray(lesson.id, lessonIds))
      : [];

    const lessonMap = new Map<string, { cohorts: string[]; subject: string }>();
    for (const li of lessonInfo) {
      const entry = lessonMap.get(li.id) ?? { cohorts: [], subject: '' };
      if (li.subjectShort || li.subjectName) {
        entry.subject = li.subjectShort || li.subjectName || '';
      }
      if (li.cohortName) {
        entry.cohorts.push(li.cohortName);
      }
      lessonMap.set(li.id, entry);
    }

    const lessonsBySubstitution = new Map<string, string[]>();
    for (const link of lessonLinks) {
      const list = lessonsBySubstitution.get(link.substitutionId) ?? [];
      list.push(link.lessonId);
      lessonsBySubstitution.set(link.substitutionId, list);
    }

    const header = ['date', 'teacher', 'subjects', 'cohorts', 'comment'];

    const rows = substitutions.map((s) => {
      const linkedLessonIds = lessonsBySubstitution.get(s.id) ?? [];
      const subjects = Array.from(
        new Set(
          linkedLessonIds
            .map((id) => lessonMap.get(id)?.subject)
            .filter((v): v is string => Boolean(v))
        )
      );
      const cohorts = Array.from(
        new Set(
          linkedLessonIds.flatMap((id) => lessonMap.get(id)?.cohorts ?? [])
        )
      );
      const teacherName = s.substituter
        ? `${s.teacherFirstName ?? ''} ${s.teacherLastName ?? ''}`.trim()
        : 'Cancelled';

      return {
        cohorts: cohorts.join('; '),
        comment: s.comment ?? '',
        date: s.date.toISOString().slice(0, 10),
        subjects: subjects.join('; '),
        teacher: teacherName,
      };
    });

    return csvFile('substitutions', header, rows);
  });

export const exportMovedLessonsRoute = base.timetable.movedLessons.export
  .use(requireAuthentication)
  .use(requireAuthorization(permissions.movedLessonCreate))
  .handler(async ({ input }) => {
    const query = input;

    const filters: SQL<unknown>[] = [];
    buildDateFilters(
      filters,
      query,
      movedLesson.date as unknown as SQL<unknown>
    );

    const combined = andAll(filters);

    const movedLessons = await db
      .select({
        classroomName: classroom.name,
        date: movedLesson.date,
        dayName: dayDefinition.name,
        dayShort: dayDefinition.short,
        id: movedLesson.id,
        manualCohortIds: movedLesson.manualCohortIds,
        manualSourceRoomId: movedLesson.manualSourceRoomId,
        manualSubjectId: movedLesson.manualSubjectId,
        manualTeacherIds: movedLesson.manualTeacherIds,
        periodEnd: period.endTime,
        periodNumber: period.period,
        periodStart: period.startTime,
      })
      .from(movedLesson)
      .leftJoin(classroom, eq(movedLesson.room, classroom.id))
      .leftJoin(dayDefinition, eq(movedLesson.startingDay, dayDefinition.id))
      .leftJoin(period, eq(movedLesson.startingPeriod, period.id))
      .where(combined)
      .orderBy(desc(movedLesson.date));

    const movedLessonIds = movedLessons.map((m) => m.id);

    const lessonLinks = movedLessonIds.length
      ? await db
          .select({
            lessonId: movedLessonLessonMTM.lessonId,
            movedLessonId: movedLessonLessonMTM.movedLessonId,
          })
          .from(movedLessonLessonMTM)
          .where(inArray(movedLessonLessonMTM.movedLessonId, movedLessonIds))
      : [];

    const lessonIds = Array.from(new Set(lessonLinks.map((l) => l.lessonId)));

    const lessonInfo = lessonIds.length
      ? await db
          .select({
            cohortName: cohort.name,
            id: lesson.id,
            subjectName: subject.name,
            subjectShort: subject.short,
          })
          .from(lesson)
          .leftJoin(subject, eq(lesson.subjectId, subject.id))
          .leftJoin(lessonCohortMTM, eq(lesson.id, lessonCohortMTM.lessonId))
          .leftJoin(cohort, eq(lessonCohortMTM.cohortId, cohort.id))
          .where(inArray(lesson.id, lessonIds))
      : [];

    const lessonSubjectMap = new Map<string, string>();
    const lessonCohortMap = new Map<string, string[]>();
    for (const li of lessonInfo) {
      if (li.subjectShort || li.subjectName) {
        lessonSubjectMap.set(li.id, li.subjectShort || li.subjectName || '');
      }
      if (li.cohortName) {
        const list = lessonCohortMap.get(li.id) ?? [];
        list.push(li.cohortName);
        lessonCohortMap.set(li.id, list);
      }
    }

    // Manual moves have no lesson links: resolve their subject, cohorts and
    // source room.
    const manualSubjectIds = Array.from(
      new Set(
        movedLessons
          .map((m) => m.manualSubjectId)
          .filter((id): id is string => id !== null)
      )
    );
    const manualCohortIds = Array.from(
      new Set(movedLessons.flatMap((m) => m.manualCohortIds))
    );
    const manualSourceRoomIds = Array.from(
      new Set(
        movedLessons
          .map((m) => m.manualSourceRoomId)
          .filter((id): id is string => id !== null)
      )
    );

    const [manualSubjects, manualCohorts, manualSourceRooms] =
      await Promise.all([
        manualSubjectIds.length
          ? db
              .select()
              .from(subject)
              .where(inArray(subject.id, manualSubjectIds))
          : Promise.resolve([] as (typeof subject.$inferSelect)[]),
        manualCohortIds.length
          ? db.select().from(cohort).where(inArray(cohort.id, manualCohortIds))
          : Promise.resolve([] as (typeof cohort.$inferSelect)[]),
        manualSourceRoomIds.length
          ? db
              .select({
                id: classroom.id,
                name: classroom.name,
                short: classroom.short,
              })
              .from(classroom)
              .where(inArray(classroom.id, manualSourceRoomIds))
          : Promise.resolve(
              [] as { id: string; name: string; short: string }[]
            ),
      ]);

    const manualSubjectMap = new Map(
      manualSubjects.map((s) => [s.id, s.short || s.name])
    );
    const manualCohortMap = new Map(manualCohorts.map((c) => [c.id, c.name]));
    const manualSourceRoomMap = new Map(
      manualSourceRooms.map((cr) => [cr.id, cr.short || cr.name])
    );

    const lessonsByMovedLesson = new Map<string, string[]>();
    for (const link of lessonLinks) {
      const list = lessonsByMovedLesson.get(link.movedLessonId) ?? [];
      list.push(link.lessonId);
      lessonsByMovedLesson.set(link.movedLessonId, list);
    }

    const header = [
      'date',
      'target_day',
      'target_period',
      'target_room',
      'lessons',
      'lesson_count',
      'subject',
      'classes',
      'source_room',
    ];

    type MovedLessonExportRow = (typeof movedLessons)[number];

    const targetDay = (m: MovedLessonExportRow): string =>
      m.dayName ? `${m.dayName}${m.dayShort ? ` (${m.dayShort})` : ''}` : '';

    const targetPeriod = (m: MovedLessonExportRow): string =>
      m.periodNumber
        ? `P${m.periodNumber}${m.periodStart && m.periodEnd ? ` (${String(m.periodStart).slice(0, 5)}\u2013${String(m.periodEnd).slice(0, 5)})` : ''}`
        : '';

    const subjectValue = (
      m: MovedLessonExportRow,
      subjects: string[]
    ): string =>
      m.manualSubjectId
        ? (manualSubjectMap.get(m.manualSubjectId) ?? '')
        : subjects.join('; ');

    const classesValue = (
      m: MovedLessonExportRow,
      classes: string[]
    ): string =>
      m.manualCohortIds.length > 0
        ? m.manualCohortIds
            .map((id) => manualCohortMap.get(id))
            .filter((v): v is string => Boolean(v))
            .join('; ')
        : classes.join('; ');

    // The source room is a manual-only field; linked moves derive their source
    // rooms from the linked lessons, so the column stays empty for them.
    const sourceRoomValue = (m: MovedLessonExportRow): string =>
      m.manualSourceRoomId
        ? (manualSourceRoomMap.get(m.manualSourceRoomId) ?? '')
        : '';

    const rows = movedLessons.map((m) => {
      const linkedLessonIds = lessonsByMovedLesson.get(m.id) ?? [];
      const subjects = Array.from(
        new Set(
          linkedLessonIds
            .map((id) => lessonSubjectMap.get(id))
            .filter((v): v is string => Boolean(v))
        )
      );
      const classes = Array.from(
        new Set(linkedLessonIds.flatMap((id) => lessonCohortMap.get(id) ?? []))
      );

      return {
        classes: classesValue(m, classes),
        date: m.date.toISOString().slice(0, 10),
        lesson_count: linkedLessonIds.length,
        lessons: subjects.join('; '),
        source_room: sourceRoomValue(m),
        subject: subjectValue(m, subjects),
        target_day: targetDay(m),
        target_period: targetPeriod(m),
        target_room: m.classroomName ?? '',
      };
    });

    return csvFile('moved-lessons', header, rows);
  });

// ---------------------------------------------------------------------------
// KRÉTA / aSc / name report
// ---------------------------------------------------------------------------

export const KRETA_HEADERS = [
  'Hetirend',
  'Nap',
  'Óra',
  'Osztály',
  'Csoport',
  'Tantárgy',
  'Tanár',
  'Helyiség',
] as const;

const KRETA_WEEK_LABELS: Record<'01' | '10' | '11', string> = {
  '01': 'B hét',
  '10': 'A hét',
  '11': 'Minden héten',
};

/** The slug the export filename uses: lowercased, spaces to `-`, the rest gone. */
export function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}-]/gu, '');
}

const todayIso = (): string => new Date().toISOString().slice(0, 10);

export type KretaRow = {
  className: string;
  groupName: string;
  period: string;
  roomName: string;
  subjectName: string;
  teacherName: string;
  weekLabel: string;
  dayName: string;
};

/** One row per class × (group or none) × teacher × card, in the exported order. */
export function buildKretaRows(source: ExportSource): KretaRow[] {
  const dayById = new Map(source.days.map((row) => [row.id, row]));
  const periodById = new Map(source.periods.map((row) => [row.id, row]));
  const weekById = new Map(source.weeks.map((row) => [row.id, row]));
  const subjectById = new Map(source.subjects.map((row) => [row.id, row]));
  const cohortById = new Map(source.cohorts.map((row) => [row.id, row]));
  const groupById = new Map(source.groups.map((row) => [row.id, row]));
  const teacherById = new Map(source.teachers.map((row) => [row.id, row]));
  const classroomById = new Map(source.classrooms.map((row) => [row.id, row]));

  const rows: (KretaRow & { dayIndex: number; periodNumber: number })[] = [];

  for (const placement of source.placements) {
    const day = dayById.get(placement.dayDefinitionId);
    const periodRow = periodById.get(placement.periodId);
    const week = weekById.get(placement.weekDefinitionId);
    const subjectName = subjectById.get(placement.subjectId ?? '')?.name ?? '';

    const teachers = placement.teacherIds.length
      ? placement.teacherIds
          .map((id) => teacherById.get(id))
          .filter((row) => row !== undefined)
          .map((row) => `${row.firstName} ${row.lastName}`)
      : [''];

    // KRÉTA models an unroomed card with an empty Helyiség, not an extra row.
    const roomName =
      classroomById.get(placement.classroomIds[0] ?? '')?.name ?? '';

    for (const cohortId of placement.cohortIds) {
      const cohortRow = cohortById.get(cohortId);
      if (!cohortRow) {
        continue;
      }
      const groups = placement.groupIds.flatMap((id) => {
        const group = groupById.get(id);
        return group && group.cohortId === cohortId && !group.entireClass
          ? [group]
          : [];
      });
      const groupNames = groups.length ? groups.map((row) => row.name) : [''];

      for (const groupName of groupNames) {
        for (const teacherName of teachers) {
          rows.push({
            className: cohortRow.name,
            dayIndex: day?.index ?? Number.MAX_SAFE_INTEGER,
            dayName: day?.name ?? '',
            groupName,
            period: periodRow ? String(periodRow.period) : '',
            periodNumber: periodRow?.period ?? Number.MAX_SAFE_INTEGER,
            roomName,
            subjectName,
            teacherName,
            weekLabel: week ? KRETA_WEEK_LABELS[week.mask] : '',
          });
        }
      }
    }
  }

  rows.sort(
    (a, b) =>
      a.dayIndex - b.dayIndex ||
      a.periodNumber - b.periodNumber ||
      a.className.localeCompare(b.className) ||
      a.subjectName.localeCompare(b.subjectName)
  );

  return rows.map(
    ({ dayIndex: _dayIndex, periodNumber: _periodNumber, ...row }) => row
  );
}

const KRETA_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The KRÉTA xlsx, formatted as pipeline.md §3 describes. */
export async function buildKretaFile(
  source: ExportSource,
  timetableName: string
): Promise<File> {
  const rows = buildKretaRows(source);
  const cells = rows.map((row) => [
    row.weekLabel,
    row.dayName,
    row.period,
    row.className,
    row.groupName,
    row.subjectName,
    row.teacherName,
    row.roomName,
  ]);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Órarend');
  sheet.addRow([...KRETA_HEADERS]);
  for (const row of cells) {
    sheet.addRow(row);
  }
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { column: 1, row: 1 },
    to: { column: KRETA_HEADERS.length, row: Math.max(1, cells.length + 1) },
  };
  KRETA_HEADERS.forEach((header, index) => {
    const width = Math.max(
      header.length,
      ...cells.map((row) => row[index]?.length ?? 0)
    );
    sheet.getColumn(index + 1).width = Math.min(40, width + 2);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const filename = `orarend-${slugifyName(timetableName) || 'orarend'}-${todayIso()}.xlsx`;

  return new File([buffer as ArrayBuffer], filename, { type: KRETA_MIME });
}

// ---------------------------------------------------------------------------
// aSc 2012 XML
// ---------------------------------------------------------------------------

const escapeXml = (value: unknown): string =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');

const emptyTag = (name: string, attributes: Record<string, unknown>): string =>
  `<${name} ${Object.entries(attributes)
    .map(([key, value]) => `${key}="${escapeXml(value ?? '')}"`)
    .join(' ')}/>`;

const maskOf = (index: number, length: number): string =>
  Array.from({ length }, (_unused, position) =>
    position === index ? '1' : '0'
  ).join('');

const TERM_ID = '1';

const lessonId = (requirementId: string, length: number): string =>
  `${requirementId}@${length}`;

type RunInfo = { length: number };

/** Split one run length into whole blocks taken from `blocks`. */
function partitionRun(
  total: number,
  blocks: readonly number[]
): number[] | null {
  const available = [...blocks].sort((a, b) => b - a);
  const used: number[] = [];
  const search = (left: number, rest: readonly number[]): boolean => {
    if (left === 0) {
      return true;
    }
    for (let index = 0; index < rest.length; index += 1) {
      const block = rest[index];
      if (
        block === undefined ||
        block > left ||
        (index > 0 && rest[index - 1] === block)
      ) {
        continue;
      }
      used.push(block);
      if (
        search(
          left - block,
          rest.filter((_, position) => position !== index)
        )
      ) {
        return true;
      }
      used.pop();
    }
    return false;
  };
  return search(total, available) ? used : null;
}

/**
 * The run each placement belongs to, keyed by placement id. A run is a series
 * of consecutive periods of the same requirement; a long run is split into
 * whole blocks from the requirement's `blockLengths` so a double period that
 * touches its single block still exports against the right lesson.
 */
function placementRuns(
  source: ExportSource,
  periodById: ReadonlyMap<string, EditorPayload['periods'][number]>
): Map<string, RunInfo> {
  const byRequirement = new Map<string, EditorPayload['placements']>();
  for (const placement of source.placements) {
    if (!placement.requirementId) {
      continue;
    }
    const list = byRequirement.get(placement.requirementId) ?? [];
    list.push(placement);
    byRequirement.set(placement.requirementId, list);
  }
  const requirementById = new Map(
    source.requirements.map((requirement) => [requirement.id, requirement])
  );
  const dayIndexById = new Map(
    source.days.map((day) => [day.id, day.index] as const)
  );

  const runs = new Map<string, RunInfo>();
  for (const [requirementId, placements] of byRequirement) {
    const requirement = requirementById.get(requirementId);
    const remainingBlocks = [...(requirement?.blockLengths ?? [1])];
    const sorted = [...placements].sort((a, b) => {
      const dayA = dayIndexById.get(a.dayDefinitionId) ?? 0;
      const dayB = dayIndexById.get(b.dayDefinitionId) ?? 0;
      return (
        dayA - dayB ||
        (periodById.get(a.periodId)?.period ?? 0) -
          (periodById.get(b.periodId)?.period ?? 0)
      );
    });

    const split: (typeof sorted)[] = [];
    let currentRun: typeof sorted = [];
    const flush = () => {
      if (currentRun.length > 0) {
        split.push(currentRun);
      }
      currentRun = [];
    };

    for (const placement of sorted) {
      const previous = currentRun.at(-1);
      const previousDay = previous
        ? dayIndexById.get(previous.dayDefinitionId)
        : undefined;
      const day = dayIndexById.get(placement.dayDefinitionId);
      const previousPeriod = previous
        ? periodById.get(previous.periodId)?.period
        : undefined;
      const periodNumber = periodById.get(placement.periodId)?.period;
      if (
        previous &&
        previousDay === day &&
        previousPeriod !== undefined &&
        periodNumber === previousPeriod + 1
      ) {
        currentRun.push(placement);
      } else {
        flush();
        currentRun.push(placement);
      }
    }
    flush();

    for (const run of split) {
      let chunks = partitionRun(run.length, remainingBlocks);
      if (chunks) {
        for (const length of chunks) {
          const index = remainingBlocks.indexOf(length);
          if (index >= 0) {
            remainingBlocks.splice(index, 1);
          }
        }
      } else {
        // Malformed data (a run that is not made of whole blocks): keep the
        // old fallback rather than dropping the cards.
        chunks = [requirement?.blockLengths[0] ?? 1];
      }
      let cursor = 0;
      for (const length of chunks) {
        for (
          let offset = 0;
          offset < length && cursor < run.length;
          offset += 1
        ) {
          const placement = run[cursor];
          if (placement) {
            runs.set(placement.id, { length });
          }
          cursor += 1;
        }
      }
      while (cursor < run.length) {
        const placement = run[cursor];
        if (placement) {
          runs.set(placement.id, { length: chunks.at(-1) ?? 1 });
        }
        cursor += 1;
      }
    }
  }

  return runs;
}

/** The whole aSc 2012 export as a UTF-8 XML string. */
export function buildAscXml(
  source: ExportSource,
  cohortTeacherIds: ReadonlyMap<string, string | null> = new Map()
): string {
  const periodById = new Map(source.periods.map((row) => [row.id, row]));
  const divisionById = new Map(source.divisions.map((row) => [row.id, row]));
  const runs = placementRuns(source, periodById);

  const days = source.days.map((row) =>
    emptyTag('daysdef', {
      days: maskOf(row.index, source.days.length),
      id: row.id,
      name: row.name,
      short: row.short,
    })
  );

  const periods = source.periods.map((row) =>
    emptyTag('period', {
      endtime: row.endTime,
      period: row.period,
      starttime: row.startTime,
    })
  );

  const weeks = source.weeks.map((row) =>
    emptyTag('weeksdef', {
      id: row.id,
      name: row.name,
      short: row.short,
      weeks: row.mask,
    })
  );

  const terms = [
    emptyTag('termsdef', {
      id: TERM_ID,
      name: 'Egész év',
      short: 'YR',
      terms: '1',
    }),
  ];

  const subjects = source.subjects.map((row) =>
    emptyTag('subject', { id: row.id, name: row.name, short: row.short })
  );

  const teachers = source.teachers.map((row) =>
    emptyTag('teacher', {
      email: row.email ?? '',
      firstname: row.lastName,
      id: row.id,
      // `firstName` is the surname and `lastName` the given names (README.md).
      lastname: row.firstName,
      name: `${row.firstName} ${row.lastName}`,
      short: row.short,
    })
  );

  const classes = source.cohorts.map((row) =>
    emptyTag('class', {
      id: row.id,
      name: row.name,
      short: row.short,
      teacherid: cohortTeacherIds.get(row.id) ?? '',
    })
  );

  const groups = source.groups.map((row) =>
    emptyTag('group', {
      classid: row.cohortId,
      divisiontag: row.divisionId
        ? (divisionById.get(row.divisionId)?.order ?? '')
        : '',
      entireclass: row.entireClass ? '1' : '0',
      id: row.id,
      name: row.name,
      studentcount: row.studentCount,
    })
  );

  const classrooms = source.classrooms.map((row) =>
    emptyTag('classroom', {
      capacity: row.capacity ?? '',
      id: row.id,
      name: row.name,
      short: row.short,
    })
  );

  const lessons: string[] = [];
  const requirementLengths = new Map<string, number[]>();

  for (const requirement of source.requirements) {
    const lengths = [...new Set(requirement.blockLengths)].sort(
      (a, b) => a - b
    );
    requirementLengths.set(requirement.id, lengths);

    for (const length of lengths) {
      const count = requirement.blockLengths.filter(
        (row) => row === length
      ).length;
      lessons.push(
        emptyTag('lesson', {
          classids: requirement.cohortIds.join(','),
          classroomids: requirement.allowedClassroomIds.join(','),
          daysdefid: requirement.pinnedDayId ?? '',
          groupids: requirement.groupIds.join(','),
          id: lessonId(requirement.id, length),
          periodspercard: length,
          periodsperweek: count * length,
          subjectid: requirement.subjectId,
          teacherids: requirement.teacherIds.join(','),
          termsdefid: TERM_ID,
          weeksdefid: requirement.weekDefinitionId,
        })
      );
    }
  }

  // Cards without a requirement (legacy rows) still need a lesson to belong to.
  const requirementById = new Map(
    source.requirements.map((row) => [row.id, row])
  );
  for (const placement of source.placements) {
    if (placement.requirementId) {
      continue;
    }
    lessons.push(
      emptyTag('lesson', {
        classids: placement.cohortIds.join(','),
        classroomids: placement.classroomIds.join(','),
        daysdefid: placement.dayDefinitionId,
        groupids: placement.groupIds.join(','),
        id: `card-${placement.id}`,
        periodspercard: 1,
        periodsperweek: 1,
        subjectid: placement.subjectId ?? '',
        teacherids: placement.teacherIds.join(','),
        termsdefid: TERM_ID,
        weeksdefid: placement.weekDefinitionId,
      })
    );
  }

  const cards = source.placements.map((placement) => {
    const day = source.days.find((row) => row.id === placement.dayDefinitionId);
    const week = source.weeks.find(
      (row) => row.id === placement.weekDefinitionId
    );
    const requirement = placement.requirementId
      ? requirementById.get(placement.requirementId)
      : undefined;
    const lengths = requirement
      ? (requirementLengths.get(requirement.id) ?? [])
      : [];
    const runLength = runs.get(placement.id)?.length ?? 1;
    const cardLessonId = requirement
      ? lessonId(
          requirement.id,
          lengths.includes(runLength) ? runLength : (lengths[0] ?? 1)
        )
      : `card-${placement.id}`;

    return emptyTag('card', {
      classroomids: placement.classroomIds.join(','),
      days: maskOf(day?.index ?? 0, source.days.length),
      lessonid: cardLessonId,
      period: periodById.get(placement.periodId)?.period ?? '',
      terms: '1',
      weeks: week?.mask ?? '',
    });
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<timetable>',
    `<daysdefs>${days.join('')}</daysdefs>`,
    `<periods>${periods.join('')}</periods>`,
    `<weeksdefs>${weeks.join('')}</weeksdefs>`,
    `<termsdefs>${terms.join('')}</termsdefs>`,
    `<subjects>${subjects.join('')}</subjects>`,
    `<teachers>${teachers.join('')}</teachers>`,
    `<classes>${classes.join('')}</classes>`,
    `<groups>${groups.join('')}</groups>`,
    `<classrooms>${classrooms.join('')}</classrooms>`,
    `<lessons>${lessons.join('')}</lessons>`,
    `<cards>${cards.join('')}</cards>`,
    '</timetable>',
  ].join('\n');
}

export function buildAscFile(
  source: ExportSource,
  timetableName: string,
  cohortTeacherIds: ReadonlyMap<string, string | null> = new Map()
): File {
  const filename = `orarend-${slugifyName(timetableName) || 'orarend'}-${todayIso()}.xml`;
  return new File([buildAscXml(source, cohortTeacherIds)], filename, {
    type: 'application/xml;charset=utf-8',
  });
}

// ---------------------------------------------------------------------------
// Name conformance report
// ---------------------------------------------------------------------------

export const KRETA_KINDS = [
  'teachers',
  'classes',
  'groups',
  'subjects',
  'rooms',
] as const;

export type KretaKind = (typeof KRETA_KINDS)[number];

export type KretaNames = Record<KretaKind, string[]>;

export type NameRow = {
  kind: KretaKind;
  normalized: string;
  ourName: string;
  status: 'ambiguous' | 'match' | 'missing';
  suggestion: string | null;
};

/** Collapse whitespace, then lowercase — the comparison key of pipeline.md §5. */
export function normalizeKretaName(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function levenshtein(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_v, i) => i);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = previous[0] ?? 0;
    previous[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = previous[j] ?? 0;
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      previous[j] = Math.min(
        (previous[j - 1] ?? 0) + 1,
        above + 1,
        diagonal + cost
      );
      diagonal = above;
    }
  }
  return previous[right.length] ?? 0;
}

function ourNames(source: ExportSource): Record<KretaKind, string[]> {
  return {
    classes: source.cohorts.map((row) => row.name),
    groups: source.groups.map((row) => row.name),
    rooms: source.classrooms.map((row) => row.name),
    subjects: source.subjects.map((row) => row.name),
    teachers: source.teachers.map((row) => `${row.firstName} ${row.lastName}`),
  };
}

const KIND_ORDER = new Map<KretaKind, number>(
  KRETA_KINDS.map((kind, index) => [kind, index])
);
const STATUS_ORDER: Record<NameRow['status'], number> = {
  ambiguous: 1,
  match: 2,
  missing: 0,
};

/** The report rows, in the documented kind → status → name order. */
export function buildNameReport(
  source: ExportSource,
  dictionaries: KretaNames
): NameRow[] {
  const rows: NameRow[] = [];
  const names = ourNames(source);

  for (const kind of KRETA_KINDS) {
    const entries = dictionaries[kind] ?? [];
    const byNormalized = new Map<string, string[]>();
    for (const entry of entries) {
      const normalized = normalizeKretaName(entry);
      const list = byNormalized.get(normalized) ?? [];
      list.push(entry);
      byNormalized.set(normalized, list);
    }

    for (const ourName of names[kind]) {
      const normalized = normalizeKretaName(ourName);
      const matches = byNormalized.get(normalized) ?? [];
      let status: NameRow['status'] = 'ambiguous';
      if (matches.length === 0) {
        status = 'missing';
      } else if (matches.length === 1) {
        status = 'match';
      }

      let suggestion: string | null = null;
      let closest = Number.POSITIVE_INFINITY;
      for (const entry of entries) {
        const distance = levenshtein(normalized, normalizeKretaName(entry));
        if (distance < closest) {
          closest = distance;
          suggestion = entry;
        }
      }
      if (closest > 3) {
        suggestion = null;
      }

      rows.push({ kind, normalized, ourName, status, suggestion });
    }
  }

  rows.sort(
    (a, b) =>
      (KIND_ORDER.get(a.kind) ?? 0) - (KIND_ORDER.get(b.kind) ?? 0) ||
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      a.ourName.localeCompare(b.ourName)
  );

  return rows;
}

/**
 * The dictionary's location is build-stable: the process working directory
 * (`apps/chronos` in development, `/app` in the image), overridable by the
 * operator. `import.meta.url` points into `dist` in production, so it cannot
 * name a file outside the bundle.
 */
export const KRETA_NAMES_PATH =
  env.kretaNamesPath ?? join(process.cwd(), 'kreta-names.json');

export async function loadKretaNames(
  path = KRETA_NAMES_PATH
): Promise<KretaNames> {
  try {
    const parsed = JSON.parse(
      await readFile(path, 'utf8')
    ) as Partial<KretaNames>;
    return Object.fromEntries(
      KRETA_KINDS.map((kind) => [kind, parsed[kind] ?? []])
    ) as KretaNames;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw conflict('Add kreta-names.json', error);
    }
    throw error;
  }
}

export const exportKretaRoute = base.timetable.timetables.exportKreta
  .use(requireAuthorization(permissions.timetablePublish))
  .handler(async ({ context, input }) => {
    const payload = await loadEditorPayload(input.id);
    const file = await buildKretaFile(payload, payload.timetable.name);
    logger.info('kreta export built', {
      file: file.name,
      requestId: context.requestId,
      timetableId: input.id,
    });
    return file;
  });

export const exportAscRoute = base.timetable.timetables.exportAsc
  .use(requireAuthorization(permissions.timetablePublish))
  .handler(async ({ context, input }) => {
    const payload = await loadEditorPayload(input.id);
    const cohortIds = payload.cohorts.map((row) => row.id);
    const rows = cohortIds.length
      ? await db
          .select({ id: cohort.id, teacherId: cohort.teacherId })
          .from(cohort)
          .where(inArray(cohort.id, cohortIds))
      : [];
    const file = buildAscFile(
      payload,
      payload.timetable.name,
      new Map(rows.map((row) => [row.id, row.teacherId]))
    );
    logger.info('asc export built', {
      cards: payload.placements.length,
      file: file.name,
      requestId: context.requestId,
      timetableId: input.id,
    });
    return file;
  });

export const nameReportRoute = base.timetable.timetables.nameReport
  .use(requireAuthorization(permissions.timetablePublish))
  .handler(async ({ context, input }) => {
    const payload = await loadEditorPayload(input.id);
    const dictionaries = await loadKretaNames();
    const items = buildNameReport(payload, dictionaries);
    logger.info('name report built', {
      missing: items.filter((row) => row.status === 'missing').length,
      requestId: context.requestId,
      rows: items.length,
      timetableId: input.id,
    });
    return { items, total: items.length };
  });
