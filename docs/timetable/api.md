# API — contracts and wire schemas

Wire schemas: `packages/api/src/domains/…`. Contracts: `packages/api/src/contract/…`.
Handlers: `apps/chronos/src/modules/…`. `packages/api` depends on `@filcdev/timetable` and
proves each payload matches the core type at compile time.

## Conventions

- Flat input objects: path params, query and JSON body in one schema, same field names as
  the wire. A file is `z.file()`.
- Lists: `{ items, total }` via `listResponse(item)`; `total` is the unpaged count.
- Single entity: the entity. Delete: `{ id }`.
- Old text ids are `z.string()`; new uuid ids are `z.uuid()`; drizzle timestamps `z.date()`,
  dates `z.string()`.
- Statuses come from `filcRoute` (`successStatus` for 201/202 only).
- Every route has `operationId` = `{method}{Tag}{Procedure}` matching the existing style.

## Permissions

| Procedure group                                                                                                     | Permission          |
| ------------------------------------------------------------------------------------------------------------------- | ------------------- |
| `campus.*` reads                                                                                                    | —                   |
| `campus.*` writes                                                                                                   | `campus:manage`     |
| `settings.get`, `timeOff.get`, `constraints.list`, `statistics`                                                     | `timetableEdit`     |
| `settings.update`, `timeOff.set/clear`, `constraints.create/update/delete`, `divisions.*` writes, `groups.*` writes | `timetableSettings` |
| `curriculum.*` reads/writes                                                                                         | `timetableEdit`     |
| `placements.*`, `timetables.lock/heartbeat/unlock`, `timetables.createDraft/duplicate`                              | `timetableEdit`     |
| `timetables.forceUnlock`, `timetables.publish`                                                                      | `timetablePublish`  |
| `generation.*`                                                                                                      | `timetableGenerate` |
| `import.*`                                                                                                          | `timetableSettings` |
| `timetables.exportKreta/exportAsc/nameReport`                                                                       | `timetablePublish`  |

## Error matrix

| Situation                                                     | Code                                   |
| ------------------------------------------------------------- | -------------------------------------- |
| unknown id in any input                                       | `VALIDATION` (message names the field) |
| group not in cohort, group twice in a division, empty cohorts | `VALIDATION`                           |
| block length sum > 50, > 12 entries, entry outside 1–8        | `VALIDATION`                           |
| version mismatch on save                                      | `CONFLICT`                             |
| save / generate / apply without the edit lock                 | `CONFLICT`                             |
| lock held by another live user                                | `CONFLICT`                             |
| second generation run for the same timetable                  | `CONFLICT`                             |
| apply of a run that is not `done`                             | `CONFLICT`                             |
| deleting a division/group in use                              | `CONFLICT`                             |
| publish with strict violations and no `force`                 | `CONFLICT` (codes in the message)      |
| missing `kreta-names.json`                                    | `CONFLICT`                             |
| any write on an archived timetable                            | `CONFLICT`                             |
| unhandled failure                                             | `INTERNAL`                             |

## Shared shapes

```ts
// domains/timetable/reference.ts
export const refSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
});
export const daySchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
  index: z.number().int(),
});
export const periodSchema = z.object({
  id: z.string(),
  period: z.number().int(),
  startTime: z.string(),
  endTime: z.string(),
});
export const weekSchema = z.object({
  id: z.string(),
  mask: z.enum(['10', '01', '11']),
  name: z.string(),
  short: z.string(),
});
export const teacherSchema = z.object({
  id: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  short: z.string(),
  color: z.string().nullable(),
  email: z.string().nullable(),
});
export const subjectSchema = refSchema;
export const cohortSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
  schoolYear: z.number().int(),
  classroomIds: z.array(z.string()),
});
export const divisionSchema = z.object({
  id: z.uuid(),
  cohortId: z.string(),
  name: z.string(),
  order: z.number().int(),
});
export const groupSchema = z.object({
  id: z.string(),
  cohortId: z.string(),
  divisionId: z.uuid().nullable(),
  name: z.string(),
  order: z.number().int(),
  entireClass: z.boolean(),
  studentCount: z.number().int(),
});
export const classroomSchema = z.object({
  id: z.string(),
  name: z.string(),
  short: z.string(),
  building_id: z.string(),
  type_id: z.string().nullable(),
  capacity: z.number().int().nullable(),
});
```

