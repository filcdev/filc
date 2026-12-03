# Database

Four changes: a **file move** (no migration), **additions to existing tables**, **five new
tables**, and **deletions**. Nothing is renamed and nothing is dropped except the import
package.

## 1. Campus module extraction (no migration)

Move `building`, `classroomType`, `classroom` from
`apps/chronos/src/modules/timetable/schema.ts` into
`apps/chronos/src/modules/campus/schema.ts`; export `campusSchema`; add it to
`modules/schemas.ts`.

Update every importer: `modules/timetable/schema.ts` (foreign keys),
`modules/navigator/{schema,transfer,graph}.ts`, `modules/kiosk/schema.ts`. The glob in
`drizzle.config.ts` already covers the new file.

**Gate:** `bun --bun drizzle-kit generate` produces no migration.

## 2. Additions to existing tables

### `timetable`

```ts
export const timetableStatus = pgEnum('timetable_status', [
  'draft',
  'published',
  'archived',
]);

export const timetable = pgTable(
  'timetable',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    status: timetableStatus('status').notNull().default('draft'),
    validFrom: date('valid_from'),
    validTo: date('valid_to'),
    /** The published timetable a draft was copied from. */
    sourceTimetableId: text('source_timetable_id'),
    /** Optimistic lock for placement saves. */
    version: integer('version').notNull().default(0),
    /** Hard edit lock: one editor at a time. Null when free. */
    editLockUserId: uuid('edit_lock_user_id').references(
      () => user.id, // from @/database/schema/authentication
      { onDelete: 'set null' }
    ),
    editLockAcquiredAt: timestamp('edit_lock_acquired_at'),
    editLockHeartbeatAt: timestamp('edit_lock_heartbeat_at'),
    ...timestamps,
  },
  (t) => [
    index('timetable_status_idx').on(t.status),
    index('timetable_source_timetable_id_idx').on(t.sourceTimetableId),
  ]
);
```

A partial unique index makes "one published" a database fact (see §5).

### `cohort`

```ts
schoolYear: integer('school_year').notNull(),
```

Index: `index('cohort_school_year_idx').on(t.schoolYear)`.

History is preserved by creating new cohort rows each year (decision F02). Backfill: the
year of the published timetable's `valid_from`.

### `group` (`cohortGroup`)

```ts
divisionId: uuid('division_id').references(() => division.id, {
  onDelete: 'set null',
}),
order: integer('order').notNull().default(0),
```

Index: `index('group_division_id_idx').on(t.divisionId)`. A group without a division is an
inconsistency the bootstrap reports and the UI refuses to create.

`divisionTag` stays for one release as the migration key, then is unused. New groups are
always created inside a division.

### `teacher`

```ts
/** Card colour. Null = deterministic from the id. */
color: text('color'),
```

## 3. New tables

### `division`

```ts
export const division = pgTable(
  'division',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    cohortId: text('cohort_id')
      .notNull()
      .references(() => cohort.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** Display and generation order. */
    order: integer('order').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    unique('division_cohort_name_unique').on(t.cohortId, t.name),
    index('division_cohort_id_idx').on(t.cohortId),
  ]
);
```

Every class gets two divisions at creation ("1. csoport / 2. csoport" and
"Fiúk / Lányok"), matching aSc's defaults. A whole-class lesson uses a group with
`entireClass = true`; a divided lesson names one group per division.

### `lesson_requirement` (the "lesson")

```ts
export const lessonRequirement = pgTable(
  'lesson_requirement',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    schoolYear: integer('school_year').notNull(),
    subjectId: text('subject_id')
      .notNull()
      .references(() => subject.id, { onDelete: 'cascade' }),
    cohortIds: text('cohort_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    groupIds: text('group_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** May be empty: aSc allows lessons without a teacher (shown pink). */
    teacherIds: text('teacher_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** `[2,2,1]`. The weekly load is the sum. */
    blockLengths: integer('block_lengths')
      .array()
      .notNull()
      .default(sql`'{1}'::integer[]`),
    weeksDefinitionId: text('weeks_definition_id')
      .notNull()
      .references(() => weekDefinition.id),
    /** Room rules; all empty means "any room or none". */
    allowedClassroomIds: text('allowed_classroom_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    requiredRoomTypeId: text('required_room_type_id').references(
      () => classroomType.id,
      { onDelete: 'set null' }
    ),
    minCapacity: integer('min_capacity'),
    /** Optional hard pin, both or neither. */
    pinnedDayId: text('pinned_day_id').references(() => dayDefinition.id),
    pinnedPeriodId: text('pinned_period_id').references(() => period.id),
    priority: integer('priority').notNull().default(5),
    notes: text('notes'),
    ...timestamps,
  },
  (t) => [
    index('lesson_requirement_school_year_idx').on(t.schoolYear),
    index('lesson_requirement_subject_id_idx').on(t.subjectId),
    index('lesson_requirement_cohort_ids_idx').using('gin', t.cohortIds),
    index('lesson_requirement_teacher_ids_idx').using('gin', t.teacherIds),
  ]
);
```

