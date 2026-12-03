# Core package — `@filcdev/timetable`

Pure TypeScript: no database, no React, no DOM, no Node built-ins, no runtime
dependencies. Runs in Bun, the browser and tests.

```
packages/timetable/src/
  index.ts         public surface
  types.ts         model and wire types
  count.ts         count-per-week syntax          (aSc §12.3)
  weeks.ts         WeekMask
  model.ts         buildModel(), derived indexes
  constraints/     kinds.ts, registry.ts, validators/*.ts
  evaluate.ts      evaluate(), score()
  slots.ts         legal slots, room suggestions, placement candidates
  generator/       seed.ts, genome.ts, ga.ts, local.ts, index.ts
  fixtures.ts      test helpers
packages/timetable/test/
```

## Count-per-week syntax

```ts
export function parseCount(input: string): number[]; // throws on invalid
export function formatCount(blocks: readonly number[]): string;
```

Rules, matching every example in the aSc manual:

| Input                                    | Result                                                                             |
| ---------------------------------------- | ---------------------------------------------------------------------------------- |
| `=` + digits                             | that many singles (`=21` → 21 × 1)                                                 |
| digits containing `0` or `9`, value 1–30 | that many singles (`20` → 20 × 1)                                                  |
| single digit 1–8                         | that many singles (`3` → `[1,1,1]`)                                                |
| digit 2–8 followed by `*`                | one block (`2*` → `[2]`)                                                           |
| two or more digits, all 1–8              | a sequence of block lengths (`22` → `[2,2]`, `221` → `[2,2,1]`, `322` → `[3,2,2]`) |

`formatCount` is the inverse: all singles → `3` when there are at most 8, otherwise
`=<n>` (`=12`, `=21`), one block → `2*`,
a mixed sequence → `221`. Round-trip is tested for every documented case.

## Types

```ts
export type Id = string;

export type Day = { id: Id; name: string; short: string; index: number };
export type Period = {
  id: Id;
  period: number;
  startTime: string;
  endTime: string;
};
export type Week = { id: Id; name: string; short: string; mask: WeekMask };

export type Cohort = {
  id: Id;
  name: string;
  short: string;
  schoolYear: number;
  /** Home rooms; empty when the class has none. */
  classroomIds: readonly Id[];
};
export type Division = { id: Id; cohortId: Id; name: string; order: number };
export type Group = {
  id: Id;
  cohortId: Id;
  divisionId: Id | null;
  name: string;
  order: number;
  entireClass: boolean;
  studentCount: number;
};
export type Teacher = {
  id: Id;
  firstName: string; // surname
  lastName: string; // given names
  short: string;
  color: string | null;
};
export type Subject = { id: Id; name: string; short: string };
export type Classroom = {
  id: Id;
  name: string;
  short: string;
  building_id: Id;
  type_id: Id | null;
  capacity: number | null;
};
export type ClassroomType = { id: Id; name: string };

export type Requirement = {
  id: Id;
  schoolYear: number;
  subjectId: Id;
  cohortIds: readonly Id[];
  groupIds: readonly Id[];
  teacherIds: readonly Id[]; // empty allowed
  blockLengths: readonly number[];
  weekDefinitionId: Id;
  allowedClassroomIds: readonly Id[];
  requiredRoomTypeId: Id | null;
  minCapacity: number | null;
  pinnedDayId: Id | null;
  pinnedPeriodId: Id | null;
  priority: number;
  notes: string | null;
};

export type Placement = {
  id: Id;
  requirementId: Id | null;
  subjectId: Id | null;
  dayDefinitionId: Id;
  periodId: Id;
  weekDefinitionId: Id;
  cohortIds: readonly Id[];
  groupIds: readonly Id[];
  teacherIds: readonly Id[];
  classroomIds: readonly Id[];
  locked: boolean;
};

export type PlannedPlacement = Omit<Placement, 'id'> & { key: string };

export type TimeOff = {
  scope: 'class' | 'teacher' | 'subject' | 'room';
  scopeId: Id;
  dayDefinitionId: Id;
  periodId: Id;
  weekDefinitionId: Id;
  state: 'maybe' | 'forbidden';
};

export const CONSTRAINT_KINDS = [
  'teacher.maxPerDay' /* …all 30, see constraints.md… */,
] as const;
export type ConstraintKind = (typeof CONSTRAINT_KINDS)[number];

export type Constraint = {
  id: Id;
  kind: ConstraintKind;
  scopeType: 'school' | 'teacher' | 'class' | 'subject' | 'room' | 'lesson';
  scopeIds: readonly Id[];
  params: Readonly<Record<string, unknown>>;
  strict: boolean;
  enabled: boolean;
  weekDefinitionId: Id | null;
};
```