`classroomSchema` is the campus row narrowed to what the engine reads; extra campus fields
are allowed on the wire but not required.

## Placements

```ts
// domains/timetable/placement.ts
export const placementSchema = z.object({
  id: z.string(),
  requirementId: z.uuid().nullable(),
  subjectId: z.string().nullable(),
  dayDefinitionId: z.string(),
  periodId: z.string(),
  weekDefinitionId: z.string(),
  cohortIds: z.array(z.string()),
  groupIds: z.array(z.string()),
  teacherIds: z.array(z.string()),
  classroomIds: z.array(z.string()),
  locked: z.boolean(),
});

export const placementInputSchema = placementSchema.extend({
  id: z.string().optional(),
});

export const placementChangeSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('upsert'), placement: placementInputSchema }),
  z.object({ op: z.literal('delete'), id: z.string() }),
]);

export const savePlacementsSchema = z.object({
  timetableId: z.string(),
  version: z.number().int().min(0),
  changes: z.array(placementChangeSchema).max(4000),
});

export const violationSchema = z.object({
  code: z.string(),
  severity: z.enum(['hard', 'soft', 'info']),
  weight: z.number(),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  placementIds: z.array(z.string()),
  requirementId: z.uuid().nullable(),
  constraintId: z.uuid().nullable(),
});

export const placementResultSchema = z.object({
  timetableId: z.string(),
  version: z.number().int(),
  violations: z.array(violationSchema),
});

export const editorPayloadSchema = z.object({
  timetable: timetableSchema,
  version: z.number().int(),
  settings: timetableSettingSchema,
  cohorts: z.array(cohortSchema),
  divisions: z.array(divisionSchema),
  groups: z.array(groupSchema),
  teachers: z.array(teacherSchema),
  subjects: z.array(subjectSchema),
  classrooms: z.array(classroomSchema),
  classroomTypes: z.array(classroomTypeSchema),
  days: z.array(daySchema),
  periods: z.array(periodSchema),
  weeks: z.array(weekSchema),
  requirements: z.array(requirementSchema),
  placements: z.array(placementSchema),
  timeOff: z.array(timeOffSchema),
  constraints: z.array(constraintSchema),
});

export const slotSuggestionSchema = z.object({
  dayDefinitionId: z.string(),
  periodId: z.string(),
  weekDefinitionId: z.string(),
  classroomIds: z.array(z.string()),
  hardViolations: z.number().int(),
  softScore: z.number(),
});
```

`editorPayloadSchema` is asserted equal to `ModelInput & { timetable; version; settings }`
with a compile-time type test.

| Procedure         | Method + path                                       | Input                                                                    | Output                               |
| ----------------- | --------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------ |
| `getForTimetable` | GET `/timetable/placements/{timetableId}`           | `{ timetableId }`                                                        | `editorPayloadSchema`                |
| `save`            | PUT `/timetable/placements/{timetableId}`           | `savePlacementsSchema`                                                   | `placementResultSchema`              |
| `validate`        | POST `/timetable/placements/{timetableId}/validate` | `savePlacementsSchema.omit({version:true})`                              | `{ violations }`                     |
| `suggestSlots`    | GET `/timetable/placements/suggest`                 | `{ timetableId, requirementId, limit=20 }`                               | `listResponse(slotSuggestionSchema)` |
| `whatFits`        | GET `/timetable/placements/what-fits`               | `{ timetableId, dayDefinitionId, periodId, weekDefinitionId, limit=50 }` | `listResponse(requirementSchema)`    |

