# Testing and acceptance

Three layers, plus a manual walkthrough per milestone. Nothing here is optional for the
milestone it belongs to.

## Layers

| Layer                   | Where                                          | Runs in                        | Covers                                                                                          |
| ----------------------- | ---------------------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------- |
| **Core unit**           | `packages/timetable/test`                      | `bun test`, no DB              | count syntax, model, every constraint kind, evaluate, slots, generator                          |
| **Handler integration** | `apps/chronos/src/modules/timetable/*.test.ts` | `bun test` with `DATABASE_URL` | save/version/lock/apply, curriculum ops, divisions, time-off, constraints, generation lifecycle |
| **UI**                  | `apps/iris/src/components/**/*.test.tsx`       | `bun test` with happy-dom      | lesson cell rendering, card stripes, conflict highlighting, reducer/undo                        |
| **Manual**              | the walkthrough below                          | local                          | the whole loop, print, feel                                                                     |

E2E is deliberately manual in v0; the app is local and the loop is what we are judging.

### Test database

Handler tests use a real Postgres (`pg-dispo start`), a database named
`filc_test_<suite>`, migrated once per suite and truncated between tests. `bun test
--isolate` per file. A suite skips itself with a clear message when `DATABASE_URL` is
absent, so `bun test` alone still runs the pure suites.

Fixtures: `packages/timetable/test/fixtures/asc-full-week.json` (the real timetable) and
`apps/chronos/src/modules/timetable/fixtures/mini-school.ts` (2 classes, 4 teachers, 3
rooms, 12 requirements) for handler tests.

The local app's draft comes from `bun run db:seed:timetable` in `apps/chronos` (with
`CHRONOS_DATABASE_URL` pointing at the local database): it upserts the fixture's base
data, then writes the `asc-full-week` draft with all 751 requirements, 1783 placements
and the lesson links. It is non-interactive and idempotent by timetable name — a rerun
replaces only that draft and its requirements, never users or other timetables — and it
is the way to get data into the editor until a draft can be created in the UI.

## Core unit tests

```
count.test.ts            every documented input, format round-trip, invalid inputs
weeks.test.ts            mask overlap table
model.test.ts            buildModel: sorting, defaults, education block derivation
clash.test.ts            teacher/cohort/room pairs, split exception (same division,
                         different division, whole class), joined classes
evaluate.test.ts         ordering, dedupe, the fixture's own cards → 0 violations
diagnose.test.ts         one test per diagnostic code
constraints/<kind>.test.ts  one file per kind: minimal violation, strict → hard,
                            relaxable → soft, corrected → none
slots.test.ts            block fits, cohort range, time-off, room rules, caching
generator.test.ts        determinism, locked/fixed, subset, draft mode, cancel,
                         unplaced reasons, placed/total
bench-2024-25.test.ts    fixture-clean check, gate 1 (seeded normal preset: 0 hard) and
                         gate 2 (scratch, 15 s: 0 hard, 0 unplaced)
```

The 30 constraint test files follow one template:

```ts
const model = mini({/* the smallest model that can violate the rule */});
const constraint = c(
  'subject.maxPerDay',
  { max: 1 },
  { scopeIds: ['math'], strict: true }
);
expect(evaluate(withConstraint(model, constraint))).toEqual([
  expect.objectContaining({
    code: 'subject.maxPerDay',
    severity: 'hard',
    params: {
      cohortName: '9.A',
      subjectName: 'Matematika',
      day: 'Kedd',
      count: 2,
      max: 1,
    },
  }),
]);
expect(
  evaluate(withConstraint(corrected(model), { ...constraint, strict: false }))
).toEqual([]);
```

## Handler integration tests

| File                 | Cases                                                                                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `placement.test.ts`  | payload shape; save without lock → `CONFLICT`; stale version → `CONFLICT`; structural error writes nothing; a clashing save succeeds and returns violations; published is never written; client ids accepted |
| `edit-lock.test.ts`  | acquire, second user → `CONFLICT`, heartbeat refresh, stale takeover, force unlock, release on publish                                                                                                       |
| `curriculum.test.ts` | upsertCell create/update/delete; split/join/unjoin; copy; group-in-cohort validation; block-length limits                                                                                                    |
| `division.test.ts`   | default divisions per class; rename keeps lessons; delete in use → `CONFLICT`; group reorder                                                                                                                 |
| `time-off.test.ts`   | upsert, bulk, clear, unique per cell, four scopes                                                                                                                                                            |
| `constraint.test.ts` | one create/update/delete per kind family; scope/kind mismatch → `VALIDATION`; unknown param → `VALIDATION`                                                                                                   |
| `generation.test.ts` | start without lock → `CONFLICT`; two runs → `CONFLICT`; progress lifecycle; cancel; apply keeps locked and legacy cards; apply on non-done → `CONFLICT`; restart fails a running row                         |
| `timetable.test.ts`  | publish archives the previous and notifies only changed teachers; publish with strict violations needs `force`; one published row; duplicate copies constraints and time-off; statistics counts              |
| `export.test.ts`     | xlsx column order and row expansion; XML round-trip                                                                                                                                                          |
| `import.test.ts`     | header aliases, duplicates, invalid rows, limits, transaction rollback                                                                                                                                       |
| `bootstrap.test.ts`  | idempotent on the production dump; report counts; assertions                                                                                                                                                 |

## UI tests

