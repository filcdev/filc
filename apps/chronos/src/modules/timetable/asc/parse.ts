/**
 * Parser for an aSc TimeTables XML export.
 *
 * Two shapes exist in the wild: the `database` export (the one the bootstrap
 * reads, with `<days>`, `<lessons>` and `<cards>` flat under `<timetable>`) and
 * the 2012 export (`<daysdefs>`, `<weeksdefs>`, …). Both name the same things,
 * so the reader accepts either wrapper and flattens it into one structure.
 */
import { readFile } from 'node:fs/promises';

import { XMLParser } from 'fast-xml-parser';

import type {
  AscCard,
  AscClass,
  AscClassroom,
  AscDatabase,
  AscDay,
  AscGroup,
  AscLesson,
  AscPeriod,
  AscSchedule,
  AscSubject,
  AscTeacher,
  AscTeacherSubject,
  AscTerm,
  AscWeek,
} from './types';

type Node = Record<string, unknown>;

const listTags = new Set([
  'building',
  'card',
  'class',
  'classroom',
  'day',
  'daysdef',
  'grade',
  'group',
  'lesson',
  'period',
  'student',
  'subject',
  'teacher',
  'TeacherSubjectClass',
  'TimeTableSchedule',
  'termdef',
  'weekdef',
]);

const parser = new XMLParser({
  attributeNamePrefix: '',
  ignoreAttributes: false,
  isArray: (name) => listTags.has(name),
  parseAttributeValue: false,
  trimValues: true,
});

const asArray = <T>(value: T | T[] | undefined): T[] => {
  if (value === undefined) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
};

const node = (value: unknown): Node =>
  value !== null && typeof value === 'object' ? (value as Node) : {};

const text = (value: unknown): string => {
  if (typeof value === 'string') {
    return value;
  }
  if (value === undefined) {
    return '';
  }
  return String(value);
};

const optionalText = (value: unknown): null | string => {
  const value_ = text(value).trim();
  return value_ === '' ? null : value_;
};