## Text helpers

```ts
// src/text.ts — used by the group picker and the bootstrap
export const normalizeName = (value: string): string;
export const normalizeEmail = (value: string): string;
export const deriveDivisionLabel = (name: string, entireClass: boolean): string | null;
```

These move here from the deleted `@filcdev/timetable-import` package; the group handler
and the bootstrap import them from `@filcdev/timetable` (`validation.md` V4).

## Building a model

```ts
export type ModelInput = {
  cohorts: readonly Cohort[];
  divisions: readonly Division[];
  groups: readonly Group[];
  teachers: readonly Teacher[];
  subjects: readonly Subject[];
  classrooms: readonly Classroom[];
  classroomTypes: readonly ClassroomType[];
  days: readonly Day[];
  periods: readonly Period[];
  weeks: readonly Week[];
  requirements: readonly Requirement[];
  placements: readonly Placement[];
  timeOff: readonly TimeOff[];
  constraints: readonly Constraint[];
};

export type TimetableModel = {
  /** The input, with defaults filled in. */
  cohorts: Map<Id, Cohort>;
  divisions: Map<Id, Division>;
  groups: Map<Id, Group>;
  teachers: Map<Id, Teacher>;
  subjects: Map<Id, Subject>;
  classrooms: Map<Id, Classroom>;
  classroomTypes: Map<Id, ClassroomType>;
  days: readonly Day[]; // sorted, index = day index
  periods: readonly Period[]; // sorted by period number
  weeks: Map<Id, Week>;
  requirements: Map<Id, Requirement>;
  placements: readonly Placement[];
  timeOff: readonly TimeOff[];
  constraints: readonly Constraint[];
  /** Derived once: the education block for every class. */
  educationBlock: Map<
    Id,
    { earliest: number; latest: number; minPerDay: number; maxPerDay: number }
  >;
  /** `weekDefinitionId` → mask, and the three canonical ids by mask. */
  weekMask: Map<Id, WeekMask>;
  weekIdByMask: Record<WeekMask, Id>;
};

export function buildModel(input: ModelInput): TimetableModel;
```

`buildModel` indexes everything once (by id, by slot, by scope), sorts days and periods,
maps `weekDefinitionId → mask`, fills a missing education block with the auto-derived one
(§`class.educationBlock`), and returns a model the validators only read. The server and
the editor call the same function (`api.md`, `editor.md`).

## Derived helpers

```ts
export const blocksOf = (r: Requirement): readonly number[] => r.blockLengths;
export const periodsPerWeek = (r: Requirement): number =>
  r.blockLengths.reduce((sum, n) => sum + n, 0);

export function weekMaskOf(
  model: TimetableModel,
  weekDefinitionId: Id
): WeekMask;
export function weekIdForMask(model: TimetableModel, mask: WeekMask): Id;
export function periodIndexOf(model: TimetableModel, periodId: Id): number;
export function dayIndexOf(model: TimetableModel, dayId: Id): number;
export function periodNumberOf(model: TimetableModel, periodId: Id): number;

/** Students a requirement serves, or null when no group has a count. */
export function capacityNeed(
  model: TimetableModel,
  r: Requirement
): number | null;
```

`weekMaskOf`, `periodIndexOf` and `dayIndexOf` throw on an unknown id: a model containing
one is a bug in `buildModel`'s input, not a case to handle.

## Violations

```ts
export type Violation = {
  /** `clash.teacher`, `unplaced`, or a constraint kind such as `subject.maxPerDay`. */
  code: string;
  severity: 'hard' | 'soft' | 'info';
  weight: number;
  params: Record<string, string | number>;
  placementIds: readonly Id[];
  requirementId: Id | null;
  /** Set when the violation comes from a configured constraint. */
  constraintId: Id | null;
};
```

Inherent codes: `clash.teacher`, `clash.cohort`, `clash.room`, `block.broken`,
`pin.unsatisfied`, `room.unsuitable`, `timeOff.forbidden`, `timeOff.maybe`, `unplaced`,
`overplaced`. Every other code is a constraint kind, so the i18n key is predictable:
`timetable.violation.<code>`.

