/**
 * One-off bootstrap for the timetable v0.
 *
 *   bun run db:timetable-bootstrap -- --database-xml=<file> --dry-run
 *
 * Derives the canonical weeks, merges the legacy building and rooms, fills the
 * cohort year, builds divisions and lesson requirements from the existing
 * cards, and archives everything but the published timetable. Every step is a
 * transaction and is idempotent by its natural key; `--dry-run` rolls each one
 * back after collecting its counts.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

import { deriveDivisionLabel } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import {
  and,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  notInArray,
  sql,
} from 'drizzle-orm';

import { db } from '@/database';
import { building, classroom } from '@/modules/campus/schema';
import {
  type AscDatabase,
  canonicalRoomShort,
  parseAscFile,
  roomCode,
} from '@/modules/timetable/asc';
import {
  deriveRequirements,
  type RequirementCard,
  requirementKey,
} from '@/modules/timetable/asc/requirements';
import {
  cohort,
  cohortGroup,
  cohortTimetableMtm,
  dayDefinition,
  division,
  lesson,
  lessonCohortMTM,
  lessonRequirement,
  movedLesson,
  period,
  subject,
  teacher,
  timeOff,
  timetable,
  timetableConstraint,
  weekDefinition,
} from '@/modules/timetable/schema';
import { configureLogger } from '@/utils/logger';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

type ClassroomRow = typeof classroom.$inferSelect;

type BootstrapReport = {
  archived: number;
  assertions: { detail?: string; name: string; ok: boolean }[];
  buildings: { deleted: number; merged: number };
  cohorts: { yearFilled: number };
  days: { kept: number; removed: string[] };
  divisions: {
    cohortsWithoutDivisions: string[];
    created: number;
    entireClassGroupsRemoved: number;
    groupsMoved: number;
  };
  qualifications: { matched: number; unmatched: string[] };
  requirements: {
    cardsDropped: number;
    cardsLinked: number;
    created: number;
    duplicatesDropped: number;
    longRuns: { requirementId: string; run: number }[];
    suspicious: { load: number; requirementId: string }[];
  };
  rooms: {
    capacitiesCleared: number;
    deleted: number;
    mapping: {
      legacyId: string;
      legacyName: string;
      targetId: null | string;
    }[];
    matched: number;
    promoted: number;
  };
  weeks: { canonical: number; deleted: number; repointed: number };
};

class Rollback {
  constructor(public readonly result: unknown) {}
}

type StepRunner = <T>(step: string, fn: (tx: Tx) => Promise<T>) => Promise<T>;

const logger = getLogger(['chronos', 'timetable', 'bootstrap']);

const CANONICAL_WEEKS = [
  { mask: '10' as const, name: 'A hét', short: 'A', weeks: ['A'] },
  { mask: '01' as const, name: 'B hét', short: 'B', weeks: ['B'] },
  { mask: '11' as const, name: 'Minden hét', short: 'M', weeks: ['A', 'B'] },
];
const CURRENT_YEAR = new Date().getFullYear();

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

function yearOf(validFrom: null | string): number {
  const year = validFrom ? Number.parseInt(validFrom.slice(0, 4), 10) : NaN;
  return Number.isFinite(year) ? year : CURRENT_YEAR;
}

const logStep = (step: string, details: Record<string, unknown>) => {
  logger.info('bootstrap step', { requestId: 'bootstrap', step, ...details });
};

async function runStep<T>(
  step: string,
  fn: (tx: Tx) => Promise<T>
): Promise<T> {
  try {
    return await db.transaction(fn);
  } catch (error) {
    logger.error('bootstrap step failed', {
      error,
      requestId: 'bootstrap',
      step,
    });
    throw error;
  }
}

/** Replace every id in `values` through `mapping`, dropping duplicates. */
function remap(values: readonly string[] | null, mapping: Map<string, string>) {
  if (!values) {
    return null;
  }
  const next = [...new Set(values.map((value) => mapping.get(value) ?? value))];
  return next.length === values.length && next.every((v, i) => v === values[i])
    ? null
    : next;
}