### `lesson` (the card)

```ts
requirementId: uuid('requirement_id'),
locked: boolean('locked').notNull().default(false),
```

Plus indexes:

```ts
index('lesson_timetable_slot_idx').on(t.timetableId, t.dayDefinitionId, t.periodId),
index('lesson_requirement_id_idx').on(t.requirementId),
index('lesson_teacher_ids_idx').using('gin', t.teacherIds),
index('lesson_classroom_ids_idx').using('gin', t.classroomIds),
index('lesson_group_ids_idx').using('gin', t.groupsIds),
```

`lesson_cohort_mtm` gains `index('lesson_cohort_mtm_cohort_id_idx').on(t.cohortId)`.

`cohort_timetable_mtm` is not optional: `timetables.cohorts.getAllForTimetable`, the
delete preview and every public cohort list read it. `createDraft`, `duplicate`, `publish`
and the bootstrap each write a row for every cohort of the timetable (`validation.md` V7).

Two rules the save handler must keep, because the public read path depends on them:

- `lesson.cohort_ids` is a denormalized copy of `lesson_cohort_mtm`; **both** are written on
  every upsert. Queries use the join table, the engine reads the array.
- `lesson.periods_per_week` is legacy but returned by `lessonSchema`; new cards write the
  requirement's total (`sum(blockLengths)`), so the public pages keep showing the weekly
  count they show today. `term_definition_id` is written as null.

`cohort.timetable_id` and `cohort.classroom_ids` are left untouched: the first is legacy
and unused, the second is the class's home rooms and is used by room assignment (`editor.md`
§2.8).

### `time_off`

One row per non-default cell; **absence means allowed**.

```ts
export const timeOffScope = pgEnum('time_off_scope', [
  'class',
  'teacher',
  'subject',
  'room',
]);
export const timeOffState = pgEnum('time_off_state', ['maybe', 'forbidden']);

export const timeOff = pgTable(
  'time_off',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    scope: timeOffScope('scope').notNull(),
    scopeId: text('scope_id').notNull(),
    dayDefinitionId: text('day_definition_id')
      .notNull()
      .references(() => dayDefinition.id, { onDelete: 'cascade' }),
    periodId: text('period_id')
      .notNull()
      .references(() => period.id, { onDelete: 'cascade' }),
    weekDefinitionId: text('weeks_definition_id')
      .notNull()
      .references(() => weekDefinition.id),
    state: timeOffState('state').notNull(),
    ...timestamps,
  },
  (t) => [
    unique('time_off_unique').on(
      t.scope,
      t.scopeId,
      t.dayDefinitionId,
      t.periodId,
      t.weekDefinitionId
    ),
    index('time_off_scope_idx').on(t.scope, t.scopeId),
  ]
);
```

`forbidden` is always strict. `maybe` is a soft penalty ("question-marked position" in
aSc). The grid is edited with bulk row/column toggles.

### `timetable_constraint` (the "relation")

Every configurable wish is one row: per-entity limits and cross-lesson relations alike.

```ts
export const constraintScopeType = pgEnum('constraint_scope_type', [
  'school',
  'teacher',
  'class',
  'subject',
  'room',
  'lesson',
]);

export const timetableConstraint = pgTable(
  'timetable_constraint',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Discriminates `params`; enumerated in `@filcdev/timetable`. */
    kind: text('kind').notNull(),
    scopeType: constraintScopeType('scope_type').notNull(),
    scopeIds: text('scope_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Typed per kind; zod-validated on write and on read. */
    params: jsonb('params').$type<Record<string, unknown>>().notNull(),
    /** true = hard, false = weighted soft and reported as relaxed. */
    strict: boolean('strict').notNull().default(true),
    enabled: boolean('enabled').notNull().default(true),
    /** null = applies to both weeks. */
    weekDefinitionId: text('weeks_definition_id').references(
      () => weekDefinition.id,
      { onDelete: 'set null' }
    ),
    note: text('note'),
    ...timestamps,
  },
  (t) => [
    index('timetable_constraint_kind_idx').on(t.kind),
    index('timetable_constraint_scope_idx').on(t.scopeType, t.scopeIds),
  ]
);
```

