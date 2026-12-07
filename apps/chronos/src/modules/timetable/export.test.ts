import { describe, expect, test } from 'bun:test';

import ExcelJS from 'exceljs';

import { deriveRequirements } from './asc';
import {
  buildAscXml,
  buildKretaFile,
  buildNameReport,
  type ExportSource,
  KRETA_HEADERS,
  type KretaNames,
  levenshtein,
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
    const { parseAsc } = await import('./asc');
    const source = base();
    const requirement = source.requirements[0];
    if (!requirement) {
      throw new Error('missing requirement fixture');
    }
    requirement.blockLengths = [2, 2, 1];
    source.placements = [
      placement('a', 'd1', 'p1'),
      placement('b', 'd1', 'p2'),
      placement('c', 'd2', 'p1'),
      placement('d', 'd2', 'p2'),
      placement('e', 'd3', 'p1'),
    ];

    const xml = buildAscXml(source);
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);

    const parsed = parseAsc(xml);
    expect(parsed.cards).toHaveLength(5);
    expect(parsed.lessons).toHaveLength(2);
    expect(parsed.lessons.map((row) => row.periodsPerCard).sort()).toEqual([
      1, 2,
    ]);
    expect(parsed.lessons.map((row) => row.periodsPerWeek).sort()).toEqual([
      1, 4,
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

    for (const original of source.placements) {
      const dayIndex = source.days.findIndex(
        (row) => row.id === original.dayDefinitionId
      );
      const periodNumber = source.periods.find(
        (row) => row.id === original.periodId
      )?.period;
      expect(
        cards.some(
          (card) =>
            card.dayIndex === dayIndex &&
            card.periodNumber === periodNumber &&
            card.subjectId === original.subjectId &&
            card.cohortIds.join(',') === original.cohortIds.join(',') &&
            card.teacherIds.join(',') === original.teacherIds.join(',')
        )
      ).toBe(true);
    }

    const derived = deriveRequirements(cards);
    expect(derived.requirements).toHaveLength(1);
    expect(derived.requirements[0]).toMatchObject({
      allowedClassroomIds: ['r1'],
      blockLengths: [2, 2, 1],
      cohortIds: ['c1'],
      groupIds: [],
      subjectId: 's1',
      teacherIds: ['t1'],
      weekDefinitionId: 'w1',
    });
  });
});

describe('name conformance report', () => {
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
