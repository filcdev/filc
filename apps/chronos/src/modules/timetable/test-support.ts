import { eq, sql } from 'drizzle-orm';

import type { ChronosContext } from '@/_types/globals';
import { db, prepareDb } from '@/database';
import { user } from '@/database/schema/authentication';
import { role } from '@/database/schema/authorization';
import { building, classroom, classroomType } from '@/modules/campus/schema';
import {
  cohort,
  cohortTimetableMtm,
  dayDefinition,
  lesson,
  lessonRequirement,
  period,
  subject,
  teacher,
  timetable,
  weekDefinition,
} from '@/modules/timetable/schema';
import { initializeRBAC, rbac } from '@/utils/authorization';

import { REQ_A, REQ_B, TIMETABLE_ID, USER_A, USER_B } from './test-ids';

export { REQ_A, REQ_B, TIMETABLE_ID, USER_A, USER_B } from './test-ids';

export async function migrate(): Promise<void> {
  await prepareDb();
}

/** Wipe every public table so each test starts from an empty database. */
export async function truncateAll(): Promise<void> {
  const result = await db.execute<{ tablename: string }>(
    sql`select tablename from pg_tables where schemaname = 'public'`
  );
  const names = result.map((row) => `"${row.tablename.replaceAll('"', '""')}"`);
  if (names.length === 0) {
    return;
  }
  await db.execute(
    sql.raw(`TRUNCATE TABLE ${names.join(', ')} RESTART IDENTITY CASCADE`)
  );
}

export function contextFor(
  userId: string,
  name: string,
  permission = true
): ChronosContext {
  const session = {
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + 86_400_000),
    id: '00000000-0000-4000-8000-0000000000ff',
    token: 'test-token',
    updatedAt: new Date(),
    userId,
  };
  return {
    anonymousId: null,
    clientIp: '127.0.0.1',
    requestId: 'test-request',
    reqHeaders: new Headers({ 'user-agent': 'bun-test' }),
    resHeaders: new Headers(),
    session: session as ChronosContext['session'],
    user: {
      email: `${name}@example.test`,
      id: userId,
      name,
      roles: permission ? ['admin'] : ['user'],
    } as ChronosContext['user'],
  };
}

export type MiniSchool = {
  timetableId: string;
  requirementA: string;
  requirementB: string;
};

/** Two requirements for the same class and teacher, for clash tests. */
export async function seedMiniSchool(
  options: { status?: 'draft' | 'published' | 'archived' } = {}
): Promise<MiniSchool> {
  await initializeRBAC();

  await db.insert(user).values([
    {
      createdAt: new Date(),
      email: 'a@example.test',
      emailVerified: true,
      id: USER_A,
      name: 'Alice',
      roles: ['admin'],
      updatedAt: new Date(),
    },
    {
      createdAt: new Date(),
      email: 'b@example.test',
      emailVerified: true,
      id: USER_B,
      name: 'Bob',
      roles: ['admin'],
      updatedAt: new Date(),
    },
  ]);

  await db
    .insert(role)
    .values({ can: ['*'], name: 'admin' })
    .onConflictDoNothing();
  rbac.loadRoles({ admin: { can: ['*'] }, user: { can: [] } });

  await db.insert(building).values({
    id: 'b1',
    name: 'Building 1',
  });
  await db.insert(classroomType).values({
    colorhex: '#123456',
    id: 'type1',
    name: 'Classroom',
  });
  await db.insert(classroom).values({
    building_id: 'b1',
    capacity: 30,
    id: 'r1',
    name: 'Room 1',
    short: 'R1',
    type_id: 'type1',
  });
  await db
    .insert(subject)
    .values({ id: 's1', name: 'Matematika', short: 'Mat' });
  await db.insert(teacher).values({
    firstName: 'Tanár',
    id: 't1',
    lastName: 'Egy',
    short: 'T1',
  });
  await db.insert(cohort).values({
    classroomIds: [],
    id: 'c1',
    name: '9.A',
    schoolYear: 2026,
    short: '9A',
  });
  await db.insert(dayDefinition).values([
    { days: ['1'], id: 'd1', name: 'Hétfő', short: 'Hé' },
    { days: ['2'], id: 'd2', name: 'Kedd', short: 'Ke' },
  ]);
  await db.insert(period).values(
    [1, 2, 3, 4].map((index) => ({
      endTime: `${7 + index}:45`,
      id: `p${index}`,
      period: index,
      startTime: `${7 + index}:00`,
    }))
  );
  await db.insert(weekDefinition).values([
    { id: 'w1', name: 'Minden hét', short: 'M', weeks: ['A', 'B'] },
    { id: 'w2', name: 'A hét', short: 'A', weeks: ['A'] },
    { id: 'w3', name: 'B hét', short: 'B', weeks: ['B'] },
  ]);
  await db.insert(timetable).values({
    createdAt: new Date(),
    id: TIMETABLE_ID,
    name: 'Teszt órarend',
    status: options.status ?? 'draft',
    updatedAt: new Date(),
    version: 0,
  });
  await db.insert(cohortTimetableMtm).values({
    cohortId: 'c1',
    timetableId: TIMETABLE_ID,
  });
  await db.insert(lessonRequirement).values([
    {
      blockLengths: [1],
      cohortIds: ['c1'],
      id: REQ_A,
      schoolYear: 2026,
      subjectId: 's1',
      teacherIds: ['t1'],
      weeksDefinitionId: 'w1',
    },
    {
      blockLengths: [1],
      cohortIds: ['c1'],
      id: REQ_B,
      schoolYear: 2026,
      subjectId: 's1',
      teacherIds: ['t1'],
      weeksDefinitionId: 'w1',
    },
  ]);

  return {
    requirementA: REQ_A,
    requirementB: REQ_B,
    timetableId: TIMETABLE_ID,
  };
}

export async function readTimetable(id = TIMETABLE_ID) {
  const [row] = await db.select().from(timetable).where(eq(timetable.id, id));
  return row;
}

export async function readLessons() {
  return db.select().from(lesson);
}

export async function setLock(
  userId: string,
  heartbeatAt: Date | null,
  acquiredAt: Date | null = heartbeatAt
) {
  await db
    .update(timetable)
    .set({
      editLockAcquiredAt: acquiredAt,
      editLockHeartbeatAt: heartbeatAt,
      editLockUserId: userId,
    })
    .where(eq(timetable.id, TIMETABLE_ID));
}

export async function setStatus(
  status: 'draft' | 'published' | 'archived'
): Promise<void> {
  await db
    .update(timetable)
    .set({ status })
    .where(eq(timetable.id, TIMETABLE_ID));
}
