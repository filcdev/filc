import { timestamps } from '@filcdev/kernel/database/helpers';
import { user } from '@filcdev/kernel/database/schema/authentication';
import {
  bit,
  boolean,
  doublePrecision,
  index,
  integer,
  type PgColumn,
  pgTable,
  text,
  uuid,
} from 'drizzle-orm/pg-core';

export const teacher = pgTable(
  'teacher',
  {
    // `id` must stay the first field: drizzle's left-join result mapper nulls a
    // whole nested object when its first selected column is NULL, so a nullable
    // column up front (e.g. `email`) would collapse real joined rows into null
    // and turn substituted lessons into "cancelled" on every client.
    id: text('id').primaryKey(),
    email: text('email'),
    firstName: text('first_name').notNull(),
    gender: bit({ dimensions: 1 }),
    lastName: text('last_name').notNull(),
    short: text('short').notNull(),
    userId: uuid('user_id').references((): PgColumn => user.id),
  },
  // Every "is this account a teacher" lookup — `getMyTeacher` and the
  // notification engine's per-recipient role default — filters on this column.
  (t) => [index('teacher_user_id_idx').on(t.userId)]
);

// `building` and `classroom` are shared with the campus model: the Navigator
// columns they carry, and the classroom columns themselves, keep the upstream
// snake_case field names as their TypeScript property names, because selected
// rows are served to the kiosk and the 3D editor as the wire shape verbatim.

export const building = pgTable('building', {
  description: text('description').notNull().default(''),
  id: text('id').primaryKey(),
  /** Whether the campus has placed this building on the map. */
  mapped: boolean('mapped').notNull().default(false),
  name: text('name').notNull(),
  x: doublePrecision('x').notNull().default(0),
  y: doublePrecision('y').notNull().default(0),
});

/** A classroom category; `colorhex` is the fill colour used in the 3D views. */
export const classroomType = pgTable('classroom_type', {
  colorhex: text('colorhex').notNull(),
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  ...timestamps,
});

/**
 * A room on a storey of a building. Geometry is `doublePrecision` because the
 * 3D editor allows free rotation and free resizing; `type_id` and `capacity`
 * are nullable because the timetable import creates rooms before anyone has
 * placed them, and only placed rooms (`mapped`) reach the campus graph.
 */
export const classroom = pgTable(
  'classroom',
  {
    building_id: text('building_id')
      .notNull()
      .references(() => building.id),
    capacity: integer('capacity'),
    description: text('description').notNull().default(''),
    id: text('id').primaryKey(),
    mapped: boolean('mapped').notNull().default(false),
    name: text('name').notNull(),
    rotation: doublePrecision('rotation').notNull().default(0),
    short: text('short').notNull().default(''),
    size_x: doublePrecision('size_x').notNull().default(6),
    size_y: doublePrecision('size_y').notNull().default(6),
    size_z: doublePrecision('size_z').notNull().default(3),
    storey: integer('storey').notNull().default(0),
    type_id: text('type_id').references(() => classroomType.id, {
      onDelete: 'restrict',
    }),
    x: doublePrecision('x').notNull().default(0),
    y: doublePrecision('y').notNull().default(0),
  },
  (t) => [
    index('classroom_building_id_idx').on(t.building_id),
    index('classroom_type_id_idx').on(t.type_id),
  ]
);

export const cohort = pgTable('cohort', {
  // TODO: review if we need to store multiple classrooms
  classroomIds: text('classroom_ids').array(),
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  short: text('short').notNull(),
  teacherId: text('teacher_id').references(() => teacher.id),
  // Deliberately no FK to timetable.id: timetable depends on school, so an FK
  // here would point upward and make the directed-FK policy cyclic. Linked
  // timetables are tracked by timetable's cohort_timetable_mtm join table.
  timetableId: text('timetable_id'),
  // TODO: review if school uses this
  // grade: integer('grade').notNull();
});

export const cohortGroup = pgTable('group', {
  cohortId: text('cohort_id').references(() => cohort.id, {
    onDelete: 'set null',
  }),
  divisionTag: text('division_tag'),
  entireClass: boolean('entire_class').notNull(),
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  // TODO: review if school uses this
  studentCount: integer('student_count').notNull(),
  teacherId: text('teacher_id').references(() => teacher.id),
});

export const schoolSchema = {
  building,
  classroom,
  classroomType,
  cohort,
  cohortGroup,
  teacher,
};