`save` steps, in order: hold the lock → version check → structural validation → apply
deletes then upserts → bump version → recompute violations → return. A save never rejects
on violations.

## Curriculum

```ts
export const requirementSchema = z.object({
  id: z.uuid(),
  schoolYear: z.number().int(),
  subjectId: z.string(),
  cohortIds: z.array(z.string()).min(1),
  groupIds: z.array(z.string()),
  teacherIds: z.array(z.string()), // may be empty
  blockLengths: z.array(z.number().int().min(1).max(8)).min(1).max(12),
  weekDefinitionId: z.string(),
  allowedClassroomIds: z.array(z.string()),
  requiredRoomTypeId: z.string().nullable(),
  minCapacity: z.number().int().nullable(),
  pinnedDayId: z.string().nullable(),
  pinnedPeriodId: z.string().nullable(),
  priority: z.number().int().min(0).max(9),
  notes: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const requirementWriteSchema = requirementSchema
  .omit({ id: true, createdAt: true, updatedAt: true })
  .refine(
    (r) =>
      r.blockLengths.reduce((s, n) => s + n, 0) <= 50 &&
      (r.pinnedDayId === null) === (r.pinnedPeriodId === null),
    'invalid requirement'
  );

export const gridSchema = z.object({
  schoolYear: z.number().int(),
  cohorts: z.array(cohortSchema),
  subjects: z.array(subjectSchema),
  divisions: z.array(divisionSchema),
  groups: z.array(groupSchema),
  requirements: z.array(requirementSchema),
});
```

| Procedure      | Method + path                                     | Input                                                                                                                                      | Output                            |
| -------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| `grid`         | GET `/timetable/curriculum/grid`                  | `{ schoolYear? }`                                                                                                                          | `gridSchema`                      |
| `list`         | GET `/timetable/curriculum`                       | `{ schoolYear?, cohortId?, subjectId?, teacherId?, limit, offset }`                                                                        | `listResponse(requirementSchema)` |
| `upsertCell`   | PUT `/timetable/curriculum/cell`                  | `{ subjectId, cohortIds, groupIds, blockLengths, weekDefinitionId, teacherIds?, allowedClassroomIds?, requiredRoomTypeId?, minCapacity? }` | `requirementSchema`               |
| `createLesson` | POST `/timetable/curriculum/lessons`              | `requirementWriteSchema`                                                                                                                   | `requirementSchema` (201)         |
| `updateLesson` | PUT `/timetable/curriculum/lessons/{id}`          | `{ id } & requirementWriteSchema.partial()`                                                                                                | `requirementSchema`               |
| `deleteLesson` | DELETE `/timetable/curriculum/lessons/{id}`       | `{ id }`                                                                                                                                   | `{ id }`                          |
| `copy`         | POST `/timetable/curriculum/copy`                 | `{ requirementIds, targetCohortIds, overwrite? }`                                                                                          | `{ created, skipped }`            |
| `split`        | POST `/timetable/curriculum/lessons/{id}/split`   | `{ id, divisionId }`                                                                                                                       | `listResponse(requirementSchema)` |
| `join`         | POST `/timetable/curriculum/join`                 | `{ requirementIds }`                                                                                                                       | `requirementSchema`               |
| `unjoin`       | POST `/timetable/curriculum/lessons/{id}/unjoin`  | `{ id }`                                                                                                                                   | `listResponse(requirementSchema)` |
| `contracts`    | GET `/timetable/curriculum/contracts/{teacherId}` | `{ teacherId, schoolYear? }`                                                                                                               | `listResponse(requirementSchema)` |
| `removeCell`   | DELETE `/timetable/curriculum/cell`               | `{ subjectId, cohortId, weekDefinitionId? }`                                                                                               | `{ ok: true }`                    |

`upsertCell` finds the requirement by `(subjectId, sorted cohortIds, sorted groupIds,
weekDefinitionId)` in the given school year (current year when omitted), updates its
`blockLengths`/rooms when found, else inserts. Block lengths `[0]` are invalid; use
`removeCell` to delete.

