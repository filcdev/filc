/**
 * Load the committed full-week fixture into the local database as a draft.
 *
 *   CHRONOS_DATABASE_URL=... bun run db:seed:timetable
 *
 * Non-interactive, and idempotent by timetable name: a rerun replaces the draft
 * this script owns (and its requirements) and touches nothing else — users and
 * other timetables are left alone. This is the only way the local app gets a
 * timetable until a draft can be created from the UI.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { ModelInput } from '@filcdev/timetable';
import { getLogger } from '@logtape/logtape';
import { eq, inArray, or, sql } from 'drizzle-orm';

import { db, prepareDb } from '@/database/index';
import { building, classroom } from '@/modules/campus/schema';
import {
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
  timetable,
  weekDefinition,
} from '@/modules/timetable/schema';
import { configureLogger } from '@/utils/logger';

// A fixed uuid: the contract validates timetable ids as `z.uuid()`, so the
// seed row has to be addressable through the API, not just in the database.
const TIMETABLE_ID = '00000000-0000-4000-8000-00000000a5c1';
const TIMETABLE_NAME = 'asc-full-week';
const FIXTURE = join(
  import.meta.dir,
  '../../../../../packages/timetable/test/fixtures/asc-full-week.json'
);

const logger = getLogger(['chronos', 'timetable', 'seed']);

/** `excluded."column"` lets one upsert statement carry a whole fixture table. */
const excluded = (column: string) => sql.raw(`excluded."${column}"`);

const unique = (values: readonly string[]) => [...new Set(values)];

