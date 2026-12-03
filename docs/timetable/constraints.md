# Constraints — exact semantics

Every rule the engine can enforce, with its exact parameters, algorithm, violation output
and tests. This file is normative: `core.md` defines the types, this file defines the
behaviour.

## Common contract

```ts
export type ConstraintKind = /* the 30 kinds below */;
export type Strictness = 'strict' | 'relaxable';

export type ConstraintRow = {
  id: string;
  kind: ConstraintKind;
  scopeType: 'school' | 'teacher' | 'class' | 'subject' | 'room' | 'lesson';
  scopeIds: string[]; // entity ids; empty only for scopeType 'school'
  params: Record<string, unknown>; // typed per kind
  strict: boolean;
  enabled: boolean;
  weekDefinitionId: string | null;
};

export type Violation = {
  code: string; // inherent code, or the constraint kind
  severity: 'hard' | 'soft' | 'info';
  weight: number;
  params: Record<string, string | number>;
  placementIds: string[];
  requirementId: string | null;
  constraintId: string | null;
};
```

- `strict: true` → `severity: 'hard'`. `strict: false` → `'soft'`. `info` exists only for
  diagnostics (`diagnose()`), never for constraints.
- Every validator receives the evaluated model plus prebuilt indexes:
  `cardsByRequirement`, `cardsByCohort`, `cardsByTeacher`, `cardsByRoom`,
  `cardsBySubject`, `slotsByCohort`, `slotsByTeacher`, `runsByRequirement`, and
  `weekOf(card)`.
- A card occupies one period. A **run** is a maximal sequence of consecutive periods of one
  requirement in one day and one week (see `evaluate.md` rules). Block, pin and
  `blockNotOverBreak` rules work on runs.
- `weekOf(card)` = the mask of its week definition. A mask of `'11'` occupies both week A
  and week B; rules that say "per week" evaluate A and B separately and merge violations
  that have identical params and ids.

### Weights

`DEFAULT_WEIGHTS[kind]` (soft) and `DEFAULT_WEIGHTS[kind + '.strict']` (hard, used when the
row is strict). Every soft weight is 20 unless listed.

| Kind                              | Soft | Strict  |
| --------------------------------- | ---- | ------- |
| `teacher.maxPerDay`               | 40   | 250 000 |
| `teacher.maxPerWeek`              | 40   | 250 000 |
| `teacher.maxConsecutive`          | 30   | 250 000 |
| `teacher.maxDaysPerWeek`          | 20   | 200 000 |
| `teacher.maxWindowsPerDay`        | 40   | 200 000 |
| `teacher.firstPeriodMax`          | 15   | 200 000 |
| `teacher.lastPeriodMax`           | 15   | 200 000 |
| `teacher.minFreePerPeriod`        | 30   | 300 000 |
| `class.educationBlock`            | 40   | 300 000 |
| `class.maxPerDay`                 | 30   | 250 000 |
| `class.maxGapsPerDay`             | 40   | 200 000 |
| `class.groupsStartTogether`       | 25   | 200 000 |
| `class.groupsEndTogether`         | 25   | 200 000 |
| `subject.maxPerDay`               | 30   | 200 000 |
| `subject.spreadOverWeek`          | 25   | 150 000 |
| `subject.notOnConsecutiveDays`    | 20   | 150 000 |
| `subject.forbiddenDays`           | 30   | 250 000 |
| `subject.timeWindow`              | 20   | 200 000 |
| `subject.notAfterSubject`         | 20   | 150 000 |
| `subject.notSameDayAs`            | 20   | 150 000 |
| `subject.parallelWith`            | 30   | 250 000 |
| `subject.samePeriodAcrossClasses` | 30   | 250 000 |
| `subject.blockNotOverBreak`       | 20   | 150 000 |
| `subject.maxInArea`               | 20   | 150 000 |
| `room.maxDaysPerWeek`             | 15   | 150 000 |
| `room.minCapacity`                | 20   | 100 000 |
| `building.maxPerDay`              | 20   | 150 000 |
| `building.maxTransfersPerDay`     | 20   | 150 000 |
| `lesson.forbiddenDays`            | 30   | 250 000 |
| `lesson.sameRoomPerWeek`          | 20   | 100 000 |

