# Timetable — implementation spec

Status: rewritten after a full parity review against the aSc TimeTables manual (248 pp.)
and the Hungarian aScÓrarend manual. **This is a v0: it stays local until parity is
reached, and the switch-over is far away.** Scope decisions in
[`decisions.md`](decisions.md); aSc behaviour in [`parity.md`](parity.md).

| File                               | Read it when                                               |
| ---------------------------------- | ---------------------------------------------------------- |
| [`parity.md`](parity.md)           | you need to know how aSc behaves and what the users expect |
| [`decisions.md`](decisions.md)     | you need the answer to "why is it like this"               |
| [`database.md`](database.md)       | touching Drizzle schemas, migrations, bootstrap            |
| [`api.md`](api.md)                 | touching contracts, wire schemas, Chronos handlers         |
| [`core.md`](core.md)               | touching `@filcdev/timetable` — model, evaluation, slots   |
| [`constraints.md`](constraints.md) | the exact rule, params and output of every constraint      |
| [`generator.md`](generator.md)     | the hybrid engine, presets, determinism, benchmarks        |
| [`editor.md`](editor.md)           | Iris routes, geometry, drag state machine, print           |
| [`testing.md`](testing.md)         | test matrix, walkthroughs, budgets, release gate           |
| [`validation.md`](validation.md)   | the repo audit: findings, fixes, unverifiable assumptions  |
| [`validation.md`](validation.md)   | the repo audit: findings, fixes, unverifiable assumptions  |
| [`pipeline.md`](pipeline.md)       | bootstrap, imports, exports, print data                    |
| [`agents.md`](agents.md)           | picking up a work package                                  |

## Goal

Replace aSc with our own timetable tool **without changing how the timetable keepers
work**. Same vocabulary, same screens, same gestures; better data, a real API, and a
generator we control.

Filc becomes the source of truth. aSc survives as an XML export for anyone who wants it;
KRÉTA receives an Excel sheet.

## Scope

**v0 — local only, the milestone we build to**

| Milestone        | Content                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------- |
| M1 Lesson grid   | subjects × classes, count syntax, teachers, divisions, joined classes, rooms, contracts |
| M2 Timetable     | whole-school view, cards, drag, bottom panel, week selector, undo, save, edit lock      |
| M3 Constraints   | time-off matrix, constraint list (relations), settings page, verification               |
| M4 Generator     | test, draft, generate with complexity and strict/relaxable, progress, preview, apply    |
| M5 Parity extras | statistics, compare-with-last-saved, related timetables, print, import/export           |

**Not in v0**

- Student-level picks (seminars/options), 4-week or term cycles, 0.5 lessons, minute-based
  periods, cloud generation, custom print designer.
- Collaborative realtime editing (v2).
- Advisor and Analyze-by-generation (v2).

## Vocabulary

The UI uses aSc's words in both locales. Code uses English.

