/**
 * Write an aSc XML export as a `@filcdev/timetable` model fixture.
 *
 *   bun run src/database/scripts/export-timetable-fixture.ts \
 *     --xml=<file> [--out=<file>]
 *
 * No database is involved: the asc reader turns the export into the schedule,
 * cards become placements and the placements are grouped into requirements.
 * The output (`packages/timetable/test/fixtures/asc-full-week.json`) is what the
 * evaluate regression reads.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

import type {
  Classroom,
  Cohort,
  Division,
  Group,
  Id,
  ModelInput,
  Period,
  Placement,
  Requirement,
  Subject,
  Teacher,
} from '@filcdev/timetable';
import { deriveDivisionLabel } from '@filcdev/timetable';

import { parseAscFile } from '@/modules/timetable/asc';

const SCHOOL_YEAR = 2024;
const WEEK_ID = 'week-all';
// buildModel requires a definition for every canonical mask; every placement
// and requirement uses the all-weeks one.
const WEEKS = [
  { id: 'week-a', name: 'A hét', short: 'A', mask: '10' as const },
  { id: 'week-b', name: 'B hét', short: 'B', mask: '01' as const },
  { id: WEEK_ID, name: 'Minden hét', short: 'M', mask: '11' as const },
];

const DEFAULT_OUT = join(
  import.meta.dir,
  '../../../../../packages/timetable/test/fixtures/asc-full-week.json'
);

/** aSc ids carry a `*` prefix; keep the numeric tail so they stay readable. */
const idOf = (prefix: string, raw: string): Id =>
  `${prefix}-${raw.replace(/^\*+/, '')}`;

const sorted = (values: readonly string[]): string[] =>
  [...new Set(values)].sort();

/** The multiset of per-day consecutive run lengths, largest first. */
function blockLengthsOf(
  cards: readonly { day: number; period: number }[]
): number[] {
  const byDay = new Map<number, number[]>();
  for (const card of cards) {
    const periods = byDay.get(card.day);
    if (periods) {
      periods.push(card.period);
    } else {
      byDay.set(card.day, [card.period]);
    }
  }

  const lengths: number[] = [];
  for (const periods of byDay.values()) {
    let run = 0;
    let previous: number | null = null;
    for (const period of [...new Set(periods)].sort((a, b) => a - b)) {
      if (previous !== null && period === previous + 1) {
        run += 1;
      } else {
        if (run > 0) {
          lengths.push(run);
        }
        run = 1;
      }
      previous = period;
    }
    if (run > 0) {
      lengths.push(run);
    }
  }
  return lengths.sort((a, b) => b - a);
}

const requirementKey = (
  subjectId: Id,
  cohortIds: readonly Id[],
  groupIds: readonly Id[],
  teacherIds: readonly Id[],
  weekDefinitionId: Id
): string =>
  JSON.stringify([
    subjectId,
    sorted(cohortIds),
    sorted(groupIds),
    sorted(teacherIds),
    weekDefinitionId,
  ]);

/** A card's aSc week mask maps onto the three canonical week definitions. */
const WEEK_ID_BY_MASK: Record<string, Id> = {
  '01': 'week-b',
  '10': 'week-a',
  '11': WEEK_ID,
};