/** Position of a `day-<n>` id; the fixture's own day rows all collapse to day-0. */
function dayNumber(id: string): number {
  const value = Number(id.split('-').at(-1));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function weekDays(mask: string): string[] {
  if (mask === '10') {
    return ['A'];
  }
  return mask === '01' ? ['B'] : ['A', 'B'];
}

async function seed() {
  await configureLogger('chronos');
  await prepareDb();

  const { model } = JSON.parse(await readFile(FIXTURE, 'utf8')) as {
    model: ModelInput;
  };

  const requirementIdByFixture = new Map(
    model.requirements.map((row) => [row.id, crypto.randomUUID()])
  );
  const requirementTotals = new Map(
    model.requirements.map((row) => [
      row.id,
      row.blockLengths.reduce((sum, length) => sum + length, 0),
    ])
  );

  const referencedDays = unique(
    model.placements.map((row) => row.dayDefinitionId)
  ).sort((a, b) => dayNumber(a) - dayNumber(b));
  const days = referencedDays.map((id) => {
    const source = model.days[dayNumber(id) - 1];
    return {
      days: [String(dayNumber(id))],
      id,
      name: source?.name ?? id,
      short: source?.short ?? id,
    };
  });

  await db.transaction(async (tx) => {
    const previous = await tx
      .select({ id: timetable.id })
      .from(timetable)
      .where(
        or(eq(timetable.name, TIMETABLE_NAME), eq(timetable.id, TIMETABLE_ID))
      );
    const previousIds = previous.map((row) => row.id);

    if (previousIds.length > 0) {
      const cards = await tx
        .select({ requirementId: lesson.requirementId })
        .from(lesson)
        .where(inArray(lesson.timetableId, previousIds));
      const requirementIds = unique(
        cards
          .map((row) => row.requirementId)
          .filter((id): id is string => id !== null)
      );

      await tx.delete(timetable).where(inArray(timetable.id, previousIds));

      if (requirementIds.length > 0) {
        // Another timetable may share a requirement; only drop the orphans.
        const stillUsed = await tx
          .selectDistinct({ id: lesson.requirementId })
          .from(lesson)
          .where(inArray(lesson.requirementId, requirementIds));
        const kept = new Set(stillUsed.map((row) => row.id));
        const orphans = requirementIds.filter((id) => !kept.has(id));
        if (orphans.length > 0) {
          await tx
            .delete(lessonRequirement)
            .where(inArray(lessonRequirement.id, orphans));
        }
      }

      logger.info('removed previous seed draft', {
        timetables: previousIds,
        requirements: requirementIds.length,
      });
    }

    const buildings = unique(model.classrooms.map((row) => row.building_id));
    if (buildings.length > 0) {
      await tx
        .insert(building)
        .values(
          buildings.map((id) => ({
            id,
            name: id === 'building-a' ? 'A épület' : id,
          }))
        )
        .onConflictDoUpdate({
          target: building.id,
          set: { name: excluded('name') },
        });
    }

    if (model.classrooms.length > 0) {
      await tx
        .insert(classroom)
        .values(
          model.classrooms.map((row) => ({
            building_id: row.building_id,
            capacity: row.capacity,
            id: row.id,
            name: row.name,
            short: row.short,
            type_id: row.type_id,
          }))
        )
        .onConflictDoUpdate({
          target: classroom.id,
          set: {
            building_id: excluded('building_id'),
            capacity: excluded('capacity'),
            name: excluded('name'),
            short: excluded('short'),
            type_id: excluded('type_id'),
          },
        });
    }

    await tx
      .insert(cohort)
      .values(
        model.cohorts.map((row) => ({
          classroomIds: [...row.classroomIds],
          id: row.id,
          name: row.name,
          schoolYear: row.schoolYear,
          short: row.short,
        }))
      )
      .onConflictDoUpdate({
        target: cohort.id,
        set: {
          classroomIds: excluded('classroom_ids'),
          name: excluded('name'),
          schoolYear: excluded('school_year'),
          short: excluded('short'),
        },
      });

    await tx
      .insert(teacher)
      .values(
        model.teachers.map((row) => ({
          color: row.color,
          firstName: row.firstName,
          id: row.id,
          lastName: row.lastName,
          short: row.short,
        }))
      )
      .onConflictDoUpdate({
        target: teacher.id,
        set: {
          color: excluded('color'),
          firstName: excluded('first_name'),
          lastName: excluded('last_name'),
          short: excluded('short'),
        },
      });

    await tx
      .insert(subject)
      .values(
        model.subjects.map((row) => ({
          id: row.id,
          name: row.name,
          short: row.short,
        }))
      )
      .onConflictDoUpdate({
        target: subject.id,
        set: { name: excluded('name'), short: excluded('short') },
      });

    await tx
      .insert(weekDefinition)
      .values(
        model.weeks.map((row) => ({
          id: row.id,
          name: row.name,
          short: row.short,
          weeks: weekDays(row.mask),
        }))
      )
      .onConflictDoUpdate({
        target: weekDefinition.id,
        set: {
          name: excluded('name'),
          short: excluded('short'),
          weeks: excluded('weeks'),
        },
      });

    await tx
      .insert(dayDefinition)
      .values(days)
      .onConflictDoUpdate({
        target: dayDefinition.id,
        set: {
          days: excluded('days'),
          name: excluded('name'),
          short: excluded('short'),
        },
      });

    await tx
      .insert(period)
      .values(
        model.periods.map((row) => ({
          endTime: row.endTime,
          id: row.id,
          period: row.period,
          startTime: row.startTime,
        }))
      )
      .onConflictDoUpdate({
        target: period.id,
        set: {
          endTime: excluded('end_time'),
          period: excluded('period'),
          startTime: excluded('start_time'),
        },
      });

    // Divisions have a generated uuid primary key, so the fixture's text ids
    // are mapped onto the rows that survive a rerun by their (cohort, name).
    const cohortIds = model.cohorts.map((row) => row.id);
    const existingDivisions = await tx
      .select({
        cohortId: division.cohortId,
        id: division.id,
        name: division.name,
      })
      .from(division)
      .where(inArray(division.cohortId, cohortIds));
    const divisionByKey = new Map(
      existingDivisions.map((row) => [
        `${row.cohortId}\u0000${row.name}`,
        row.id,
      ])
    );
    const divisionIdByFixture = new Map<string, string>();

    for (const row of model.divisions) {
      const key = `${row.cohortId}\u0000${row.name}`;
      let id = divisionByKey.get(key);
      if (id) {
        await tx
          .update(division)
          .set({ order: row.order })
          .where(eq(division.id, id));
      } else {
        const [inserted] = await tx
          .insert(division)
          .values({ cohortId: row.cohortId, name: row.name, order: row.order })
          .returning({ id: division.id });
        if (!inserted) {
          throw new Error(`could not insert division ${row.name}`);
        }
        id = inserted.id;
        divisionByKey.set(key, id);
      }
      divisionIdByFixture.set(row.id, id);
    }

    await tx
      .insert(cohortGroup)
      .values(
        model.groups.map((row) => ({
          cohortId: row.cohortId,
          divisionId: row.divisionId
            ? (divisionIdByFixture.get(row.divisionId) ?? null)
            : null,
          entireClass: row.entireClass,
          id: row.id,
          name: row.name,
          order: row.order,
          studentCount: row.studentCount,
        }))
      )
      .onConflictDoUpdate({
        target: cohortGroup.id,
        set: {
          cohortId: excluded('cohort_id'),
          divisionId: excluded('division_id'),
          entireClass: excluded('entire_class'),
          name: excluded('name'),
          order: excluded('order'),
          studentCount: excluded('student_count'),
        },
      });

    // Requirements left behind by an older fixture: same school year, no cards
    // in any timetable, and not part of this model. Harmless to drop, and it
    // keeps the editor payload free of impossible unplaced blocks.
    const modelRequirementIds = model.requirements.map(
      (row) => requirementIdByFixture.get(row.id) as string
    );
    const seededSchoolYear = model.requirements[0]?.schoolYear;
    const usedRequirementIds = await tx
      .selectDistinct({ id: lesson.requirementId })
      .from(lesson);
    const used = new Set(
      usedRequirementIds
        .map((row) => row.id)
        .filter((id): id is string => id !== null)
    );
    const stale = (
      await tx
        .select({ id: lessonRequirement.id })
        .from(lessonRequirement)
        .where(
          seededSchoolYear === undefined
            ? sql`false`
            : eq(lessonRequirement.schoolYear, seededSchoolYear)
        )
    )
      .map((row) => row.id)
      .filter((id) => !used.has(id) && !modelRequirementIds.includes(id));
    if (stale.length > 0) {
      await tx
        .delete(lessonRequirement)
        .where(inArray(lessonRequirement.id, stale));
    }

    await tx.insert(lessonRequirement).values(
      model.requirements.map((row) => ({
        allowedClassroomIds: [...row.allowedClassroomIds],
        blockLengths: [...row.blockLengths],
        cohortIds: [...row.cohortIds],
        groupIds: [...row.groupIds],
        id: requirementIdByFixture.get(row.id) as string,
        minCapacity: row.minCapacity,
        notes: row.notes,
        pinnedDayId: row.pinnedDayId,
        pinnedPeriodId: row.pinnedPeriodId,
        priority: row.priority,
        requiredRoomTypeId: row.requiredRoomTypeId,
        schoolYear: row.schoolYear,
        subjectId: row.subjectId,
        teacherIds: [...row.teacherIds],
        weeksDefinitionId: row.weekDefinitionId,
      }))
    );

    await tx.insert(timetable).values({
      id: TIMETABLE_ID,
      name: TIMETABLE_NAME,
      status: 'draft',
    });

    await tx.insert(cohortTimetableMtm).values(
      model.cohorts.map((row) => ({
        cohortId: row.id,
        timetableId: TIMETABLE_ID,
      }))
    );

    await tx.insert(lesson).values(
      model.placements.map((row) => ({
        classroomIds: [...row.classroomIds],
        dayDefinitionId: row.dayDefinitionId,
        groupsIds: [...row.groupIds],
        id: row.id,
        locked: row.locked,
        periodId: row.periodId,
        periodsPerWeek: row.requirementId
          ? (requirementTotals.get(row.requirementId) ?? 1)
          : 1,
        requirementId: row.requirementId
          ? (requirementIdByFixture.get(row.requirementId) ?? null)
          : null,
        subjectId: row.subjectId,
        teacherIds: [...row.teacherIds],
        timetableId: TIMETABLE_ID,
        weeksDefinitionId: row.weekDefinitionId,
      }))
    );

    const cohortLinks = model.placements.flatMap((row) =>
      unique(row.cohortIds).map((cohortId) => ({
        cohortId,
        lessonId: row.id,
      }))
    );
    if (cohortLinks.length > 0) {
      await tx.insert(lessonCohortMTM).values(cohortLinks);
    }

    logger.info('seed draft written', {
      cohorts: model.cohorts.length,
      placements: model.placements.length,
      requirements: model.requirements.length,
      timetableId: TIMETABLE_ID,
    });
  });

  logger.info('timetable seed complete', {
    name: TIMETABLE_NAME,
    timetableId: TIMETABLE_ID,
  });
}

await seed();