`split` refuses when the requirement has more than one cohort or already has groups
(`CONFLICT`). `join` refuses when subjects or weeks differ, or the classes already have a
requirement for that subject/week (`CONFLICT`).

All writes require `timetableEdit`. Handler files: `modules/timetable/requirement.ts` with
`_requirements-router.ts`, and `divisions.ts`/`groups.ts` with `_divisions-router.ts`. The
existing `_curriculum-router.ts` is untouched: it means the public
lessons/substitutions/moved lessons (`validation.md` V1).

## Divisions and groups

> The `groups` namespace already exists (`getForCohort`, `select`). The procedures below
> are **added** to it; `domains/timetable/groups.ts` gains `groupAdminSchema` and keeps
> `groupResponseSchema`. `getForCohort`/`select` read `divisionId` when present and fall
> back to `divisionTag`, so the public picker keeps working during the migration
> (`validation.md` V2).

| Procedure          | Method + path                      | Input                                                         | Output                                   |
| ------------------ | ---------------------------------- | ------------------------------------------------------------- | ---------------------------------------- |
| `divisions.list`   | GET `/timetable/divisions`         | `{ cohortId }`                                                | `listResponse(divisionWithGroupsSchema)` |
| `divisions.create` | POST `/timetable/divisions`        | `{ cohortId, name, groupNames: string[] }`                    | `divisionWithGroupsSchema` (201)         |
| `divisions.update` | PUT `/timetable/divisions/{id}`    | `{ id, name?, groups: [{ id?, name }] }`                      | `divisionWithGroupsSchema`               |
| `divisions.delete` | DELETE `/timetable/divisions/{id}` | `{ id }`                                                      | `{ id }`                                 |
| `groups.create`    | POST `/timetable/groups`           | `{ cohortId, divisionId, name, entireClass?, studentCount? }` | `groupSchema` (201)                      |
| `groups.update`    | PUT `/timetable/groups/{id}`       | `{ id, name?, order?, studentCount? }`                        | `groupSchema`                            |
| `groups.delete`    | DELETE `/timetable/groups/{id}`    | `{ id }`                                                      | `{ id }`                                 |

`divisionWithGroupsSchema = divisionSchema.extend({ groups: groupSchema.array() })`.

## Time-off

```ts
export const timeOffSchema = z.object({
  scope: z.enum(['class', 'teacher', 'subject', 'room']),
  scopeId: z.string(),
  dayDefinitionId: z.string(),
  periodId: z.string(),
  weekDefinitionId: z.string(),
  state: z.enum(['maybe', 'forbidden']),
});
export const timeOffSetSchema = z.object({
  scope: timeOffSchema.shape.scope,
  scopeId: z.string(),
  state: timeOffSchema.shape.state.nullable(), // null clears the cells
  cells: z
    .array(
      timeOffSchema.pick({
        dayDefinitionId: true,
        periodId: true,
        weekDefinitionId: true,
      })
    )
    .min(1)
    .max(2000),
});
```

`get` returns only non-default cells; the client renders the full grid from the reference
data. `set` is an upsert, `state: null` deletes. A row/column bulk toggle is one call.

## Constraints

```ts
export const constraintSchema = z.object({
  id: z.uuid(),
  kind: z.string(),
  scopeType: z.enum([
    'school',
    'teacher',
    'class',
    'subject',
    'room',
    'lesson',
  ]),
  scopeIds: z.array(z.string()),
  params: z.record(z.string(), z.unknown()),
  strict: z.boolean(),
  enabled: z.boolean(),
  weekDefinitionId: z.string().nullable(),
  note: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const constraintWriteSchema = z
  .object({
    kind: z.enum(CONSTRAINT_KINDS), // from @filcdev/timetable
    scopeType: constraintSchema.shape.scopeType,
    scopeIds: z.array(z.string()).max(200),
    params: z.record(z.string(), z.unknown()),
    strict: z.boolean().default(true),
    enabled: z.boolean().default(true),
    weekDefinitionId: z.string().nullable().default(null),
    note: z.string().nullable().default(null),
  })
  .superRefine(validateParamsByKind); // zod schema per kind, from constraints.md
```