| File                       | Cases                                                                                |
| -------------------------- | ------------------------------------------------------------------------------------ |
| `lesson-grid.test.tsx`     | whole/divided/joined cell rendering; pink no-teacher; count parse hint; multi-select |
| `card.test.tsx`            | stripes, lock, week badges, colour-by                                                |
| `bottom-panel.test.tsx`    | unplaced chips derived from blocks; filters; verification rows                       |
| `editor-store.test.ts`     | move/place/remove, undo/redo, pending diff, preview replacement                      |
| `time-off-grid.test.tsx`   | cycle states, row/column bulk                                                        |
| `relation-dialog.test.tsx` | kind switch renders the right fields; invalid params blocked                         |
| `i18n.test.ts`             | en and hu key sets identical; every violation code has a key                         |

## Manual walkthroughs

### M1 — lesson grid

1. Start with an empty database, run the bootstrap on the 2024/25 export.
2. Open `/admin/timetable/lessons`. Every class has its requirements; totals per class
   match `sum(blockLengths)` from the fixture.
3. Type `221` into an empty cell, assign a teacher by letter, divide the class for a
   language subject, join two classes for a subject, then unjoin.
4. Open a teacher's contracts; the list matches the grid.
5. Import a subject list pasted from Excel; duplicates are recognised.

**Pass:** the grid reflects every operation after one round-trip, and the totals equal the
fixture.

### M2 — timetable

1. Open the draft of the fixture timetable.
2. The whole view renders all classes and cards; week 0/A/B switch correctly.
3. Drag a card to a free slot: auto room, no violation. Drag onto an occupied slot: swap.
4. Drag onto a forbidden slot: red stripe. Remove a card to the bottom panel: it appears as
   an unplaced chip.
5. Undo/redo the last five operations. Save. Reload: identical.
6. Open a second browser as another user: the edit lock refuses and names the holder.
7. Compare with last saved after moving one card: exactly one highlighted.
8. Print one class and the whole school.

**Pass:** all of the above, and reloading the saved draft yields zero violations when the
cards are the fixture's.

### M3 — constraints

1. Set a teacher's Friday to forbidden; the cards on Friday turn red.
2. Set a class's education block to 1–7; the generator starts that class no earlier and no
   later.
3. Add `subject.notOnConsecutiveDays` for a language; verification lists the pairs.
4. Add `teacher.maxConsecutive { max: 4 }` strict; verification reports the long run.
5. Add the same relation relaxable: the run reports as soft and the generator reports it as
   relaxed.

**Pass:** every relation kind can be created, listed, edited and deleted, and verification
matches a manual check on the fixture.

### M4 — generator

1. `F5` → Test on one class. The dialog reports success or the unplaced requirements and
   reasons.
2. Draft generation on the whole school: completes, cards appear in preview, no constraint
   violations reported.
3. Normal generation on `Normál`: completes under 60 s, zero hard violations, zero
   unplaced. Accept.
4. Start a `Nagy` run, cancel after 10 s: the run is cancelled, the draft is untouched.
5. Apply a run, then verify: the relaxed list is empty on the fixture.

**Pass:** the four steps plus the benchmark gates.

### M5 — parity extras

1. Publish the generated week. The public page shows it; the previous week is archived.
2. Export to KRÉTA: open in LibreOffice, eight columns, expected row count.
3. Export to aSc XML, re-import into aSc (manual check once).
4. Statistics for a teacher match a manual count of cards, gaps, first/last period.
5. Print all five sheet types.
6. Duplicate the timetable, compare the copy, delete it.

**Pass:** every export opens in its target tool; the statistics match.

## Performance budgets

| Operation                                   | Budget                          |
| ------------------------------------------- | ------------------------------- |
| `placements.getForTimetable` (2 200 cards)  | ≤ 1.5 s local                   |
| first paint of the whole view               | ≤ 1.0 s after data              |
| one drag + drop (client)                    | ≤ 16 ms per frame, no long task |
| save round-trip (100 changes)               | ≤ 300 ms                        |
| `curriculum.grid` (35 classes, 800 lessons) | ≤ 500 ms                        |
| evaluate per individual (2 200 cards)       | ≤ 8 ms                          |
| generation `Normál`                         | ≤ 60 s                          |
| xlsx export                                 | ≤ 2 s                           |

A budget that cannot be met is recorded in `README.md` with the measured number; it is not
silently dropped.

## Commands

```bash
bun install
bun fmt
bun lint
bun typecheck
bun run build
bun run test                      # turbo, all suites
cd packages/timetable && bun test
cd apps/chronos && bun test --isolate ./src/utils ./src/modules/timetable ./src/modules/theme ./src/modules/notifications
cd apps/iris && bun test
```

The package scripts must match: `apps/chronos/package.json` `test` gains
`./src/modules/timetable`; `packages/timetable/package.json` gains `"test": "bun test"`
and `"typecheck": "tsc"` so turbo sees it (`validation.md` V15).

CI runs the pure suites always; the handler suite runs when `DATABASE_URL` is configured.

## Release gate (H02)

On the full-week fixture:

1. Bootstrap from the real export.
2. Emit the fixture's own cards as a draft.
3. Verify: zero violations of any kind (hard or soft configured ones may exist only where the
   real timetable genuinely violates one — those are listed and accepted explicitly).
4. Generate from scratch with `Normál`: zero hard, zero unplaced.
5. Publish, export to KRÉTA, open the file.
6. Print a class sheet.

Only then is parity claimed for that milestone set, and only then does the local-only
restriction get revisited.