async function stepWeeks(tx: Tx) {
  const rows = await tx.select().from(weekDefinition);
  const canonicalIds = new Map<'01' | '10' | '11', string>();
  let repointed = 0;
  let deleted = 0;

  for (const canonical of CANONICAL_WEEKS) {
    const candidate =
      rows.find((row) => row.name === canonical.name) ??
      rows.find(
        (row) =>
          weekMask(row.weeks) === canonical.mask &&
          !canonicalIds.has(canonical.mask)
      );

    if (candidate) {
      canonicalIds.set(canonical.mask, candidate.id);
      await tx
        .update(weekDefinition)
        .set({
          name: canonical.name,
          short: canonical.short,
          weeks: [...canonical.weeks],
        })
        .where(eq(weekDefinition.id, candidate.id));
    } else {
      const [inserted] = await tx
        .insert(weekDefinition)
        .values({
          id: `week-${canonical.mask}`,
          name: canonical.name,
          short: canonical.short,
          weeks: [...canonical.weeks],
        })
        .returning({ id: weekDefinition.id });
      if (inserted) {
        canonicalIds.set(canonical.mask, inserted.id);
      }
    }
  }

  const extra = rows.filter(
    (row) => ![...canonicalIds.values()].includes(row.id)
  );

  for (const row of extra) {
    const target = canonicalIds.get(weekMask(row.weeks));
    if (!target) {
      continue;
    }

    await tx
      .update(lesson)
      .set({ weeksDefinitionId: target })
      .where(eq(lesson.weeksDefinitionId, row.id));
    await tx
      .update(lessonRequirement)
      .set({ weeksDefinitionId: target })
      .where(eq(lessonRequirement.weeksDefinitionId, row.id));
    await tx
      .update(timeOff)
      .set({ weekDefinitionId: target })
      .where(eq(timeOff.weekDefinitionId, row.id));
    await tx
      .update(timetableConstraint)
      .set({ weekDefinitionId: target })
      .where(eq(timetableConstraint.weekDefinitionId, row.id));

    await tx.delete(weekDefinition).where(eq(weekDefinition.id, row.id));
    repointed += 1;
    deleted += 1;
  }

  const canonical = await tx
    .select({ id: weekDefinition.id })
    .from(weekDefinition);
  const result = { canonical: canonical.length, deleted, repointed };
  logStep('weeks', result);
  return result;
}

async function stepBuildings(tx: Tx) {
  const rows = await tx.select().from(building);
  const source = rows.find((row) => row.name === 'A');
  const target = rows.find((row) => row.name === 'A épület');
  let merged = 0;
  let deleted = 0;

  if (source && target) {
    await tx
      .update(classroom)
      .set({ building_id: target.id })
      .where(eq(classroom.building_id, source.id));
    // The merged row may carry campus geometry; keep it on the surviving id.
    for (const table of [
      'navigator_corridor',
      'navigator_lift',
      'navigator_stair',
    ] as const) {
      await tx.execute(
        sql`UPDATE ${sql.identifier(table)} SET building_id = ${target.id} WHERE building_id = ${source.id}`
      );
    }
    await tx.delete(building).where(eq(building.id, source.id));
    merged = 1;
    deleted = 1;
  } else if (source) {
    await tx
      .update(building)
      .set({ name: 'A épület' })
      .where(eq(building.id, source.id));
    merged = 1;
  }

  const result = { deleted, merged };
  logStep('buildings', result);
  return result;
}