| Procedure            | Method + path                                                   |
| -------------------- | --------------------------------------------------------------- |
| `constraints.list`   | GET `/timetable/constraints?scopeType=&scopeId=&kind=&enabled=` |
| `constraints.create` | POST `/timetable/constraints`                                   |
| `constraints.update` | PUT `/timetable/constraints/{id}`                               |
| `constraints.delete` | DELETE `/timetable/constraints/{id}`                            |

`scopeType` and `kind` must agree (e.g. `teacher.*` needs `scopeType: 'teacher'`) →
`VALIDATION`.

## Campus (moved)

`campus.buildings.*`, `campus.classrooms.*`, `campus.classroomTypes.*`, paths
`/campus/...`, permission `campus:manage` for writes. Inputs, outputs and statuses are
copied from the navigator contract; this is a breaking rename for the mobile client, which
regenerates.

Two exceptions from the repo audit (`validation.md` V3):

- `timetable.classrooms.getAll` becomes `campus.classrooms.list`; every Iris call site
  switches.
- `timetable.classrooms.getAvailable` **stays at its current path**. It depends on the
  timetable, moved lessons and a date, so it is timetable logic.

`campus.classrooms.*` reuses `classroomSelectSchema` from the moved
`domains/campus/classroom.ts`.

## Settings

```ts
export const timetableSettingSchema = z.object({
  longBreakMinutes: z.number().int().min(0).max(120),
  latePeriodThreshold: z.number().int().min(1).max(20),
  defaultTeacherMaxPerDay: z.number().int().nullable(),
  defaultTeacherMaxPerWeek: z.number().int().nullable(),
});
```

`settings.get` (any authenticated editor), `settings.update` (`timetableSettings`).
Period, day and week CRUD stays under the existing tables:

| Procedure                  | Method + path                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------- |
| `settings.periods.list`    | GET `/timetable/settings/periods`                                                      |
| `settings.periods.replace` | PUT `/timetable/settings/periods` `{ periods: [{ id?, period, startTime, endTime }] }` |
| `settings.days.list`       | GET `/timetable/settings/days`                                                         |
| `settings.days.replace`    | PUT `/timetable/settings/days` `{ days: [{ id?, name, short, days }] }`                |
| `settings.weeks.list`      | GET `/timetable/settings/weeks`                                                        |

Weeks are canonical and repaired by the bootstrap; there is no week editing endpoint.

## Generation

```ts
export const generationSubsetSchema = z.object({
  cohortIds: z.array(z.string()).optional(),
  teacherIds: z.array(z.string()).optional(),
  classroomIds: z.array(z.string()).optional(),
  subjectIds: z.array(z.string()).optional(),
});

export const startGenerationSchema = z.object({
  timetableId: z.string(),
  mode: z.enum(['normal', 'draft']),
  complexity: z.enum(['normal', 'large', 'max']),
  subset: generationSubsetSchema.default({}),
  seed: z.number().int().optional(),
});

export const generationRunSchema = z.object({
  id: z.uuid(),
  timetableId: z.string(),
  mode: z.enum(['normal', 'draft', 'test']),
  complexity: z.enum(['normal', 'large', 'max']),
  status: z.enum(['queued', 'running', 'done', 'failed', 'cancelled']),
  progress: z.number().int(),
  placed: z.number().int(),
  total: z.number().int(),
  bestFitness: z.number().nullable(),
  hardViolations: z.number().int().nullable(),
  relaxedConstraintIds: z.array(z.uuid()),
  unplacedReasons: z.array(
    z.object({
      requirementId: z.string(),
      missing: z.number().int(),
      reason: z.enum([
        'no-slot',
        'teacher-busy',
        'class-busy',
        'room',
        'time-off',
        'block',
      ]),
    })
  ),
  trace: z.array(z.object({ generation: z.number(), fitness: z.number() })),
  violations: z.array(violationSchema),
  seed: z.number().int(),
  error: z.string().nullable(),
  startedAt: z.date().nullable(),
  finishedAt: z.date().nullable(),
});
```

