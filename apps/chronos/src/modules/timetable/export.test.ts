import { describe, expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import ExcelJS from 'exceljs';

import { deriveRequirements, parseAsc } from './asc';
import {
  buildAscXml,
  buildKretaFile,
  buildNameReport,
  type ExportSource,
  KRETA_HEADERS,
  type KretaNames,
  levenshtein,
  loadKretaNames,
  normalizeKretaName,
} from './export';

const REQ = '00000000-0000-4000-8000-0000000000d1';
const DIVISION = '00000000-0000-4000-8000-0000000000e1';

const base = (): ExportSource => ({
  classrooms: [
    {
      building_id: 'b1',
      capacity: 30,
      id: 'r1',
      name: '101',
      short: '101',
      type_id: null,
    },
  ],
  cohorts: [
    {
      classroomIds: [],
      id: 'c1',
      name: '9.A',
      schoolYear: 2026,
      short: '9A',
    },
  ],
  days: [
    { id: 'd1', index: 0, name: 'Hétfő', short: 'Hé' },
    { id: 'd2', index: 1, name: 'Kedd', short: 'Ke' },
    { id: 'd3', index: 2, name: 'Szerda', short: 'Sze' },
  ],
  divisions: [{ cohortId: 'c1', id: DIVISION, name: 'Bontás', order: 1 }],
  groups: [
    {
      cohortId: 'c1',
      divisionId: DIVISION,
      entireClass: false,
      id: 'g1',
      name: '1. csoport',
      order: 0,
      studentCount: 15,
    },
  ],
  periods: [
    { endTime: '08:45:00', id: 'p1', period: 1, startTime: '08:00:00' },
    { endTime: '09:45:00', id: 'p2', period: 2, startTime: '09:00:00' },
    { endTime: '10:45:00', id: 'p3', period: 3, startTime: '10:00:00' },
  ],
  placements: [],
  requirements: [
    {
      allowedClassroomIds: ['r1'],
      blockLengths: [1],
      cohortIds: ['c1'],
      createdAt: new Date('2026-01-01T00:00:00Z'),
      groupIds: [],
      id: REQ,
      minCapacity: null,
      notes: null,
      pinnedDayId: null,
      pinnedPeriodId: null,
      priority: 5,
      requiredRoomTypeId: null,
      schoolYear: 2026,
      subjectId: 's1',
      teacherIds: ['t1'],
      updatedAt: new Date('2026-01-01T00:00:00Z'),
      weekDefinitionId: 'w1',
    },
  ],
  subjects: [{ id: 's1', name: 'Matematika', short: 'Mat' }],
  teachers: [
    {
      color: null,
      email: 't1@example.test',
      firstName: 'Tanár',
      id: 't1',
      lastName: 'Egy',
      short: 'T1',
    },
    {
      color: null,
      email: 't2@example.test',
      firstName: 'Tanár',
      id: 't2',
      lastName: 'Kettő',
      short: 'T2',
    },
  ],
  weeks: [
    { id: 'w1', mask: '11', name: 'Minden hét', short: 'M' },
    { id: 'w2', mask: '10', name: 'A hét', short: 'A' },
    { id: 'w3', mask: '01', name: 'B hét', short: 'B' },
  ],
});

const placement = (
  id: string,
  dayDefinitionId: string,
  periodId: string,
  overrides: Partial<ExportSource['placements'][number]> = {}
): ExportSource['placements'][number] => ({
  classroomIds: ['r1'],
  cohortIds: ['c1'],
  dayDefinitionId,
  groupIds: [],
  id,
  locked: false,
  periodId,
  requirementId: REQ,
  subjectId: 's1',
  teacherIds: ['t1'],
  weekDefinitionId: 'w1',
  ...overrides,
});

/** A small 2012 export: two block lengths, a second week, group and room. */
const ASC_FIXTURE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<timetable>
  <daysdefs>
    <daysdef id="d1" name="Hétfő" short="Hé" days="100"/>
    <daysdef id="d2" name="Kedd" short="Ke" days="010"/>
    <daysdef id="d3" name="Szerda" short="Sze" days="001"/>
  </daysdefs>
  <periods>
    <period period="1" starttime="08:00:00" endtime="08:45:00"/>
    <period period="2" starttime="09:00:00" endtime="09:45:00"/>
    <period period="3" starttime="10:00:00" endtime="10:45:00"/>
  </periods>
  <weeksdefs>
    <weeksdef id="w1" name="Minden hét" short="M" weeks="11"/>
    <weeksdef id="w2" name="A hét" short="A" weeks="10"/>
  </weeksdefs>
  <termsdefs><termsdef id="Y" name="Egész év" short="YR" terms="1"/></termsdefs>
  <subjects><subject id="s1" name="Matematika" short="Mat"/></subjects>
  <teachers>
    <teacher id="t1" firstname="Egy" lastname="Tanár" name="Tanár Egy" short="T1" email="t1@example.test"/>
    <teacher id="t2" firstname="Kettő" lastname="Tanár" name="Tanár Kettő" short="T2" email="t2@example.test"/>
  </teachers>
  <classes><class id="c1" name="9.A" short="9A" teacherid="t1"/></classes>
  <groups><group id="g1" name="1. csoport" classid="c1" divisiontag="1" entireclass="0" studentcount="15"/></groups>
  <classrooms>
    <classroom id="r1" name="101" short="101" capacity="30"/>
    <classroom id="r2" name="102" short="102" capacity="20"/>
  </classrooms>
  <lessons>
    <lesson id="L2" subjectid="s1" classids="c1" groupids="g1" teacherids="t1" classroomids="r1" periodspercard="2" periodsperweek="4" weeksdefid="w1" termsdefid="Y"/>
    <lesson id="L1" subjectid="s1" classids="c1" groupids="g1" teacherids="t1" classroomids="r1" periodspercard="1" periodsperweek="1" weeksdefid="w1" termsdefid="Y"/>
    <lesson id="L3" subjectid="s1" classids="c1" teacherids="t1" classroomids="r2" periodspercard="1" periodsperweek="1" weeksdefid="w2" termsdefid="Y"/>
  </lessons>
  <cards>
    <card lessonid="L2" days="100" period="1" weeks="11" classroomids="r1" terms="1"/>
    <card lessonid="L2" days="100" period="2" weeks="11" classroomids="r1" terms="1"/>
    <card lessonid="L2" days="010" period="1" weeks="11" classroomids="r1" terms="1"/>
    <card lessonid="L2" days="010" period="2" weeks="11" classroomids="r1" terms="1"/>
    <card lessonid="L1" days="001" period="1" weeks="11" classroomids="r1" terms="1"/>
    <card lessonid="L3" days="001" period="2" weeks="10" classroomids="r2" terms="1"/>
  </cards>
</timetable>`;

/** The export source the fixture describes, built through the moved parser. */
const sourceFromAsc = (data: ReturnType<typeof parseAsc>): ExportSource => {
  const dayIds = data.days.map((_, index) => `d${index + 1}`);
  const periodIds = new Map(
    data.periods.map((row) => [row.period, `p${row.period}`])
  );
  const weekIds = new Map(data.weeks.map((row) => [row.weeks, row.id]));
  const divisionTags = [
    ...new Set(
      data.groups
        .map((row) => row.divisionTag)
        .filter((tag): tag is string => tag !== null)
    ),
  ];
  const divisions = divisionTags.map((tag) => ({
    cohortId: 'c1',
    id: `div-${tag}`,
    name: `Bontás ${tag}`,
    order: Number(tag),
  }));

  const requirements: ExportSource['requirements'] = [];
  const requirementByKey = new Map<string, (typeof requirements)[number]>();
  const requirementByLesson = new Map<string, string>();
  for (const lesson of data.lessons) {
    const key = JSON.stringify([
      lesson.subjectId,
      lesson.weeksDefinitionId,
      [...lesson.classIds].sort(),
      [...lesson.groupIds].sort(),
      [...lesson.teacherIds].sort(),
    ]);
    let requirement = requirementByKey.get(key);
    if (!requirement) {
      requirement = {
        allowedClassroomIds: [],
        blockLengths: [],
        cohortIds: lesson.classIds,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        groupIds: lesson.groupIds,
        id: `req-${requirements.length + 1}`,
        minCapacity: null,
        notes: null,
        pinnedDayId: null,
        pinnedPeriodId: null,
        priority: 5,
        requiredRoomTypeId: null,
        schoolYear: 2026,
        subjectId: lesson.subjectId ?? '',
        teacherIds: lesson.teacherIds,
        updatedAt: new Date('2026-01-01T00:00:00Z'),
        weekDefinitionId: lesson.weeksDefinitionId ?? '',
      };
      requirements.push(requirement);
      requirementByKey.set(key, requirement);
    }
    const length = lesson.periodsPerCard ?? 1;
    const blocks = Math.max(1, lesson.periodsPerWeek / length);
    for (let index = 0; index < blocks; index++) {
      requirement.blockLengths.push(length);
    }
    for (const roomId of lesson.classroomIds) {
      if (!requirement.allowedClassroomIds.includes(roomId)) {
        requirement.allowedClassroomIds.push(roomId);
      }
    }
    requirementByLesson.set(lesson.id, requirement.id);
  }

  return {
    classrooms: data.classrooms.map((row) => ({
      building_id: row.buildingId ?? 'b1',
      capacity: row.capacity ?? 0,
      id: row.id,
      name: row.name,
      short: row.short,
      type_id: null,
    })),
    cohorts: data.classes.map((row) => ({
      classroomIds: [],
      id: row.id,
      name: row.name,
      schoolYear: 2026,
      short: row.short,
    })),
    days: data.days.map((row, index) => ({
      id: dayIds[index] ?? `d${index + 1}`,
      index,
      name: row.name,
      short: row.short,
    })),
    divisions,
    groups: data.groups.map((row, index) => ({
      cohortId: row.classId ?? '',
      divisionId: row.divisionTag ? `div-${row.divisionTag}` : null,
      entireClass: row.entireClass,
      id: row.id,
      name: row.name,
      order: index,
      studentCount: row.studentCount,
    })),
    periods: data.periods.map((row) => ({
      endTime: row.endTime,
      id: periodIds.get(row.period) ?? `p${row.period}`,
      period: row.period,
      startTime: row.startTime,
    })),
    placements: data.cards.map((card, index) => {
      const dayIndex = card.days ? card.days.indexOf('1') : card.day - 1;
      return {
        classroomIds: card.classroomIds,
        cohortIds: card.classIds,
        dayDefinitionId: dayIds[dayIndex] ?? dayIds[0] ?? '',
        groupIds: card.groupIds,
        id: `card-${index}`,
        locked: false,
        periodId: periodIds.get(card.period) ?? `p${card.period}`,
        requirementId: requirementByLesson.get(card.lessonId) ?? null,
        subjectId: card.subjectId ?? '',
        teacherIds: card.teacherIds,
        weekDefinitionId: weekIds.get(card.weeks ?? '') ?? '',
      };
    }),
    requirements,
    subjects: data.subjects,
    teachers: data.teachers.map((row) => ({
      color: row.color,
      email: row.email,
      firstName: row.firstName,
      id: row.id,
      lastName: row.lastName,
      short: row.short,
    })),
    weeks: data.weeks.map((row) => ({
      id: row.id,
      mask: row.weeks as ExportSource['weeks'][number]['mask'],
      name: row.name,
      short: row.short,
    })),
  };
};

describe('KRÉTA xlsx export', () => {
  test('opens, carries the eight headers and one row per class × group × teacher × card', async () => {
    const source = base();
    source.placements = [
      placement('a', 'd1', 'p1', {
        groupIds: ['g1'],
        teacherIds: ['t1', 't2'],
      }),
      placement('b', 'd2', 'p2', { teacherIds: ['t1'] }),
    ];

    const file = await buildKretaFile(source, '2025/2026 Órarend');
    expect(file.name).toMatch(
      /^orarend-20252026-órarend-\d{4}-\d{2}-\d{2}\.xlsx$/
    );
    expect(file.type).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const sheet = workbook.getWorksheet('Órarend');
    expect(sheet).toBeDefined();
    if (!sheet) {
      throw new Error('missing Órarend sheet');
    }

    const header = sheet.getRow(1).values as unknown[];
    expect(header.slice(1)).toEqual([...KRETA_HEADERS]);

    // Two teachers on the grouped card, one teacher on the whole-class card.
    expect(sheet.rowCount).toBe(4);
    expect((sheet.getRow(2).values as unknown[]).slice(1)).toEqual([
      'Minden héten',
      'Hétfő',
      '1',
      '9.A',
      '1. csoport',
      'Matematika',
      'Tanár Egy',
      '101',
    ]);
    expect((sheet.getRow(4).values as unknown[]).slice(1)).toEqual([
      'Minden héten',
      'Kedd',
      '2',
      '9.A',
      '',
      'Matematika',
      'Tanár Egy',
      '101',
    ]);
  });
});

describe('aSc 2012 XML export', () => {
  test('round-trips every card and the documented mixed-block split', async () => {
    const source = sourceFromAsc(parseAsc(ASC_FIXTURE_XML));

    const xml = buildAscXml(source);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);

    const parsed = parseAsc(xml);
    expect(parsed.cards).toHaveLength(6);
    expect(parsed.lessons).toHaveLength(3);
    expect(parsed.lessons.map((row) => row.periodsPerCard).sort()).toEqual([
      1, 1, 2,
    ]);
    expect(parsed.lessons.map((row) => row.periodsPerWeek).sort()).toEqual([
      1, 1, 4,
    ]);

    const weekIdByMask = new Map<string, string>(
      source.weeks.map((row) => [row.mask, row.id])
    );
    const cards = parsed.cards.map((card, index) => ({
      classroomIds: card.classroomIds,
      cohortIds: card.classIds,
      dayIndex: card.days ? card.days.indexOf('1') : card.day - 1,
      groupIds: card.groupIds,
      id: `card-${index}`,
      periodNumber: card.period,
      schoolYear: 2026,
      subjectId: card.subjectId ?? '',
      teacherIds: card.teacherIds,
      weekDefinitionId: weekIdByMask.get(card.weeks ?? '') ?? '',
    }));

    const sorted = (values: string[]) => [...values].sort();
    const remaining = [...cards];
    for (const original of source.placements) {
      const dayIndex = source.days.findIndex(
        (row) => row.id === original.dayDefinitionId
      );
      const periodNumber = source.periods.find(
        (row) => row.id === original.periodId
      )?.period;
      const matchIndex = remaining.findIndex(
        (card) =>
          card.dayIndex === dayIndex &&
          card.periodNumber === periodNumber &&
          card.subjectId === original.subjectId &&
          card.weekDefinitionId === original.weekDefinitionId &&
          sorted(card.cohortIds).join(',') ===
            sorted(original.cohortIds).join(',') &&
          sorted(card.groupIds).join(',') ===
            sorted(original.groupIds).join(',') &&
          sorted(card.classroomIds).join(',') ===
            sorted(original.classroomIds).join(',') &&
          sorted(card.teacherIds).join(',') ===
            sorted(original.teacherIds).join(',')
      );
      expect(matchIndex).toBeGreaterThanOrEqual(0);
      remaining.splice(matchIndex, 1);
    }
    expect(remaining).toHaveLength(0);

    // `<teacher>` carries the surname in `firstname` and given names in
    // `lastname`; `name` is the display order.
    expect(
      parsed.teachers.map((row) => [row.firstName, row.lastName, row.name])
    ).toEqual([
      ['Tanár', 'Egy', 'Tanár Egy'],
      ['Tanár', 'Kettő', 'Tanár Kettő'],
    ]);

    const derived = deriveRequirements(cards);
    expect(derived.requirements).toHaveLength(2);
    expect(
      derived.requirements.find((row) => row.weekDefinitionId === 'w1')
    ).toMatchObject({
      allowedClassroomIds: ['r1'],
      blockLengths: [2, 2, 1],
      cohortIds: ['c1'],
      groupIds: ['g1'],
      subjectId: 's1',
      teacherIds: ['t1'],
      weekDefinitionId: 'w1',
    });
    expect(
      derived.requirements.find((row) => row.weekDefinitionId === 'w2')
    ).toMatchObject({
      allowedClassroomIds: ['r2'],
      blockLengths: [1],
      weekDefinitionId: 'w2',
    });
  });
});

describe('aSc export block boundaries', () => {
  test('a double period touching its single block keeps two lessons', () => {
    const source = base();
    const first = source.requirements[0];
    if (!first) {
      throw new Error('base source has no requirement');
    }
    source.requirements = [{ ...first, blockLengths: [2, 1] }];
    source.placements = [
      placement('c1', 'd1', 'p1'),
      placement('c2', 'd1', 'p2'),
      placement('c3', 'd1', 'p3'),
    ];

    const parsed = parseAsc(buildAscXml(source));
    const lessonByCard = new Map(
      parsed.lessons.map((lesson) => [lesson.id, lesson.periodsPerCard])
    );
    const lengths = parsed.cards.map(
      (card) => lessonByCard.get(card.lessonId) ?? 0
    );

    expect(lengths).toEqual([2, 2, 1]);
  });
});

describe('name conformance report', () => {
  test('loads the dictionary from the configured path', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'filc-kreta-names-'));
    const path = join(dir, 'kreta-names.json');
    try {
      await writeFile(
        path,
        JSON.stringify({ teachers: ['Tanár Egy'], rooms: ['101'] })
      );
      await expect(loadKretaNames(path)).resolves.toEqual({
        classes: [],
        groups: [],
        rooms: ['101'],
        subjects: [],
        teachers: ['Tanár Egy'],
      });
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });

  test('answers CONFLICT when the dictionary is missing', async () => {
    await expect(
      loadKretaNames(join(tmpdir(), 'filc-missing-kreta-names.json'))
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      message: 'Add kreta-names.json',
    });
  });

  test('normalises, classifies, suggests and orders rows', () => {
    expect(normalizeKretaName('  Tanár   Egy ')).toBe('tanár egy');
    expect(levenshtein('kovács', 'kovacs')).toBe(1);

    const source = base();
    source.teachers = source.teachers.slice(0, 1);
    source.teachers.push({
      color: null,
      email: null,
      firstName: 'Kovács',
      id: 't3',
      lastName: 'Anna',
      short: 'KA',
    });
    const dictionaries: KretaNames = {
      classes: ['9.A', '9.A '],
      groups: [],
      rooms: ['101'],
      subjects: [],
      teachers: ['Tanár Egy', 'Kovacs Anna', 'Valaki Más'],
    };

    const rows = buildNameReport(source, dictionaries);

    expect(rows.map((row) => [row.kind, row.ourName, row.status])).toEqual([
      ['teachers', 'Kovács Anna', 'missing'],
      ['teachers', 'Tanár Egy', 'match'],
      ['classes', '9.A', 'ambiguous'],
      ['groups', '1. csoport', 'missing'],
      ['subjects', 'Matematika', 'missing'],
      ['rooms', '101', 'match'],
    ]);

    expect(rows[0]?.normalized).toBe('kovács anna');
    expect(rows[0]?.suggestion).toBe('Kovacs Anna');
    expect(rows[3]?.suggestion).toBeNull();
    expect(rows[1]?.suggestion).toBe('Tanár Egy');
  });
});