Inherent codes: `clash.teacher` 1 000 000, `clash.cohort` 1 000 000, `clash.room`
1 000 000, `pin.unsatisfied` 1 000 000, `timeOff.forbidden` 500 000, `block.broken`
400 000, `room.unsuitable` 300 000, `unplaced` 2 000 000 per period, `overplaced`
100 000 per period. `timeOff.maybe` is soft, 50.

## Inherent rules (always on)

### `clash.teacher`

Two cards share a teacher, the same day, the same period, and their masks overlap.
One violation per pair, `params: { teacherId, teacherName, day, period }`.

One teacher in two cards of the same class and subject in one slot is room supervision
(two lab halves), not a double booking; v0 does not model supervision and suppresses
that pair.

### `clash.room`

Two cards share a room, same slot, masks overlap. One per pair, `params: { classroomId,
classroomName, day, period }`.

### `clash.cohort`

Two cards share a cohort, same slot, masks overlap, and their students overlap.

`studentsOverlap(a, b, cohortId)`:

```
ga = groups of a in that cohort; gb = groups of b in that cohort
if ga or gb is empty            -> true            (whole class)
if ga and gb share a group      -> true
if some group in ga is entireClass or in gb -> true
if every group in ga and gb has studentCount 0 -> false (membership unknown)
divisionsA = { divisionId of ga }; divisionsB = { divisionId of gb }
if divisionsA ∩ divisionsB ≠ ∅  -> false (same division, different groups)
otherwise                        -> true (different divisions may share students)
```

aSc exports often omit `studentcount`; without membership we cannot prove two distinct
groups share a student, and the school schedules separate divisions in parallel.

One per pair, `params: { cohortId, cohortName, day, period }`.

### `timeOff.forbidden` / `timeOff.maybe`

For every card, for every scope entity it carries (class, teacher, subject, room), if a
`time_off` cell exists at that day/period and its week mask overlaps the card's, emit:

- `forbidden` → hard violation, `params: { scope, scopeId, scopeName, day, period }`;
- `maybe` → soft violation, same params.

A card without a teacher skips the teacher scope; without a room, the room scope. A card
with two rooms is checked for each. One violation per offending cell, deduplicated by
`(scope, scopeId)`.

### `block.broken`

For each requirement:

1. Compute `total = sum(blockLengths)` and `placed = cards.length`.
2. Per week (A and B), per day: collect the periods of the requirement's cards, sort them,
   and split into maximal consecutive runs.
3. For every run of length `L`, check that the multiset of `blockLengths` can be
   partitioned into parts that sum to the runs' lengths. Concretely: greedily take the
   largest remaining block that fits the remaining run length; if the run cannot be
   reduced to 0, the run is broken.
4. Emit one violation per broken run, `params: { day, week, runLength, firstPeriod }`.

A run may merge several blocks (`[2,2]` in a run of 4 is legal). A run may not cross days
(cards cannot span days).

### `pin.unsatisfied`

When a requirement has `pinnedDayId` and `pinnedPeriodId`, one card of that requirement
must exist at exactly that day and period, and the run starting there must begin at the
pin. If no card exists, one violation, `params: { day, period }`.

### `room.unsuitable`

Per card:

```
requiresRoom = allowedClassroomIds.length > 0 || requiredRoomTypeId !== null || minCapacity !== null
if card.classroomIds.length === 0 -> violation iff requiresRoom
for each room:
  unknown                                  -> violation
  allowed list non-empty and room not in it -> violation
  requiredRoomTypeId and room.type_id !== it -> violation
  minCapacity and room.capacity !== null and room.capacity < minCapacity -> violation
```

One violation per card, `params: { reason: 'missing' | 'not-allowed' | 'wrong-type' |
'too-small', classroomId? }`. Capacity is compared to `minCapacity`, not to the class size
(class sizes are unreliable).

### `unplaced` / `overplaced`

`missing = total - placed`. `missing > 0` → one violation, `params: { missing }`.
`missing < 0` → `overplaced`, `params: { extra }`.

## Teacher

Scope: `teacher`, `scopeIds` = teacher ids.

### `teacher.maxPerDay` — `{ max: number }`

Per teacher, per week, per day: `cards.length > max` → one violation per day,
`params: { teacherName, day, count, max }`.

### `teacher.maxPerWeek` — `{ max: number }`

Per teacher, per week: count of cards (`'11'` counts in both weeks) `> max` → one
violation, `params: { teacherName, count, max }`.