| Procedure | Method + path                            | Input                                           | Output                              |
| --------- | ---------------------------------------- | ----------------------------------------------- | ----------------------------------- |
| `start`   | POST `/timetable/generation`             | `startGenerationSchema`                         | `generationRunSchema` (202)         |
| `test`    | POST `/timetable/generation/test`        | `startGenerationSchema.omit({complexity:true})` | `generationRunSchema`               |
| `list`    | GET `/timetable/generation`              | `{ timetableId }`                               | `listResponse(generationRunSchema)` |
| `get`     | GET `/timetable/generation/{id}`         | `{ id }`                                        | `generationRunSchema`               |
| `result`  | GET `/timetable/generation/{id}/result`  | `{ id }`                                        | `{ placements: placementSchema[] }` |
| `cancel`  | POST `/timetable/generation/{id}/cancel` | `{ id }`                                        | `generationRunSchema`               |
| `apply`   | POST `/timetable/generation/{id}/apply`  | `{ id }`                                        | `placementResultSchema`             |

The run row's internal columns (`subset`, `userId`, `baseVersion`, `createdAt`) are not
returned by `get`/`list`; `result` exposes the placements of a `done` run for the editor's
preview and answers an empty list for any other status, so a cancelled run never previews.
`apply` consumes the same stored result server-side.

`apply` replaces every unlocked placement with a `requirementId` in the run's timetable
with the run's result, keeps locked and legacy cards, bumps `version`, and releases
nothing (the lock stays with the editor until it leaves).

## Timetables

Existing: `list`, `latestValid`, `valid`, `update`, `delete`, `previewDelete`.
`timetableSelectSchema` gains `status` and `version`.

- `latestValid` filters `status = 'published'` and answers `null` when there is none (its
  output becomes `.nullable()`; the public hook already handles null).
- `valid` filters `status = 'published'` too.
- `update`, `delete`, `previewDelete` are re-guarded with `timetableEdit` /
  `timetablePublish` in place of the deleted `import:timetable`.
- `delete` refuses a `published` row (`CONFLICT`); archive or unpublish first.
- `cleanupOrphanedCohorts` and its UI action are removed (`validation.md` V8).

| Procedure     | Method + path                                  | Input                        | Output                        |
| ------------- | ---------------------------------------------- | ---------------------------- | ----------------------------- |
| `publish`     | POST `/timetable/timetables/{id}/publish`      | `{ id, validFrom?, force? }` | `timetableSchema`             |
| `createDraft` | POST `/timetable/timetables/{id}/draft`        | `{ id }`                     | `timetableSchema`             |
| `duplicate`   | POST `/timetable/timetables/{id}/duplicate`    | `{ id, name? }`              | `timetableSchema` (201)       |
| `statistics`  | GET `/timetable/timetables/{id}/statistics`    | `{ id }`                     | `statisticsSchema`            |
| `lock`        | POST `/timetable/timetables/{id}/lock`         | `{ id }`                     | `lockStateSchema`             |
| `heartbeat`   | POST `/timetable/timetables/{id}/heartbeat`    | `{ id }`                     | `lockStateSchema`             |
| `unlock`      | POST `/timetable/timetables/{id}/unlock`       | `{ id }`                     | `lockStateSchema`             |
| `forceUnlock` | POST `/timetable/timetables/{id}/force-unlock` | `{ id }`                     | `lockStateSchema`             |
| `exportKreta` | GET `/timetable/timetables/{id}/export/kreta`  | `{ id }`                     | `z.file()`                    |
| `exportAsc`   | GET `/timetable/timetables/{id}/export/asc`    | `{ id }`                     | `z.file()`                    |
| `nameReport`  | GET `/timetable/timetables/{id}/name-report`   | `{ id }`                     | `listResponse(nameRowSchema)` |