The kind list, its params and its validator are in `core.md`. Entity dialogs are filtered
views of this table; the "Kapcsolatok" window is the unfiltered list.

### `generation_run`

```ts
export const generationStatus = pgEnum('generation_status', [
  'queued',
  'running',
  'done',
  'failed',
  'cancelled',
]);
export const generationMode = pgEnum('generation_mode', [
  'normal',
  'draft',
  'test',
]);
export const generationComplexity = pgEnum('generation_complexity', [
  'normal', // 60 s
  'large', // 5 min
  'max', // 20 min
]);

export const generationRun = pgTable(
  'generation_run',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    timetableId: text('timetable_id')
      .notNull()
      .references(() => timetable.id, { onDelete: 'cascade' }),
    /** The lock holder that may apply the result. */
    userId: uuid('user_id').notNull(),
    mode: generationMode('mode').notNull(),
    complexity: generationComplexity('complexity').notNull(),
    /** M1: subset selector, e.g. cohorts/teachers/rooms/subjects. */
    subset: jsonb('subset').$type<GenerationSubset>().notNull(),
    status: generationStatus('status').notNull().default('queued'),
    progress: integer('progress').notNull().default(0),
    /** Cards placed / total cards. */
    placed: integer('placed').notNull().default(0),
    total: integer('total').notNull().default(0),
    bestFitness: doublePrecision('best_fitness'),
    hardViolations: integer('hard_violations'),
    /** Constraint ids that the result relaxes. */
    relaxedConstraintIds: text('relaxed_constraint_ids')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    seed: integer('seed').notNull(),
    baseVersion: integer('base_version').notNull(),
    trace: jsonb('trace').$type<{ fitness: number; generation: number }[]>(),
    result: jsonb('result').$type<PlannedPlacement[]>(),
    violations: jsonb('violations').$type<Violation[]>(),
    error: text('error'),
    startedAt: timestamp('started_at'),
    finishedAt: timestamp('finished_at'),
    ...timestamps,
  },
  (t) => [
    index('generation_run_timetable_id_idx').on(t.timetableId, t.createdAt),
    index('generation_run_status_idx').on(t.status),
  ]
);
```

### `timetable_setting` (singleton, `id = 1`)

```ts
export const timetableSetting = pgTable('timetable_setting', {
  id: integer('id').primaryKey().default(1),
  /** A double lesson may not span a break longer than this. */
  longBreakMinutes: integer('long_break_minutes').notNull().default(15),
  /** "Late" days start here for the teacher soft constraint. */
  latePeriodThreshold: integer('late_period_threshold').notNull().default(8),
  /** Defaults applied to a teacher with no explicit limit constraint. */
  defaultTeacherMaxPerDay: integer('default_teacher_max_per_day'),
  defaultTeacherMaxPerWeek: integer('default_teacher_max_per_week'),
  ...timestamps,
});
```

## 4. Delivered by the bootstrap, not the migration

Data, not schema: canonical week definitions, building merge, room mapping, divisions
from the existing groups, cohort school years, derived requirements. See
[`pipeline.md`](pipeline.md).

## 5. Migration

`bun run db:generate` then append by hand:

```sql
-- One published timetable, enforced by the database.
CREATE UNIQUE INDEX timetable_one_published_idx
  ON timetable (status) WHERE status = 'published';

-- Backfill status.
UPDATE timetable SET status = 'archived';
UPDATE timetable SET status = 'published' WHERE id = (
  SELECT id FROM timetable
  WHERE valid_to IS NULL AND valid_from <= CURRENT_DATE
  ORDER BY valid_from DESC, created_at DESC
  LIMIT 1
);

-- cohort.school_year is added in three steps; see §6.

-- The singleton settings row.
INSERT INTO timetable_setting (id) VALUES (1) ON CONFLICT DO NOTHING;
```

Run `bun run db:migrate`, then the bootstrap, then drop the temporary `division_tag`
column in a later migration once the bootstrap is proven.

## 6. Constraints and the exact migration order

### Check constraints (append to the generated migration)