| UI (hu)                 | UI (en, aSc's own words) | Code / table                            |
| ----------------------- | ------------------------ | --------------------------------------- |
| óra (órakötelezettség)  | lesson                   | `lesson_requirement`                    |
| kártya                  | card                     | `lesson` (a placement)                  |
| elhelyezetlen kártya    | unplaced card            | requirement periods without a placement |
| osztály                 | class                    | `cohort`                                |
| csoport                 | group                    | `group`                                 |
| bontás                  | division                 | `division`                              |
| összevont osztály       | joint classes            | `lesson_requirement.cohortIds`          |
| terem                   | classroom                | `classroom`                             |
| tanár                   | teacher                  | `teacher`                               |
| tantárgy                | subject                  | `subject`                               |
| időkorlát / elérhetőség | time-off                 | `time_off`                              |
| kapcsolat               | relation / constraint    | `timetable_constraint`                  |
| oktatási blokk          | education block          | derived + `class.educationBlock`        |
| ellenőrzés              | verification             | `evaluate()`                            |
| generálás               | generation               | `generation_run`                        |
| vázlat                  | draft generation         | mode `draft`                            |
| tanácsadó               | advisor                  | v2                                      |
| heti óraszám            | count per week           | `blockLengths`                          |
| hét A / hét B           | week A / week B          | `week_definition`                       |

## The count-per-week syntax

The single most-used input; it survives verbatim (`§12.3` of the aSc manual):

| Input | `blockLengths`     |
| ----- | ------------------ |
| `3`   | `[1,1,1]`          |
| `2*`  | `[2]`              |
| `22`  | `[2,2]`            |
| `221` | `[2,2,1]`          |
| `=21` | twenty-one singles |
| `322` | `[3,2,2]`          |

Parser and formatter live in `@filcdev/timetable/src/count.ts` and are used by the lesson
grid, the lesson dialog, and the XLSX import.

## Invariants

1. A card references a timetable, a day and a period.
2. A requirement's `subjectId` equals its cards' `subjectId`.
3. Requirement `cohortIds` and `groupIds` are disjoint; every group belongs to a cohort in
   `cohortIds`.
4. `blockLengths` is non-empty, each 1–8, at most 12 entries, sum ≤ 50.
5. A card's week definition is one of exactly three canonical rows (A, B, every week).
6. Exactly one timetable is `published`.
7. A published timetable is immutable; edits go to a draft.
8. A draft is editable only by the user holding its edit lock.
9. A draft's `version` increments on every successful save.
10. The generator writes only into a draft, and only its owner may apply the result.
11. Every non-default time-off cell and every constraint has a `strict` flag or is
    inherently strict (see `core.md`).
12. A cohort belongs to exactly one school year; history is never mutated by a rollover.

## Weight table

Configured constraints are strict or relaxable. Strict ones are hard; relaxable ones are
weighted soft. Inherent clashes are always hard and are not user-configurable.

| Code                | Kind | Default weight       |
| ------------------- | ---- | -------------------- |
| `clash.teacher`     | hard | 1 000 000            |
| `clash.cohort`      | hard | 1 000 000            |
| `clash.room`        | hard | 1 000 000            |
| `timeOff.forbidden` | hard | 500 000              |
| `block.broken`      | hard | 400 000              |
| `pin.unsatisfied`   | hard | 1 000 000            |
| `room.unsuitable`   | hard | 300 000              |
| `unplaced`          | hard | 2 000 000 per period |
| `overplaced`        | hard | 100 000 per period   |

The 30 configured kinds have their own soft and strict weights in
[`constraints.md`](constraints.md). Soft scores are summed; hard penalties are multiplied by
1 000 in the fitness function so one hard violation always outweighs any number of soft
ones.

## Measured generator benchmark

Measured on 2026-12-07 on the development machine (AMD Ryzen 7 PRO 5850U, 16 threads,
Bun 1.4.5) against the committed fixture
`packages/timetable/test/fixtures/asc-full-week.json`: 663 requirements, 1 111 blocks,
1 625 cards, no configured constraints and no time-off. `mode: 'normal'`, `seed: 2024`,
empty subset, no fixed placements, one run per preset. The fixture's collapsed day rows are
rebuilt from the cards' day ids, exactly as `fixtureModel()` in
`test/bench-2024-25.test.ts` does.

| Preset | Budget | Generations | Stopped by | Soft score | Hard | Unplaced | Elapsed |
| ------ | ------ | ----------- | ---------- | ---------- | ---- | -------- | ------- |
| normal | 60 s   | 12          | time       | 7 200      | 0    | 0        | 52 s    |
| large  | 5 min  | 57          | time       | 7 200      | 0    | 0        | 255 s   |
| max    | 20 min | 226         | time       | 7 200      | 0    | 0        | 1 020 s |

The GA stops at 85 % of the preset's `timeLimitMs`, so the wall clock lands under the
budget. Every preset stops by time rather than by generations: a generation costs roughly
4.5 s on this machine, so the 300 / 1 500 / 5 000-generation caps are not reached. The soft
score stays at 7 200 across all three presets — the GA adds no measurable soft improvement
on this fixture, and local search only runs while hard violations remain, of which there
are none. Every run places all 1 625 cards with zero hard violations.

The benchmark gates hold: `bun test test/bench-2024-25.test.ts` passes. Gate 1 is the
seeded normal-preset run (seed 2024, 60 s budget, zero hard), and gate 2 (scratch, 15 s)
is zero hard and zero unplaced.