## Constraint kinds

The 30 kinds, their exact params and their rules are specified in
[`constraints.md`](constraints.md). This package only knows the discriminated union:

```ts
export const CONSTRAINT_KINDS = [
  'teacher.maxPerDay',
  'teacher.maxPerWeek',
  'teacher.maxConsecutive',
  'teacher.maxDaysPerWeek',
  'teacher.maxWindowsPerDay',
  'teacher.firstPeriodMax',
  'teacher.lastPeriodMax',
  'teacher.minFreePerPeriod',
  'class.educationBlock',
  'class.maxPerDay',
  'class.maxGapsPerDay',
  'class.groupsStartTogether',
  'class.groupsEndTogether',
  'subject.maxPerDay',
  'subject.spreadOverWeek',
  'subject.notOnConsecutiveDays',
  'subject.forbiddenDays',
  'subject.timeWindow',
  'subject.notAfterSubject',
  'subject.notSameDayAs',
  'subject.parallelWith',
  'subject.samePeriodAcrossClasses',
  'subject.blockNotOverBreak',
  'subject.maxInArea',
  'room.maxDaysPerWeek',
  'room.minCapacity',
  'building.maxPerDay',
  'building.maxTransfersPerDay',
  'lesson.forbiddenDays',
  'lesson.sameRoomPerWeek',
] as const;
```

Each kind has a `paramsSchema` (zod) and a `validate(model, row, indexes)` function in
`src/constraints/validators/<kind>.ts`; the registry maps the kind to both. Adding a kind
means adding one file and one registry line — never a second switch statement.

## Evaluation

```ts
export type WeightTable = Readonly<Record<string, number>>;

export type FitnessSummary = {
  hardPenalty: number;
  softScore: number;
  /** `hardPenalty * 1_000 + softScore`. */
  fitness: number;
};

export function evaluate(
  model: TimetableModel,
  weights?: WeightTable
): Violation[];
export function diagnose(model: TimetableModel): Violation[]; // severity 'info'
export function score(violations: readonly Violation[]): FitnessSummary;
```

`diagnose` implements the seven input warnings in `constraints.md`; it does not depend on
placements, so an empty timetable still reports an overbooked teacher.

`evaluate` runs in one pass plus one pass per constraint:

1. Build occupancy (teacher/cohort/room per `day|period`), then emit inherent clashes.
   `clash.cohort` is suppressed when two cards of one cohort name disjoint groups of the
   same division, either side is a whole-class group, or neither group carries a student
   count. `clash.teacher` is suppressed for one class and subject taught by the same
   teacher in one slot (room supervision).
2. Per card: forbidden time-off, `maybe` time-off, room suitability, block membership.
3. Per requirement: `unplaced` (`sum(blockLengths) - cards`), `overplaced`, block runs
   (maximal consecutive runs must be partitionable into the requirement's block lengths),
   pin, room rules.
4. Per enabled constraint, in registration order: run its validator against the indexes.
   Its `strict` flag sets `severity`.
5. Sort by severity, then code, then ids, so reports are stable and diffable.

`score`: `hardPenalty * 1_000 + softScore`, with hard violations counted by weight.

## Slots

```ts
export function legalSlots(model, requirement, opts?): SlotCandidate[];
export function canPlace(model, candidate, opts?): Violation[];
export function suggestRooms(model, requirementId, slot): Classroom[];
export function placementCandidates(model, slot, limit?): Requirement[];
```

`legalSlots` is the only legal-slot enumerator in the codebase; the generator, the
right-click "what fits here" list and the drag preview all use it. `placementCandidates`
answers the aSc "right-click an empty position" gesture.

## Generator

The algorithm is specified in [`generator.md`](generator.md). The package exports:

```ts
export function generate(
  model: TimetableModel,
  options: GeneratorOptions
): GenerationResult;
export type {
  GeneratorOptions,
  GenerationMode,
  GenerationSubset,
  GenerationResult,
  UnplacedReason,
} from './generator/types';
```

`core.md` owns the model and the evaluation; `generator.md` owns how the search walks it.

## Tests

The exact test matrix and the acceptance walkthroughs live in
[`testing.md`](testing.md). Two rules apply here:

- no `Math.random`, `Date.now`, `new Date` or `performance.now` outside the injected clock;
- the fixture's own cards must evaluate to zero violations, or the fixture is wrong.