const integer = (value: unknown, fallback: number): number => {
  const parsed = Number.parseInt(text(value), 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const optionalInteger = (value: unknown): null | number => {
  const parsed = Number.parseInt(text(value), 10);
  return Number.isFinite(parsed) ? parsed : null;
};

const boolean = (value: unknown): boolean => {
  const normalized = text(value).trim().toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'yes';
};

/** aSc joins ids with commas; older exports use spaces. */
const ids = (value: unknown): string[] =>
  text(value)
    .split(/[\s,;]+/)
    .map((id) => id.trim())
    .filter((id) => id !== '' && id !== '*');

const splitName = (name: string): [string, string] => {
  const separator = name.indexOf(' ');
  if (separator < 0) {
    return [name, ''];
  }
  return [name.slice(0, separator), name.slice(separator + 1)];
};

const pick = (root: Node, ...keys: string[]): unknown => {
  for (const key of keys) {
    if (root[key] !== undefined) {
      return root[key];
    }
  }
  return undefined;
};

/** `rows(root, 'days', 'day')` reads every `<day>` under `<days>`. */
const rows = (root: Node, ...wrappers: string[]): Node[] =>
  wrappers.flatMap((wrapper) => {
    const parent = node(pick(root, wrapper));
    return Object.entries(parent)
      .filter(([, value]) => Array.isArray(value))
      .flatMap(([, value]) => asArray(value).map(node));
  });

/** A 2012 card or day names its day as a bitstring; the first set bit is the day. */
const dayFromMask = (mask: null | string): number => {
  const index = (mask ?? '').indexOf('1');
  return index < 0 ? 0 : index + 1;
};

function parseDays(root: Node): AscDay[] {
  return rows(root, 'days', 'daysdefs').map((row) => ({
    day:
      row.day !== undefined
        ? integer(row.day, 0)
        : dayFromMask(optionalText(row.days)),
    name: text(row.name),
    short: text(row.short),
  }));
}

function parsePeriods(root: Node): AscPeriod[] {
  return rows(root, 'periods').map((row) => ({
    endTime: text(row.endtime),
    period: integer(row.period, 0),
    startTime: text(row.starttime),
  }));
}

function parseWeeks(root: Node): AscWeek[] {
  return rows(root, 'weeksdefs').map((row) => ({
    days: text(row.days),
    id: text(row.id),
    name: text(row.name),
    short: text(row.short),
    weeks: text(row.weeks),
  }));
}

function parseTerms(root: Node): AscTerm[] {
  return rows(root, 'termsdefs').map((row) => ({
    id: text(row.id),
    name: text(row.name),
    short: text(row.short),
    terms: text(row.terms),
  }));
}

function parseSubjects(root: Node): AscSubject[] {
  return rows(root, 'subjects', 'subjectdefs').map((row) => ({
    id: text(row.id),
    name: text(row.name),
    short: text(row.short),
  }));
}

function parseTeachers(root: Node): AscTeacher[] {
  return rows(root, 'teachers').map((row) => {
    const name = text(row.name);
    const [surname, given] = splitName(name);

    return {
      color: optionalText(row.color),
      email: optionalText(row.email),
      firstName: text(row.lastname) || surname,
      gender: optionalText(row.gender),
      id: text(row.id),
      lastName: text(row.firstname) || given,
      name,
      short: text(row.short) || surname,
    };
  });
}

function parseClasses(root: Node): AscClass[] {
  return rows(root, 'classes').map((row) => ({
    id: text(row.id),
    name: text(row.name),
    short: text(row.short) || text(row.name),
    teacherId: optionalText(row.teacherid),
  }));
}

function parseGroups(root: Node): AscGroup[] {
  return rows(root, 'groups').map((row) => ({
    classId: optionalText(row.classid),
    divisionTag: optionalText(row.divisiontag),
    entireClass: boolean(row.entireclass),
    id: text(row.id),
    name: text(row.name),
    studentCount: integer(row.studentcount, 0),
  }));
}

function parseClassrooms(root: Node): AscClassroom[] {
  return rows(root, 'classrooms').map((row) => ({
    buildingId: optionalText(row.buildingid),
    capacity: optionalInteger(row.capacity),
    id: text(row.id),
    name: text(row.name),
    short: text(row.short),
  }));
}

function parseLessons(root: Node): AscLesson[] {
  return rows(root, 'lessons').map((row) => ({
    classIds: ids(row.classids),
    classroomIds: ids(row.classroomids),
    daysDefinitionId: optionalText(row.daysdefid),
    groupIds: ids(row.groupids),
    id: text(row.id),
    periodsPerCard: optionalInteger(row.periodspercard),
    periodsPerWeek: integer(row.periodsperweek, 0),
    subjectId: optionalText(row.subjectid),
    teacherIds: ids(row.teacherids ?? row.teacherid),
    termsDefinitionId: optionalText(row.termsdefid),
    weeksDefinitionId: optionalText(row.weeksdefid),
  }));
}

function parseCards(root: Node): AscCard[] {
  return rows(root, 'cards').map((row) => ({
    classIds: ids(row.classids),
    classroomIds: ids(row.classroomid ?? row.classroomids),
    day: integer(row.day, 0),
    days: optionalText(row.days),
    groupIds: ids(row.groupids),
    lessonId: text(row.lessonid),
    period: integer(row.period, 0),
    subjectId: optionalText(row.subjectid),
    teacherIds: ids(row.teacherid ?? row.teacherids),
    terms: optionalText(row.terms),
    weeks: optionalText(row.weeks),
  }));
}

/**
 * A 2012 `<card>` carries only `lessonid`; its classes, subject, teachers and
 * groups live in the lesson. The database export keeps them on the card.
 */
function resolveCards(
  cards: readonly AscCard[],
  lessons: readonly AscLesson[]
): AscCard[] {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  return cards.map((card) => {
    const lesson = card.lessonId ? byId.get(card.lessonId) : undefined;
    if (!lesson) {
      return card;
    }
    return {
      ...card,
      classIds: card.classIds.length > 0 ? card.classIds : lesson.classIds,
      day: card.day > 0 ? card.day : dayFromMask(card.days),
      groupIds: card.groupIds.length > 0 ? card.groupIds : lesson.groupIds,
      subjectId: card.subjectId ?? lesson.subjectId,
      teacherIds:
        card.teacherIds.length > 0 ? card.teacherIds : lesson.teacherIds,
    };
  });
}

function parseSchedules(root: Node): AscSchedule[] {
  return (
    rows(root, 'TimeTableSchedules')
      .map((row) => ({
        classIds: ids(row.ClassID),
        classroomIds: ids(row.SchoolRoomID),
        day: integer(row.DayID, 0),
        lengthId: optionalInteger(row.LengthID),
        optionalClassId: optionalText(row.OptionalClassID),
        period: integer(row.Period, 0),
        subjectId: optionalText(row.SubjectGradeID),
        teacherIds: ids(row.TeacherID),
      }))
      // `DayID` is empty on the curriculum rows for lessons that are not placed.
      .filter((row) => row.day > 0)
  );
}

const sortedUnion = (left: readonly string[], right: readonly string[]) =>
  [...new Set([...left, ...right])].sort();

/**
 * Rebuild cards from `<TimeTableSchedules>`. A co-taught lesson is one row per
 * teacher (and sometimes per room), so rows sharing the class set, subject and
 * day+period collapse into one card carrying the union of both.
 */
function cardsFromSchedules(schedules: readonly AscSchedule[]): AscCard[] {
  const cards = new Map<string, AscCard>();

  for (const schedule of schedules) {
    if (schedule.subjectId === null) {
      continue;
    }
    const classIds = [...new Set(schedule.classIds)].sort();
    const key = JSON.stringify([
      classIds,
      schedule.subjectId,
      schedule.day,
      schedule.period,
    ]);
    const existing = cards.get(key);
    if (existing) {
      existing.classroomIds = sortedUnion(
        existing.classroomIds,
        schedule.classroomIds
      );
      existing.teacherIds = sortedUnion(
        existing.teacherIds,
        schedule.teacherIds
      );
      continue;
    }
    cards.set(key, {
      classIds,
      classroomIds: sortedUnion([], schedule.classroomIds),
      day: schedule.day,
      days: null,
      groupIds: [],
      lessonId: '',
      period: schedule.period,
      subjectId: schedule.subjectId,
      teacherIds: sortedUnion([], schedule.teacherIds),
      terms: null,
      weeks: null,
    });
  }

  return [...cards.values()];
}

function parseTeacherSubjects(root: Node): AscTeacherSubject[] {
  return rows(root, 'TeacherSubjectClasses').map((row) => ({
    classId: text(row.ClassID),
    optionalClassId: optionalText(row.OptionalClassID),
    subjectId: text(row.SubjectGradeID),
    teacherId: text(row.TeacherID),
  }));
}

export function parseAsc(xml: string): AscDatabase {
  const parsed = node(parser.parse(xml));
  const root = node(parsed.timetable ?? parsed);
  const schedules = parseSchedules(root);
  const lessons = parseLessons(root);
  const cards = resolveCards(parseCards(root), lessons);

  return {
    cards:
      cards.length < schedules.length ? cardsFromSchedules(schedules) : cards,
    classes: parseClasses(root),
    classrooms: parseClassrooms(root),
    days: parseDays(root),
    groups: parseGroups(root),
    lessons,
    periods: parsePeriods(root),
    schedules,
    subjects: parseSubjects(root),
    teacherSubjects: parseTeacherSubjects(root),
    teachers: parseTeachers(root),
    terms: parseTerms(root),
    weeks: parseWeeks(root),
  };
}

/** Decode the prolog's encoding; aSc used windows-1250 for older exports. */
function decode(buffer: Buffer): string {
  const prolog = buffer.subarray(0, 200).toString('latin1');
  const encoding = /encoding="([^"]+)"/i.exec(prolog)?.[1] ?? 'utf-8';

  try {
    return new TextDecoder(
      encoding as ConstructorParameters<typeof TextDecoder>[0]
    ).decode(buffer);
  } catch {
    return buffer.toString('utf8');
  }
}

export async function parseAscFile(path: string): Promise<AscDatabase> {
  return parseAsc(decode(await readFile(path)));
}