`publish` rejects with `CONFLICT` when strict violations exist and `force` is false; the
violation codes travel in the message, and the full list comes from the editor payload.
It archives the previous published row, clears the draft's `sourceTimetableId`, releases
the edit lock, remaps substitutions dated on or after `validFrom` to the new cards, and
ensures `cohort_timetable_mtm` rows for every cohort (`pipeline.md`, `validation.md`
V7/V9). `publish` defaults `validFrom` to today (the new timetable starts when it is
published). `createDraft` and `duplicate` copy the timetable header (without a validity
window), its placements and their cohort links; requirements, time-off, constraints and
settings are school-wide rows without a `timetableId`, so the draft shares them by design.
`delete` refuses a `published` row (`CONFLICT`): archive or unpublish first.

```ts
export const lockStateSchema = z.object({
  locked: z.boolean(),
  userId: z.uuid().nullable(),
  userName: z.string().nullable(),
  acquiredAt: z.date().nullable(),
  stale: z.boolean(), // heartbeat older than 2 minutes
});

export const statisticsSchema = z.object({
  teachers: z.array(teacherStatSchema),
  classes: z.array(classStatSchema),
  rooms: z.array(roomStatSchema),
  subjects: z.array(subjectStatSchema),
  totals: z.object({
    cards: z.number(),
    periods: z.number(),
    violationsHard: z.number(),
    violationsSoft: z.number(),
    unplaced: z.number(),
  }),
});

export const teacherStatSchema = z.object({
  id: z.string(),
  name: z.string(),
  cards: z.number(),
  periods: z.number(),
  days: z.number(),
  gaps: z.number(),
  maxGapsPerDay: z.number(),
  firstPeriod: z.number().nullable(),
  lastPeriod: z.number().nullable(),
  longestRun: z.number(),
  buildings: z.number(),
});
export const classStatSchema = teacherStatSchema.extend({
  cohortId: z.string(),
});
export const roomStatSchema = z.object({
  id: z.string(),
  name: z.string(),
  cards: z.number(),
  usedPeriods: z.number(),
  freePeriods: z.number(),
  utilisation: z.number(),
});
export const subjectStatSchema = z.object({
  id: z.string(),
  name: z.string(),
  periods: z.number(),
  classes: z.number(),
  teachers: z.number(),
  perClass: z.array(z.object({ cohortId: z.string(), periods: z.number() })),
});
```

## Import

```ts
export const importPreviewSchema = z.object({
  kind: z.enum(['subjects', 'classes', 'teachers', 'rooms']),
  format: z.enum(['tsv', 'csv', 'xlsx']),
  data: z.file(),
});

export const importRowSchema = z.object({
  index: z.number().int(),
  values: z.record(z.string(), z.string()),
  match: z.enum(['new', 'existing', 'conflict']),
  error: z.string().nullable(),
});
```

`preview` → `{ rows: importRowSchema[], summary: { new, existing, conflict, invalid } }`.
`commit` takes `{ kind, rows: importRowSchema[] }` and upserts by normalized name,
skipping `conflict` rows. Limits: 10 MB, 5 000 rows.

## Activity log

Every write handler that changes curriculum, placements, constraints, time-off, settings,
publishing or generation calls `recordActivity` with `action`, `entityType`, `entityId` and
`metadata` (counts, not payloads). Publishing records the timetable id and the teacher
notification count; `forceUnlock` records both user ids. This mirrors the existing import
and moved-lesson behaviour.

## OpenAPI

`bun run openapi:generate` after every contract change; `bun run openapi:check` must pass;
the document is committed. The lesson read endpoints keep their current shape, so existing
clients survive.