```sql
ALTER TABLE lesson_requirement
  ADD CONSTRAINT lesson_requirement_block_lengths_check
  CHECK (cardinality(block_lengths) BETWEEN 1 AND 12
         AND block_lengths <@ ARRAY[1,2,3,4,5,6,7,8]::integer[]);

ALTER TABLE cohort
  ADD CONSTRAINT cohort_school_year_check CHECK (school_year BETWEEN 2000 AND 2100);

ALTER TABLE generation_run
  ADD CONSTRAINT generation_run_progress_check CHECK (progress BETWEEN 0 AND 100);

ALTER TABLE timetable_constraint
  ADD CONSTRAINT timetable_constraint_scope_ids_check
  CHECK (cardinality(scope_ids) <= 200);

ALTER TABLE teacher
  ADD CONSTRAINT teacher_color_check
  CHECK (color IS NULL OR color ~ '^#[0-9a-fA-F]{6}$');
```

A check cannot enforce "the group belongs to the cohort" or "the division belongs to the
group's class"; those are handler rules and are covered by tests, not the database.

### Migration sequence

Because `cohort.school_year` is `NOT NULL` on a non-empty table, the generated migration is
edited into three steps:

```sql
-- 1. add it nullable
ALTER TABLE cohort ADD COLUMN school_year integer;

-- 2. backfill from the published timetable (fallback: the newest valid_from)
UPDATE cohort SET school_year = COALESCE((
  SELECT EXTRACT(YEAR FROM t.valid_from)::int FROM timetable t
  WHERE t.status = 'published' LIMIT 1
), (
  SELECT EXTRACT(YEAR FROM t.valid_from)::int FROM timetable t
  ORDER BY t.valid_from DESC NULLS LAST LIMIT 1
), EXTRACT(YEAR FROM CURRENT_DATE)::int);

-- 3. tighten
ALTER TABLE cohort ALTER COLUMN school_year SET NOT NULL;
```

Then, in order:

1. `timetable.status` (enum + column, default `draft`), backfill as in §5, then the partial
   unique index.
2. `timetable.source_timetable_id`, `version`, edit-lock columns.
3. `cohort.school_year` (the three steps above).
4. `group.division_id`, `group.order`.
5. `teacher.color`.
6. `lesson.requirement_id`, `lesson.locked` and the new indexes.
7. New tables: `division`, `lesson_requirement`, `time_off`, `timetable_constraint`,
   `generation_run`, `timetable_setting`; insert the singleton row.
8. Check constraints above.
9. **Grant the new permissions to the roles that already have `import:timetable`** (the
   timetable keepers), in a data statement in the same migration:

```sql
UPDATE role
SET can = can || ARRAY['timetable:edit','timetable:generate','timetable:publish',
                       'timetable:settings','campus:manage']
WHERE 'import:timetable' = ANY(can)
  AND NOT ('timetable:edit' = ANY(can));
```

Removing `import:timetable` from the same rows happens after the bootstrap, in the
migration that drops the import endpoint.

The bootstrap runs **after** the migration. `division_tag` is dropped in a later migration,
once the bootstrap has run in production and the report is clean.

### Idempotency

The bootstrap can run twice. Every step is an upsert by a natural key:

| Step            | Key                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------ |
| canonical weeks | name                                                                                             |
| buildings       | name                                                                                             |
| rooms           | `roomCode(name)` among mapped rooms                                                              |
| divisions       | `(cohort_id, name)`                                                                              |
| groups          | `(division_id, name)`                                                                            |
| requirements    | `(school_year, subject_id, week, sorted cohorts, sorted groups, sorted teachers, block_lengths)` |
| teacher_subject | `(teacher_id, subject_id, cohort_id) nulls not distinct`                                         |

## 7. Deletions

- `apps/chronos/src/database/timetable-import-store.ts`
- `packages/timetable-import/` (the parser moves to
  `apps/chronos/src/modules/timetable/asc/`; `deriveDivisionLabel`, `normalizeName` and
  `normalizeEmail` move to `@filcdev/timetable/src/text.ts` because
  `modules/timetable/groups.ts` uses them — `validation.md` V4)
- `apps/iris/src/components/admin/timetable-import-dialog.tsx`
- `apps/iris/src/routes/_private/admin/timetable/import.tsx`
- `packages/api/src/contract/timetable/import.ts`, `domains/timetable/import.ts`
- `permissions.importTimetable`

Permissions added: `campusManage`, `timetableEdit`, `timetableGenerate`,
`timetablePublish`, `timetableSettings` (settings and relations).