### `teacher.maxConsecutive` — `{ max: number }`

Per teacher, per week, per day: longest run of consecutive periods `> max` → one violation
per run, `params: { teacherName, day, length, max, firstPeriod }`.

### `teacher.maxDaysPerWeek` — `{ max: number }`

Distinct days with at least one card `> max` → one violation,
`params: { teacherName, days, max }`.

### `teacher.maxWindowsPerDay` — `{ max: number }`

For each day: `windows = (last - first + 1) - count`; if `windows > max` → violation,
`params: { teacherName, day, windows, max }`.

### `teacher.firstPeriodMax` — `{ period: number }`

First card of a day at a period number `> period` → violation per day,
`params: { teacherName, day, firstPeriod, max }`.

### `teacher.lastPeriodMax` — `{ period: number }`

Last card of a day `> period` → violation per day,
`params: { teacherName, day, lastPeriod, max }`.

### `teacher.minFreePerPeriod` — `{ min: number }` (scope `school`)

For every day/period/week: count teachers with at least one card; free = all teachers −
busy. `free < min` → one violation, `params: { day, period, free, min }`.

## Class

Scope: `class`, `scopeIds` = cohort ids.

### `class.educationBlock` — `{ earliest, latest, minPerDay, maxPerDay }`

When a class has no row, the engine derives: `minPerDay = floor(load / teachingDays)`,
`maxPerDay = ceil(load / teachingDays)`, `earliest = the lowest period number the class
actually uses`, `latest = the highest period number it uses` (defaults `1` and the last
period in use when the class has no cards). `load = sum of requirement totals for the
class`. This keeps period 0 available when a class really uses it.

Per class, per week, per day:

- first period `< earliest` or last `> latest` → one violation with
  `params: { cohortName, day, reason: 'outside', firstPeriod?, lastPeriod? }`;
- count `< minPerDay` → `reason: 'too-few'`; `> maxPerDay` → `reason: 'too-many'`;
- a hole between first and last → `reason: 'gap'` with `params.period`, unless
  `class.maxGapsPerDay` allows it.

### `class.maxPerDay` — `{ max: number }`

Count per day `> max` → violation per day, `params: { cohortName, day, count, max }`.

### `class.maxGapsPerDay` — `{ max: number }`

Holes inside the day `> max` → violation per day, `params: { cohortName, day, gaps, max }`.
It also suppresses `class.educationBlock`'s `gap` reason: the union is "a class may have at
most `max` holes", so the engine emits gaps only when neither rule allows them.

### `class.groupsStartTogether` — `{}`

For a class with divisions: for each day and week, the first period of every group of the
same division must be equal. Mismatch → one violation per division/day,
`params: { cohortName, divisionName, day }`.

### `class.groupsEndTogether` — `{}`

Same for the last period.

## Subject

Scope: `subject`, `scopeIds` = subject ids. `params.cohortIds` narrows to those classes;
absent means every class that has the subject.

### `subject.maxPerDay` — `{ max: number, cohortIds?: string[] }`

Per class, per day, per week: count of the subject's cards `> max` → violation,
`params: { cohortName, subjectName, day, count, max }`.

### `subject.spreadOverWeek` — `{ minDayGap: number, cohortIds?: string[] }`

Per class, per week: take the day indexes of the subject's cards (each day counted once).
For every pair of consecutive used days, `later - earlier < minDayGap` → one violation,
`params: { cohortName, subjectName, day1, day2, minDayGap }`.

### `subject.notOnConsecutiveDays` — `{ cohortIds?: string[] }`

Equivalent to `spreadOverWeek { minDayGap: 2 }`, kept as its own kind because it reads
better in the relations list. Implemented by delegating to the same function.

### `subject.forbiddenDays` — `{ dayIds: string[], cohortIds?: string[] }`

A card of the subject on a forbidden day → violation per card,
`params: { cohortName, subjectName, day }`.

### `subject.timeWindow` — `{ first: number, last: number, cohortIds?: string[] }`

A card outside `[first, last]` → violation per card,
`params: { cohortName, subjectName, day, period, first, last }`.

### `subject.notAfterSubject` — `{ otherSubjectId: string }`

Per class, per week, per day: a card of this subject at period `p` while the other subject
has a card at `p - 1` → violation, `params: { cohortName, subjectName, otherSubjectName,
day, period }`.