async function stepRooms(tx: Tx) {
  const rows = await tx.select().from(classroom);
  const groups = new Map<string, ClassroomRow[]>();

  for (const row of rows) {
    const key = roomCode(row.short) || roomCode(row.name) || `id:${row.id}`;
    const group = groups.get(key);
    if (group) {
      group.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  const mapping = new Map<string, string>();
  const targetByLegacy = new Map<string, string>();

  for (const group of groups.values()) {
    const ranked = [...group].sort(
      (a, b) =>
        Number(b.mapped) - Number(a.mapped) ||
        Number(b.short.trim() !== '') - Number(a.short.trim() !== '') ||
        Number(b.capacity !== null) - Number(a.capacity !== null) ||
        a.id.localeCompare(b.id)
    );
    const target = ranked[0];
    if (!target) {
      continue;
    }
    for (const row of ranked) {
      targetByLegacy.set(row.id, target.id);
      if (row.id !== target.id) {
        mapping.set(row.id, target.id);
      }
    }
  }

  if (mapping.size > 0) {
    const fromIds = [...mapping.keys()];

    const cards = await tx
      .select({ classroomIds: lesson.classroomIds, id: lesson.id })
      .from(lesson);
    for (const card of cards) {
      const next = remap(card.classroomIds, mapping);
      if (next) {
        await tx
          .update(lesson)
          .set({ classroomIds: next })
          .where(eq(lesson.id, card.id));
      }
    }

    const cohorts = await tx
      .select({ classroomIds: cohort.classroomIds, id: cohort.id })
      .from(cohort);
    for (const row of cohorts) {
      const next = remap(row.classroomIds, mapping);
      if (next) {
        await tx
          .update(cohort)
          .set({ classroomIds: next })
          .where(eq(cohort.id, row.id));
      }
    }

    const requirements = await tx
      .select({
        allowedClassroomIds: lessonRequirement.allowedClassroomIds,
        id: lessonRequirement.id,
      })
      .from(lessonRequirement);
    for (const row of requirements) {
      const next = remap(row.allowedClassroomIds, mapping);
      if (next) {
        await tx
          .update(lessonRequirement)
          .set({ allowedClassroomIds: next })
          .where(eq(lessonRequirement.id, row.id));
      }
    }

    const moved = await tx
      .select({
        id: movedLesson.id,
        manualSourceRoomId: movedLesson.manualSourceRoomId,
        room: movedLesson.room,
      })
      .from(movedLesson);
    for (const row of moved) {
      const room = row.room ? (mapping.get(row.room) ?? row.room) : row.room;
      const manual = row.manualSourceRoomId
        ? (mapping.get(row.manualSourceRoomId) ?? row.manualSourceRoomId)
        : row.manualSourceRoomId;
      if (room !== row.room || manual !== row.manualSourceRoomId) {
        await tx
          .update(movedLesson)
          .set({ manualSourceRoomId: manual, room })
          .where(eq(movedLesson.id, row.id));
      }
    }

    for (const [from, to] of mapping) {
      await tx
        .update(timeOff)
        .set({ scopeId: to })
        .where(and(eq(timeOff.scope, 'room'), eq(timeOff.scopeId, from)));
    }

    await tx.delete(classroom).where(inArray(classroom.id, fromIds));
  }

  let promoted = 0;
  let capacitiesCleared = 0;
  for (const row of rows) {
    if (mapping.has(row.id)) {
      continue;
    }
    const short =
      row.short.trim() === '' ? canonicalRoomShort(row.name) : row.short;
    const capacity =
      row.capacity !== null && (row.capacity <= 0 || row.capacity > 200)
        ? null
        : row.capacity;
    const changedShort = short !== row.short;
    const changedCapacity = capacity !== row.capacity;
    if (changedShort) {
      promoted += 1;
    }
    if (changedCapacity) {
      capacitiesCleared += 1;
    }
    if (changedShort || changedCapacity) {
      await tx
        .update(classroom)
        .set({ capacity, short })
        .where(eq(classroom.id, row.id));
    }
  }

  const reportMapping = rows.map((row) => ({
    legacyId: row.id,
    legacyName: row.name,
    targetId: targetByLegacy.get(row.id) ?? null,
  }));

  const result = {
    capacitiesCleared,
    deleted: mapping.size,
    mapping: reportMapping,
    matched: mapping.size,
    promoted,
  };
  logStep('rooms', { ...result, mapping: reportMapping.length });
  return result;
}

async function stepDays(tx: Tx) {
  const rows = await tx.select().from(dayDefinition);
  // Old aSc imports also carried the special day definitions ("Bármely nap",
  // "Minden nap") as day columns. Real days have one numeric day index token.
  const pseudo = rows.filter((row) => {
    const token = row.days?.[0];
    return !(
      row.days?.length === 1 &&
      token !== undefined &&
      /^[1-9]\d*$/.test(token)
    );
  });
  if (pseudo.length === 0) {
    return { kept: rows.length, removed: [] };
  }
  const pseudoIds = pseudo.map((row) => row.id);
  const [lessons, pins, timeOffs, moved] = await Promise.all([
    tx
      .select({ id: lesson.id })
      .from(lesson)
      .where(inArray(lesson.dayDefinitionId, pseudoIds))
      .limit(1),
    tx
      .select({ id: lessonRequirement.id })
      .from(lessonRequirement)
      .where(inArray(lessonRequirement.pinnedDayId, pseudoIds))
      .limit(1),
    tx
      .select({ id: timeOff.id })
      .from(timeOff)
      .where(inArray(timeOff.dayDefinitionId, pseudoIds))
      .limit(1),
    tx
      .select({ id: movedLesson.id })
      .from(movedLesson)
      .where(inArray(movedLesson.startingDay, pseudoIds))
      .limit(1),
  ]);
  if (
    lessons.length > 0 ||
    pins.length > 0 ||
    timeOffs.length > 0 ||
    moved.length > 0
  ) {
    return { kept: rows.length, removed: [] };
  }
  const removed = pseudo.map((row) => row.name);
  await tx.delete(dayDefinition).where(inArray(dayDefinition.id, pseudoIds));
  logStep('days', { removed });
  return { kept: rows.length - pseudo.length, removed };
}

async function stepCohorts(tx: Tx, schoolYear: number, publishedId: string) {
  const referenced = await tx
    .selectDistinct({ id: lessonCohortMTM.cohortId })
    .from(lessonCohortMTM)
    .innerJoin(lesson, eq(lesson.id, lessonCohortMTM.lessonId))
    .where(eq(lesson.timetableId, publishedId));
  const cohortIds = referenced.map((row) => row.id);

  const updated = cohortIds.length
    ? await tx
        .update(cohort)
        .set({ schoolYear })
        .where(
          and(inArray(cohort.id, cohortIds), ne(cohort.schoolYear, schoolYear))
        )
        .returning({ id: cohort.id })
    : [];

  if (cohortIds.length > 0) {
    await tx
      .insert(cohortTimetableMtm)
      .values(
        cohortIds.map((cohortId) => ({ cohortId, timetableId: publishedId }))
      )
      .onConflictDoNothing();
  }

  const result = { yearFilled: updated.length };
  logStep('cohorts', { ...result, linked: cohortIds.length });
  return result;
}

async function stepDivisions(tx: Tx) {
  const groups = await tx.select().from(cohortGroup);
  const cohorts = await tx
    .select({ id: cohort.id, name: cohort.name })
    .from(cohort);
  const divisions = await tx.select().from(division);
  const byKey = new Map(
    divisions.map((row) => [`${row.cohortId}\u0000${row.name}`, row])
  );
  let created = 0;
  let groupsMoved = 0;

  const ensureDivision = async (cohortId: string, rawName: string) => {
    const name = rawName.trim() || '1. csoport';
    const key = `${cohortId}\u0000${name}`;
    const existing = byKey.get(key);
    if (existing) {
      return existing;
    }
    const [inserted] = await tx
      .insert(division)
      .values({ cohortId, name, order: byKey.size })
      .returning();
    if (!inserted) {
      throw new Error('inserted division was not returned');
    }
    created += 1;
    byKey.set(key, inserted);
    return inserted;
  };

  const entire = groups.filter((group) => group.entireClass);
  if (entire.length > 0) {
    const ids = new Set(entire.map((group) => group.id));
    const cards = await tx
      .select({ groupsIds: lesson.groupsIds, id: lesson.id })
      .from(lesson);
    for (const card of cards) {
      if (!card.groupsIds?.some((id) => ids.has(id))) {
        continue;
      }
      await tx
        .update(lesson)
        .set({ groupsIds: card.groupsIds.filter((id) => !ids.has(id)) })
        .where(eq(lesson.id, card.id));
    }
    const requirements = await tx
      .select({
        groupIds: lessonRequirement.groupIds,
        id: lessonRequirement.id,
      })
      .from(lessonRequirement);
    for (const requirement of requirements) {
      if (!requirement.groupIds.some((id) => ids.has(id))) {
        continue;
      }
      await tx
        .update(lessonRequirement)
        .set({ groupIds: requirement.groupIds.filter((id) => !ids.has(id)) })
        .where(eq(lessonRequirement.id, requirement.id));
    }
    await tx.delete(cohortGroup).where(inArray(cohortGroup.id, [...ids]));
  }

  for (const group of groups) {
    if (group.entireClass) {
      continue;
    }
    if (!group.cohortId) {
      continue;
    }
    const label =
      deriveDivisionLabel(group.name, false) ??
      group.divisionTag ??
      '1. csoport';
    const target = await ensureDivision(group.cohortId, label);
    if (group.divisionId !== target.id) {
      await tx
        .update(cohortGroup)
        .set({ divisionId: target.id })
        .where(eq(cohortGroup.id, group.id));
      groupsMoved += 1;
    }
  }

  // A class with no tag at all still needs one division for the editor.
  for (const row of cohorts) {
    const hasDivision = [...byKey.keys()].some((key) =>
      key.startsWith(`${row.id}\u0000`)
    );
    if (hasDivision) {
      continue;
    }
    await ensureDivision(row.id, '1. csoport');
  }

  const unassigned = await tx
    .select({ cohortId: cohortGroup.cohortId, id: cohortGroup.id })
    .from(cohortGroup)
    .where(
      and(isNull(cohortGroup.divisionId), isNotNull(cohortGroup.cohortId))
    );
  for (const group of unassigned) {
    if (!group.cohortId) {
      continue;
    }
    const target = await ensureDivision(group.cohortId, '1. csoport');
    await tx
      .update(cohortGroup)
      .set({ divisionId: target.id })
      .where(eq(cohortGroup.id, group.id));
    groupsMoved += 1;
  }

  const without = await tx
    .select({ id: cohort.id, name: cohort.name })
    .from(cohort)
    .where(
      notInArray(
        cohort.id,
        tx.select({ cohortId: division.cohortId }).from(division)
      )
    );

  const result = {
    cohortsWithoutDivisions: without.map((row) => row.name),
    created,
    entireClassGroupsRemoved: entire.length,
    groupsMoved,
  };
  logStep('divisions', result);
  return result;
}

async function stepRequirements(
  tx: Tx,
  publishedId: string,
  schoolYear: number,
  force: boolean
) {
  let existing = await tx
    .select()
    .from(lessonRequirement)
    .where(eq(lessonRequirement.schoolYear, schoolYear));
  // Always re-derive from the published cards so a partial earlier run repairs
  // itself; --force additionally drops the derived requirements.
  await tx
    .update(lesson)
    .set({ requirementId: null })
    .where(eq(lesson.timetableId, publishedId));

  if (force) {
    await tx
      .delete(lessonRequirement)
      .where(eq(lessonRequirement.schoolYear, schoolYear));
    existing = [];
  }

  // Cards with no subject are legacy placeholders: they carry no curriculum
  // and would collide with real lessons, so "dropped" means deleted here.
  const placeholders = await tx
    .delete(lesson)
    .where(and(eq(lesson.timetableId, publishedId), isNull(lesson.subjectId)))
    .returning({ id: lesson.id });

  const cards = await tx
    .select()
    .from(lesson)
    .where(
      and(eq(lesson.timetableId, publishedId), isNull(lesson.requirementId))
    );
  const links = await tx
    .select()
    .from(lessonCohortMTM)
    .where(
      inArray(
        lessonCohortMTM.lessonId,
        cards.length > 0 ? cards.map((card) => card.id) : ['']
      )
    );
  const cohortIdsByCard = new Map<string, string[]>();
  for (const link of links) {
    const list = cohortIdsByCard.get(link.lessonId);
    if (list) {
      list.push(link.cohortId);
    } else {
      cohortIdsByCard.set(link.lessonId, [link.cohortId]);
    }
  }

  const days = await tx.select().from(dayDefinition);
  const periods = await tx.select().from(period);
  const dayIndex = new Map(
    [...days]
      .sort((a, b) => Number(a.days?.[0] ?? 0) - Number(b.days?.[0] ?? 0))
      .map((row, index) => [row.id, index] as const)
  );
  const periodNumber = new Map(
    periods.map((row) => [row.id, row.period] as const)
  );

  const input: RequirementCard[] = [];
  let cardsDropped = placeholders.length;
  for (const card of cards) {
    const cohortIds = cohortIdsByCard.get(card.id) ?? [];
    if (!card.subjectId || cohortIds.length === 0) {
      cardsDropped += 1;
      continue;
    }
    input.push({
      classroomIds: card.classroomIds ?? [],
      cohortIds,
      dayIndex: dayIndex.get(card.dayDefinitionId) ?? 0,
      groupIds: card.groupsIds ?? [],
      id: card.id,
      periodNumber: periodNumber.get(card.periodId) ?? 0,
      schoolYear,
      subjectId: card.subjectId,
      teacherIds: card.teacherIds ?? [],
      weekDefinitionId: card.weeksDefinitionId,
    });
  }

  const derived = deriveRequirements(input);
  const keyToId = new Map<string, string>();
  for (const row of existing) {
    keyToId.set(
      requirementKey({ ...row, weekDefinitionId: row.weeksDefinitionId }),
      row.id
    );
  }

  let created = 0;
  let updated = 0;
  for (const row of derived.requirements) {
    const key = requirementKey(row);
    const id = keyToId.get(key);
    if (id) {
      await tx
        .update(lessonRequirement)
        .set({
          allowedClassroomIds: row.allowedClassroomIds,
          blockLengths: row.blockLengths,
          cohortIds: row.cohortIds,
          groupIds: row.groupIds,
          teacherIds: row.teacherIds,
        })
        .where(eq(lessonRequirement.id, id));
      updated += 1;
      continue;
    }
    const [inserted] = await tx
      .insert(lessonRequirement)
      .values({
        allowedClassroomIds: row.allowedClassroomIds,
        blockLengths: row.blockLengths,
        cohortIds: row.cohortIds,
        groupIds: row.groupIds,
        schoolYear: row.schoolYear,
        subjectId: row.subjectId,
        teacherIds: row.teacherIds,
        weeksDefinitionId: row.weekDefinitionId,
      })
      .returning();
    if (!inserted) {
      throw new Error('inserted requirement was not returned');
    }
    keyToId.set(key, inserted.id);
    created += 1;
  }

  let cardsLinked = 0;
  const byRequirement = new Map<string, string[]>();
  for (const row of derived.requirements) {
    const id = keyToId.get(requirementKey(row));
    if (!id) {
      continue;
    }
    const list = byRequirement.get(id) ?? [];
    list.push(...row.cardIds);
    byRequirement.set(id, list);
  }
  for (const [requirementId, ids] of byRequirement) {
    const linked = await tx
      .update(lesson)
      .set({ requirementId })
      .where(inArray(lesson.id, ids))
      .returning({ id: lesson.id });
    cardsLinked += linked.length;
  }

  const result = {
    cardsDropped,
    cardsLinked,
    created,
    duplicatesDropped: derived.duplicatesDropped,
    longRuns: derived.longRuns.flatMap((row) => {
      const id = keyToId.get(row.requirementId);
      return id ? [{ requirementId: id, run: row.run }] : [];
    }),
    suspicious: derived.suspicious.flatMap((row) => {
      const id = keyToId.get(row.requirementId);
      return id ? [{ load: row.load, requirementId: id }] : [];
    }),
  };
  logStep('requirements', {
    ...result,
    longRuns: result.longRuns.length,
    suspicious: result.suspicious.length,
    updated,
  });
  return result;
}

async function stepQualifications(tx: Tx, xml: AscDatabase | null) {
  if (!xml) {
    const result = { matched: 0, unmatched: [] as string[] };
    logStep('qualifications', result);
    return result;
  }

  const [cohorts, subjects, teachers] = await Promise.all([
    tx.select({ id: cohort.id, name: cohort.name }).from(cohort),
    tx.select({ id: subject.id, name: subject.name }).from(subject),
    tx
      .select({
        firstName: teacher.firstName,
        id: teacher.id,
        lastName: teacher.lastName,
      })
      .from(teacher),
  ]);
  const cohortByName = new Map(cohorts.map((row) => [row.name, row.id]));
  const subjectByName = new Map(subjects.map((row) => [row.name, row.id]));
  const teacherByName = new Map(
    teachers.map((row) => [`${row.firstName} ${row.lastName}`, row.id])
  );
  const classById = new Map(xml.classes.map((row) => [row.id, row.name]));
  const subjectById = new Map(xml.subjects.map((row) => [row.id, row.name]));
  const teacherById = new Map(xml.teachers.map((row) => [row.id, row.name]));

  const unmatched: string[] = [];
  let matched = 0;
  for (const row of xml.teacherSubjects) {
    const cohortName = classById.get(row.classId);
    const subjectName = subjectById.get(row.subjectId);
    const teacherName = teacherById.get(row.teacherId);
    if (
      cohortName === undefined ||
      subjectName === undefined ||
      teacherName === undefined ||
      !cohortByName.has(cohortName) ||
      !subjectByName.has(subjectName) ||
      !teacherByName.has(teacherName)
    ) {
      unmatched.push(`${row.teacherId}/${row.subjectId}/${row.classId}`);
      continue;
    }
    matched += 1;
  }

  // Report-only in v0: the qualification check is soft and nothing is stored.
  logger.warning('qualifications are report-only in v0', {
    matched,
    requestId: 'bootstrap',
    unmatched: unmatched.length,
  });
  const result = { matched, unmatched };
  logStep('qualifications', result);
  return result;
}

async function stepArchive(tx: Tx, publishedId: string) {
  const archived = await tx
    .update(timetable)
    .set({ status: 'archived' })
    .where(and(ne(timetable.id, publishedId), ne(timetable.status, 'archived')))
    .returning({ id: timetable.id });

  const result = { archived: archived.length };
  logStep('archive', result);
  return result;
}

async function assertAndReport(
  tx: Tx,
  publishedId: string,
  schoolYear: number
): Promise<{ detail?: string; name: string; ok: boolean }[]> {
  const assertions: { detail?: string; name: string; ok: boolean }[] = [];

  const published = await tx
    .select({ id: timetable.id })
    .from(timetable)
    .where(eq(timetable.status, 'published'));
  assertions.push({
    detail: `${published.length} published`,
    name: 'one published timetable',
    ok: published.length === 1 && published[0]?.id === publishedId,
  });

  const weeks = await tx.select({ id: weekDefinition.id }).from(weekDefinition);
  assertions.push({
    detail: `${weeks.length} week definitions`,
    name: 'three canonical weeks',
    ok: weeks.length === 3,
  });

  const cohorts = await tx.select({ id: cohort.id }).from(cohort);
  const divisions = await tx
    .select({ cohortId: division.cohortId })
    .from(division);
  const withDivision = new Set(divisions.map((row) => row.cohortId));
  const without = cohorts.filter((row) => !withDivision.has(row.id));
  assertions.push({
    detail:
      without.length > 0 ? without.map((row) => row.id).join(', ') : undefined,
    name: 'every cohort has a division',
    ok: without.length === 0,
  });

  const links = await tx
    .select({ cohortId: cohortTimetableMtm.cohortId })
    .from(cohortTimetableMtm)
    .where(eq(cohortTimetableMtm.timetableId, publishedId));
  const linked = new Set(links.map((row) => row.cohortId));
  // A cohort on another timetable (a draft or an archived year) legitimately
  // has no row here; only the published timetable's own cohorts must be linked.
  const publishedCohorts = await tx
    .selectDistinct({ cohortId: lessonCohortMTM.cohortId })
    .from(lessonCohortMTM)
    .innerJoin(lesson, eq(lesson.id, lessonCohortMTM.lessonId))
    .where(eq(lesson.timetableId, publishedId));
  const notLinked = publishedCohorts
    .map((row) => row.cohortId)
    .filter((id) => !linked.has(id));
  assertions.push({
    detail: notLinked.length > 0 ? notLinked.join(', ') : undefined,
    name: 'every cohort in the published timetable is linked',
    ok: notLinked.length === 0,
  });

  const cards = await tx
    .select({ requirementId: lesson.requirementId })
    .from(lesson)
    .where(
      and(eq(lesson.timetableId, publishedId), isNotNull(lesson.requirementId))
    );
  const requirements = await tx
    .select()
    .from(lessonRequirement)
    .where(eq(lessonRequirement.schoolYear, schoolYear));
  const requirementIds = new Set(requirements.map((row) => row.id));
  const danglingCards = cards.filter(
    (card) =>
      card.requirementId !== null && !requirementIds.has(card.requirementId)
  );
  assertions.push({
    detail: `${danglingCards.length} cards`,
    name: 'zero dangling requirement ids',
    ok: danglingCards.length === 0,
  });

  const subjects = new Set(
    (await tx.select({ id: subject.id }).from(subject)).map((row) => row.id)
  );
  const teachers = new Set(
    (await tx.select({ id: teacher.id }).from(teacher)).map((row) => row.id)
  );
  const cohortIds = new Set(cohorts.map((row) => row.id));
  const weeksIds = new Set(weeks.map((row) => row.id));
  const broken = requirements.filter(
    (row) =>
      !subjects.has(row.subjectId) ||
      !weeksIds.has(row.weeksDefinitionId) ||
      row.cohortIds.some((id) => !cohortIds.has(id)) ||
      row.teacherIds.some((id) => !teachers.has(id)) ||
      row.blockLengths.length === 0
  );
  assertions.push({
    detail:
      broken.length > 0 ? broken.map((row) => row.id).join(', ') : undefined,
    name: 'requirements reference existing rows',
    ok: broken.length === 0,
  });

  const keys = new Set(
    requirements.map((row) =>
      requirementKey({ ...row, weekDefinitionId: row.weeksDefinitionId })
    )
  );
  assertions.push({
    detail: `${requirements.length} rows, ${keys.size} keys`,
    name: 'no duplicate requirement natural keys',
    ok: keys.size === requirements.length,
  });

  logStep('assertions', {
    failed: assertions.filter((row) => !row.ok).map((row) => row.name),
  });
  return assertions;
}

async function main() {
  await configureLogger('chronos');

  let options: {
    'database-xml'?: string;
    'dry-run'?: boolean;
    force?: boolean;
  };
  try {
    const parsed = parseArgs({
      allowPositionals: false,
      args: process.argv.slice(2),
      options: {
        'database-xml': { type: 'string' },
        'dry-run': { type: 'boolean' },
        force: { type: 'boolean' },
      },
      strict: true,
    });
    options = parsed.values;
  } catch (error) {
    logger.error('invalid flags', { error, requestId: 'bootstrap' });
    logger.error(
      'Usage: bun run db:timetable-bootstrap -- [--database-xml=<file>] [--dry-run] [--force]',
      { requestId: 'bootstrap' }
    );
    process.exit(2);
  }

  const dryRun = options['dry-run'] === true;
  const force = options.force === true;

  let xml: AscDatabase | null = null;
  if (options['database-xml']) {
    try {
      xml = await parseAscFile(options['database-xml']);
    } catch (error) {
      logger.error('could not read the database XML', {
        error,
        file: options['database-xml'],
        requestId: 'bootstrap',
      });
      process.exit(1);
    }
  }

  const publishedRows = await db
    .select()
    .from(timetable)
    .where(eq(timetable.status, 'published'))
    .limit(1);
  let published = publishedRows[0];
  if (!published) {
    const newest = await db
      .select()
      .from(timetable)
      .orderBy(desc(timetable.validFrom), desc(timetable.createdAt))
      .limit(1);
    published = newest[0];
    if (!published) {
      logger.error('no timetable to publish or derive from', {
        requestId: 'bootstrap',
      });
      process.exit(2);
    }
    logger.warning('no published timetable; using the newest by valid_from', {
      id: published.id,
      requestId: 'bootstrap',
    });
  }

  const publishedId = published.id;
  const schoolYear = yearOf(published.validFrom);
  const needsPublish = publishedRows.length === 0;

  const pipeline = async (run: StepRunner) => {
    if (needsPublish) {
      await run('publish-newest', async (tx) => {
        await tx
          .update(timetable)
          .set({ status: 'published' })
          .where(eq(timetable.id, publishedId));
        logStep('publish-newest', { id: publishedId });
      });
    }

    const weeks = await run('weeks', stepWeeks);
    const days = await run('days', stepDays);
    const buildings = await run('buildings', stepBuildings);
    const rooms = await run('rooms', stepRooms);
    const cohorts = await run('cohorts', (tx) =>
      stepCohorts(tx, schoolYear, publishedId)
    );
    const divisions = await run('divisions', stepDivisions);
    const requirements = await run('requirements', (tx) =>
      stepRequirements(tx, publishedId, schoolYear, force)
    );
    const qualifications = await run('qualifications', (tx) =>
      stepQualifications(tx, xml)
    );
    const archived = await run('archive', (tx) => stepArchive(tx, publishedId));
    const assertions = await run('assertions', (tx) =>
      assertAndReport(tx, publishedId, schoolYear)
    );

    return {
      archived: archived.archived,
      assertions,
      buildings,
      cohorts,
      days,
      divisions,
      qualifications,
      requirements,
      rooms,
      weeks,
    } satisfies BootstrapReport;
  };

  let report: BootstrapReport;
  if (dryRun) {
    let dryReport: BootstrapReport | undefined;
    try {
      await db.transaction(async (tx) => {
        dryReport = await pipeline((_step, fn) => fn(tx));
        throw new Rollback(dryReport);
      });
    } catch (error) {
      if (error instanceof Rollback) {
        dryReport = error.result as BootstrapReport;
      } else {
        logger.error('bootstrap dry run failed', {
          error,
          requestId: 'bootstrap',
        });
        throw error;
      }
    }
    if (!dryReport) {
      throw new Error('dry run returned no report');
    }
    report = dryReport;
  } else {
    report = await pipeline(runStep);
  }

  const assertions = report.assertions;
  const json = JSON.stringify(report, null, 2);
  process.stdout.write(`${json}\n`);

  if (!dryRun) {
    const reportPath = join(
      import.meta.dir,
      '../../../../../tmp/timetable-bootstrap-report.json'
    );
    await mkdir(join(import.meta.dir, '../../../../../tmp'), {
      recursive: true,
    });
    await writeFile(reportPath, `${json}\n`, 'utf8');
    logger.info('bootstrap report written', {
      path: reportPath,
      requestId: 'bootstrap',
    });
  }

  if (assertions.some((assertion) => !assertion.ok)) {
    logger.error('bootstrap assertions failed', {
      failed: assertions
        .filter((assertion) => !assertion.ok)
        .map((assertion) => assertion.name),
      requestId: 'bootstrap',
    });
    process.exit(1);
  }

  logger.info('bootstrap complete', { requestId: 'bootstrap', dryRun });
}

await main();