async function main() {
  let options: { out?: string; xml?: string };
  try {
    const parsed = parseArgs({
      allowPositionals: false,
      args: process.argv.slice(2),
      options: {
        out: { type: 'string' },
        xml: { type: 'string' },
      },
      strict: true,
    });
    options = parsed.values;
  } catch (error) {
    process.stderr.write(`invalid flags: ${String(error)}\n`);
    process.stderr.write(
      'Usage: bun run src/database/scripts/export-timetable-fixture.ts --xml=<file> [--out=<file>]\n'
    );
    process.exit(2);
  }

  if (!options.xml) {
    process.stderr.write(
      'Usage: bun run src/database/scripts/export-timetable-fixture.ts --xml=<file> [--out=<file>]\n'
    );
    process.exit(2);
  }
  const output = options.out ?? DEFAULT_OUT;

  const data = await parseAscFile(options.xml);

  const days = [...data.days]
    .sort((a, b) => a.day - b.day)
    .map((row) => ({
      id: idOf('day', String(row.day)),
      index: row.day - 1,
      name: row.name,
      short: row.short,
    }));
  const dayId = new Map(
    data.days.map((row) => [String(row.day), idOf('day', String(row.day))])
  );

  const periods: Period[] = [...data.periods]
    .sort((a, b) => a.period - b.period)
    .map((row) => ({
      endTime: row.endTime,
      id: idOf('period', String(row.period)),
      period: row.period,
      startTime: row.startTime,
    }));
  const periodId = new Map(
    data.periods.map((row) => [
      String(row.period),
      idOf('period', String(row.period)),
    ])
  );

  const cohorts: Cohort[] = data.classes.map((row) => ({
    classroomIds: [],
    id: idOf('class', row.id),
    name: row.name,
    schoolYear: SCHOOL_YEAR,
    short: row.short,
  }));
  const cohortId = new Map(
    data.classes.map((row) => [row.id, idOf('class', row.id)])
  );

  // A division is one `(class, divisiontag)` pair of split-class groups. The
  // entire-class group has no division.
  const divisionKey = (classId: string, tag: string) => `${classId}|${tag}`;
  const divisionIdByKey = new Map<string, Id>();
  const divisions: Division[] = [];
  for (const row of data.groups) {
    if (row.entireClass || !row.classId || !row.divisionTag) {
      continue;
    }
    const key = divisionKey(row.classId, row.divisionTag);
    if (divisionIdByKey.has(key)) {
      continue;
    }
    const id = `division-${row.classId.replace(/^\*+/, '')}-${row.divisionTag}`;
    divisionIdByKey.set(key, id);
    const name = data.groups
      .filter(
        (group) =>
          group.classId === row.classId &&
          group.divisionTag === row.divisionTag &&
          !group.entireClass
      )
      .map((group) => deriveDivisionLabel(group.name, false))
      .find((label) => label !== null);
    divisions.push({
      cohortId: cohortId.get(row.classId) ?? idOf('class', row.classId),
      id,
      name: name ?? `division ${row.divisionTag}`,
      order: Number.parseInt(row.divisionTag, 10) || 0,
    });
  }

  const groupId = new Map<string, Id>();
  const groupOrder = new Map<string, number>();
  const groups: Group[] = [];
  for (const row of data.groups) {
    if (!row.classId) {
      continue;
    }
    const orderKey = `${row.classId}|${row.divisionTag ?? ''}`;
    const order = groupOrder.get(orderKey) ?? 0;
    groupOrder.set(orderKey, order + 1);
    const id = idOf('group', row.id);
    groupId.set(row.id, id);
    groups.push({
      cohortId: cohortId.get(row.classId) ?? idOf('class', row.classId),
      divisionId:
        row.entireClass || !row.divisionTag
          ? null
          : (divisionIdByKey.get(divisionKey(row.classId, row.divisionTag)) ??
            null),
      entireClass: row.entireClass,
      id,
      name: row.name,
      order,
      studentCount: row.studentCount,
    });
  }

  const teachers: Teacher[] = data.teachers.map((row) => ({
    color: row.color,
    firstName: row.firstName,
    id: idOf('teacher', row.id),
    lastName: row.lastName,
    short: row.short,
  }));
  const teacherId = new Map(
    data.teachers.map((row) => [row.id, idOf('teacher', row.id)])
  );

  const subjects: Subject[] = data.subjects.map((row) => ({
    id: idOf('subject', row.id),
    name: row.name,
    short: row.short,
  }));
  const subjectId = new Map(
    data.subjects.map((row) => [row.id, idOf('subject', row.id)])
  );

  const classrooms: Classroom[] = data.classrooms.map((row) => ({
    building_id: row.buildingId ?? 'building-a',
    capacity: row.capacity,
    id: idOf('room', row.id),
    name: row.name,
    short: row.short,
    type_id: null,
  }));
  const roomId = new Map(
    data.classrooms.map((row) => [row.id, idOf('room', row.id)])
  );

  // The reader already collapsed co-taught rows into one card per class set,
  // subject, day and period, so a card is one placement.
  const cards = [...data.cards]
    // Student-group lessons in the 2012 export carry no class; nothing can be
    // placed for them, and a requirement with no cohort violates the contract.
    .filter((card) => card.subjectId !== null && card.classIds.length > 0)
    .sort(
      (a, b) =>
        a.day - b.day ||
        a.period - b.period ||
        (a.subjectId ?? '').localeCompare(b.subjectId ?? '') ||
        a.classIds.join(',').localeCompare(b.classIds.join(',')) ||
        a.teacherIds.join(',').localeCompare(b.teacherIds.join(',')) ||
        (a.weeks ?? '').localeCompare(b.weeks ?? '')
    );

  const cardCohorts = (index: number): Id[] =>
    (cards[index]?.classIds ?? []).map(
      (raw) => cohortId.get(raw) ?? idOf('class', raw)
    );
  const cardTeachers = (index: number): Id[] =>
    (cards[index]?.teacherIds ?? []).map(
      (raw) => teacherId.get(raw) ?? idOf('teacher', raw)
    );
  const cardGroups = (index: number): Id[] =>
    (cards[index]?.groupIds ?? []).map(
      (raw) => groupId.get(raw) ?? idOf('group', raw)
    );
  const cardWeek = (index: number): Id =>
    WEEK_ID_BY_MASK[cards[index]?.weeks ?? ''] ?? WEEK_ID;
  const cardSubject = (index: number): Id | null => {
    const raw = cards[index]?.subjectId;
    return raw ? (subjectId.get(raw) ?? raw) : null;
  };

  // One requirement per (subject, class set, teacher set); their cards are the
  // placements, so nothing is unplaced or overplaced.
  const byRequirement = new Map<string, number[]>();
  for (const [index] of cards.entries()) {
    const subject = cardSubject(index);
    if (!subject) {
      continue;
    }
    const key = requirementKey(
      subject,
      cardCohorts(index),
      cardGroups(index),
      cardTeachers(index),
      cardWeek(index)
    );
    const group = byRequirement.get(key);
    if (group) {
      group.push(index);
    } else {
      byRequirement.set(key, [index]);
    }
  }

  const requirements: Requirement[] = [];
  const requirementIdByCard: (Id | null)[] = cards.map(() => null);
  const keys = [...byRequirement.keys()].sort();
  for (const [order, key] of keys.entries()) {
    const indexes = byRequirement.get(key);
    if (!indexes) {
      continue;
    }
    const first = indexes[0];
    if (first === undefined) {
      continue;
    }
    const subject = cardSubject(first);
    if (!subject) {
      continue;
    }
    const blockLengths = blockLengthsOf(
      indexes.map((index) => ({
        day: cards[index]?.day ?? 0,
        period: cards[index]?.period ?? 0,
      }))
    );
    if (
      blockLengths.reduce((sum, length) => sum + length, 0) !== indexes.length
    ) {
      throw new Error(
        `fixture: requirement ${key} has ${indexes.length} cards but block lengths ${blockLengths.join(',')}`
      );
    }
    const id = `requirement-${order}`;
    for (const index of indexes) {
      requirementIdByCard[index] = id;
    }
    requirements.push({
      allowedClassroomIds: [],
      blockLengths,
      cohortIds: cardCohorts(first),
      groupIds: cardGroups(first),
      id,
      minCapacity: null,
      notes: null,
      pinnedDayId: null,
      pinnedPeriodId: null,
      priority: 0,
      requiredRoomTypeId: null,
      schoolYear: SCHOOL_YEAR,
      subjectId: subject,
      teacherIds: cardTeachers(first),
      weekDefinitionId: cardWeek(first),
    });
  }

  const placements: Placement[] = cards.map((card, index) => ({
    classroomIds: card.classroomIds.map(
      (raw) => roomId.get(raw) ?? idOf('room', raw)
    ),
    cohortIds: cardCohorts(index),
    dayDefinitionId:
      dayId.get(String(card.day)) ?? idOf('day', String(card.day)),
    groupIds: cardGroups(index),
    id: `placement-${index}`,
    locked: false,
    periodId:
      periodId.get(String(card.period)) ?? idOf('period', String(card.period)),
    requirementId: requirementIdByCard[index] ?? null,
    subjectId: cardSubject(index),
    teacherIds: cardTeachers(index),
    weekDefinitionId: cardWeek(index),
  }));

  const model: ModelInput = {
    classroomTypes: [],
    classrooms,
    cohorts,
    constraints: [],
    days,
    divisions,
    groups,
    periods,
    placements,
    requirements,
    subjects,
    teachers,
    timeOff: [],
    weeks: WEEKS,
  };

  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify({ model }), 'utf8');

  process.stdout.write(
    `${JSON.stringify({
      path: output,
      placements: model.placements.length,
      requirements: model.requirements.length,
    })}\n`
  );
}

await main();