### `subject.notSameDayAs` — `{ otherSubjectId: string }`

Per class, per week, per day: both subjects have a card → one violation,
`params: { cohortName, subjectName, otherSubjectName, day }`.

### `subject.parallelWith` — `{ otherSubjectId: string }`

Per class, per week: the set of `(day, period)` slots of this subject must equal the set of
the other subject's slots in the same class. Missing on either side → one violation per
unmatched slot, `params: { cohortName, day, period, missing: 'this' | 'other' }`.

### `subject.samePeriodAcrossClasses` — `{ cohortIds: string[] }`

For the scoped subject, per day and week: the set of periods in each listed class must be
equal. The class with the most occurrences is the reference (ties: first by id); every
mismatching period → violation, `params: { day, period, cohortName, referenceCohortName }`.

### `subject.blockNotOverBreak` — `{}`

A run of the subject contains a period boundary whose break length (next `startTime` − this
`endTime`) is `>= longBreakMinutes` → one violation per run,
`params: { subjectName, day, firstPeriod, breakAfterPeriod, breakMinutes }`.

### `subject.maxInArea` — `{ dayIds: string[], first: number, last: number, max: number, cohortIds?: string[] }`

Per class, per week: count cards whose day is in `dayIds` (an empty array means every
day) and whose period is in `[first, last]`; `> max` → one violation,
`params: { cohortName, subjectName, count, max }`.

## Room

Scope: `room`, `scopeIds` = classroom ids.

### `room.maxDaysPerWeek` — `{ max: number }`

Distinct days with a card `> max` → violation,
`params: { classroomName, days, max }`.

### `room.minCapacity` — `{ capacity: number }`

A card in the room whose group's student count exceeds the room's capacity → violation per
card, `params: { classroomName, capacity, students }`. Student count = sum of the
requirement's groups' `studentCount`; skipped when it is 0. By default relaxable (aSc
treats capacity as a check, not a wall).

## Building

Scope: `class` or `teacher`. `scopeIds` = the entities.

### `building.maxPerDay` — `{ max: number }`

Distinct buildings per entity per day `> max` → violation,
`params: { name, day, buildings, max }`. Cards without a room are ignored.

### `building.maxTransfersPerDay` — `{ max: number }`

Count of consecutive cards (sorted by period) in different buildings `> max` → violation,
`params: { name, day, transfers, max }`. Cards without a room break the sequence.

## Lesson

Scope: `lesson`, `scopeIds` = requirement ids.

### `lesson.forbiddenDays` — `{ dayIds: string[] }`

A card of the requirement on a forbidden day → violation per card,
`params: { subjectName, day }`.

### `lesson.sameRoomPerWeek` — `{}`

All cards of the requirement that have a room must share one room → one violation listing
the distinct rooms, `params: { subjectName, rooms }`.

## Diagnostics (`diagnose`) — severity `info`

These run on the model, not on placements, so they work on an empty timetable. They never
affect the fitness score; the UI shows them in the verification panel as warnings.

| Code                     | Rule                                                                                                                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `diag.teacherOverbooked` | teacher's requirement load > available slots (days × periods in the teacher's allowed range, after time-off)                |
| `diag.classOverbooked`   | same for a class                                                                                                            |
| `diag.roomOverbooked`    | same for a room's required lessons                                                                                          |
| `diag.noTeacher`         | a requirement with an empty `teacherIds`                                                                                    |
| `diag.noRoomRule`        | a requirement whose subject has a lab-like room need but no room rule (only when a subject constraint asks for a room type) |
| `diag.divisionMismatch`  | a requirement's groups do not all belong to one division of one cohort                                                      |
| `diag.stalePin`          | a pinned day/period outside the class's education block                                                                     |

`teacherOverbooked` counts `periodsPerWeek`, so a teacher with 20 double lessons has 40
periods and is overbooked in a 35-slot week — exactly aSc's Advisor example.

## Test matrix

One test per kind. Each test builds the smallest model that violates the rule, asserts
exactly one violation with the expected `params`, flips `strict` and asserts the severity,
and then asserts zero violations on the corrective model. `subject.notOnConsecutiveDays`
also asserts equality with `spreadOverWeek {minDayGap: 2}`. `class.educationBlock` is
tested in both auto-derived and explicit forms. `diagnose` has one test per code.
