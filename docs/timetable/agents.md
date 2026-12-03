# Work packages

This is a **v0**: it runs locally until parity is reached. The packages are ordered so
every wave leaves a usable, testable surface.

Read `constraints.md`, `generator.md` and `testing.md` before the package you pick up;
they are normative. Rules for every package: `bun fmt && bun lint && bun typecheck` from the
repo root, plus its own tests; never add a dependency to `packages/timetable`; never write a
second model builder, legal-slot enumerator or count parser; never hand-edit generated
files.

**Contract-first.** Wave 0 lands every contract procedure and handler stub, so no later
package invents an interface. A stub throws `INTERNAL 'not implemented'`.

---

## Wave 0 — foundation (sequential)

### W0.1 Campus extraction

**Owns:** `apps/chronos/src/modules/campus/**`, the three tables leaving
`modules/timetable/schema.ts`, navigator/kiosk importers,
`packages/api/src/domains/campus/**`, `contract/campus.ts`, Iris import sites.

**Done when** `drizzle-kit generate` produces no migration, the navigator 3D editor and the
kiosk still load, and `bun typecheck` passes.

### W0.2 Schema and migration

**Owns:** `modules/timetable/schema.ts`, the generated migration,
`modules/schemas.ts`, `apps/chronos/package.json` (`exceljs`, `db:timetable-bootstrap`),
`packages/api/src/permissions.ts`.

**Delivers:** every table and column in `database.md` §2–3, the migration edits (§5),
deleted files (§6).

**Done when** a fresh database migrates cleanly, twice is a no-op, the partial unique index
and the settings row exist.

### W0.4 Repository integration fixes

**Owns:** every call site the deletions and renames touch. No new behaviour.

**Delivers**

- `permissions.importTimetable` removed from `timetables.update/delete/previewDelete`, the
  sidebar, `routes/_private/admin/timetable/manage.tsx` and
  `hooks/use-has-permission.ts` (which gates the navbar and welcome too), replaced by
  `timetableEdit`/`timetablePublish` (`validation.md` V5).
- `timetable.classrooms.getAll` call sites switched to `campus.classrooms.list`;
  `getAvailable` untouched (V3).
- `getActiveTimetableId`, `getTimetableIdForDate`, `timetables.valid` and
  `timetables.latestValid` filter `status = 'published'`; `latestValid` becomes nullable
  (V6).
- The daily `cleanupOrphanedCohorts` job, its endpoint and its UI action removed (V8).
- `modules/timetable/groups.ts` imports `deriveDivisionLabel` from `@filcdev/timetable`
  (V4).
- `database/scripts/seed.ts` rewritten to build a small school directly (6 cohorts,
  10 teachers, 3 rooms, requirements and cards, plus the existing substitution and moved
  lesson demo) without the deleted import package (V11, V20).

**Done when** `bun typecheck` passes, the seed runs on an empty database, and
`grep -rn "import:timetable\|timetable-import" apps packages` returns nothing.

### W0.3 Contract, stubs, core skeleton

**Owns:** `packages/api/src/contract/**`, `domains/timetable/**`,
`packages/api/package.json`, `packages/timetable/**` (new),
`apps/chronos/src/modules/timetable/_router.ts` + the sub-routers,
`apps/chronos/src/router.ts`.

**Delivers:** the full type surface from `core.md` with `not implemented` bodies, every
schema and route from `api.md`, and one sub-router per contract slice with stubs
(`curriculum`, `divisions`, `placements`, `timeoff`, `constraints`, `generation`,
`settings`, `import`, `timetables`) assembled by `_router.ts`.

**Done when** `bun typecheck` passes and `openapi:generate` emits the new paths.

---

## Wave 1 — curriculum (parallel after W0)

### W1.1 Core model, count syntax, constraints

**Owns:** `packages/timetable/src/{types,count,weeks,model,evaluate,slots}.ts`,
`src/constraints/**`, `test/{count,evaluate,clash,slots}*.test.ts`.

**Delivers:** `parseCount`/`formatCount`, `buildModel`, `evaluate`, `diagnose`, `score`,
`legalSlots`, `canPlace`, `suggestRooms`, `placementCandidates`, the 30 validators exactly
as `constraints.md` states them.

**Done when** every documented count example round-trips, all 30 kind tests pass
(`testing.md` template), the cohort-split exception is tested three ways, `diagnose` has a
test per code, and a model built from the fixture's own cards has zero violations.

### W1.2 Curriculum backend

**Owns:** `modules/timetable/requirement.ts`, `divisions.ts`, `groups.ts`,
`_requirements-router.ts`, `_divisions-router.ts`,
`packages/api/src/domains/timetable/{requirement,division}.ts`, and the admin additions to
the existing `domains/timetable/groups.ts`.

**Delivers:** `curriculum.grid/list/upsertCell/createLesson/updateLesson/deleteLesson/copy/split/join/unjoin/contracts/removeCell`, division and group CRUD.

**Done when** the grid payload for the school year loads under 500 ms; `upsertCell` is
idempotent; splitting creates one lesson per group and joining merges the counts; deleting
a division in use answers `CONFLICT`.

### W1.3 Lesson grid UI

**Owns:** `routes/_private/admin/timetable/lessons.tsx`,
`components/timetable/lessons/**`, `hooks/timetable-curriculum.ts`.

**Delivers:** the matrix, top panel, inline count editor, teacher letter-cycling,
multi-cell selection, right-click menu, division manager, lesson dialog, contracts page.

**Done when** a cell can be filled by typing `221`, a teacher assigned by typing a letter,
a class divided and rejoined, two classes joined, and the totals update — all without a
page reload.

### W1.4 Base-data import

**Owns:** `modules/timetable/import/**`, `_import-router.ts`,
`components/admin/import-dialog.tsx`, the paste handler.

**Delivers:** TSV/CSV/XLSX preview and commit for the four lists, plus paste-from-Excel.

**Done when** pasting a sheet from the aSc sample workbook imports it, duplicates are
recognised, and a malformed row names its line number.

### W1.5 Bootstrap and fixture

**Owns:** `database/scripts/bootstrap-timetable.ts`, `export-timetable-fixture.ts`,
`modules/timetable/asc/**`, the deletion of `packages/timetable-import`.

**Delivers:** all of `pipeline.md` §1, the fixture, the report.

**Done when** a dry run on the production dump writes nothing, a real run leaves one
published timetable, three weeks, divisions for every cohort, and zero dangling
requirement ids; the fixture's own cards produce zero violations.

---

## Wave 2 — timetable view (parallel after W1.1)

### W2.1 Placements backend and edit lock

**Owns:** `modules/timetable/placement.ts`, `edit-lock.ts`, `editor-payload.ts`,
`_placements-router.ts`, `_timetables-router.ts` (lock procedures),
`packages/api/src/domains/timetable/{placement,edit-lock}.ts`.

**Delivers:** `getForTimetable`, `save`, `validate`, `suggestSlots`, `whatFits`, lock /
heartbeat / unlock / force-unlock.

**Done when** save without the lock answers `CONFLICT`; a stale lock (no heartbeat for
2 min) can be taken; a published timetable is never written; a save that creates a clash
succeeds and returns the violation.

### W2.2 Timetable view shell

**Owns:** `routes/_private/admin/timetable/editor.$timetableId.tsx`,
`hooks/timetable-editor.ts`, `components/timetable/editor/{timetable-page,timetable-grid,card,control-panel,view-switcher,week-selector,color-by-selector}.tsx`,
`editor-store.ts`.

**Delivers:** the five views, whole view default, cards with colours and stripes, week
selector, hover info, read-only render.

**Done when** the production-sized draft renders in one commit, all five views switch
instantly, and week `0`/`A`/`B` show the right cards.

### W2.3 Interaction

**Owns:** `use-card-dnd.ts`, `bottom-panel.tsx`, `card-menu.tsx`, `what-fits-menu.tsx`,
`related-strip.tsx`, and edits to the W2.2 files.

**Delivers:** drag with slot feedback, swap-or-cancel, auto room, removal to the panel,
the unplaced tab with filters, right-click menus, `Mi fér ide?`, card info, keyboard moves.

**Done when** dragging a block across days works, dropping on an occupied slot swaps,
a forbidden position gets a red stripe, and a card placed without a room gets a white one.

### W2.4 Save, undo, compare, print

**Owns:** the toolbar save path, `compare-dialog.tsx`, `print-dialog.tsx`,
`hooks/use-blocker.ts`.

**Delivers:** version save with conflict reload, undo/redo, compare with the opened
snapshot, blocked navigation, the five print sheets.

**Done when** undo/redo survives creating and deleting cards, a conflict reloads the
payload, compare highlights only moved cards, and each print sheet prints one page per
entity.

---

## Wave 3 — constraints (parallel after W2.2)

### W3.1 Time-off

**Owns:** `modules/timetable/time-off.ts`, `_timeoff-router.ts`,
`components/timetable/time-off-grid.tsx`.

**Delivers:** the three-state grid for class/teacher/subject/room, week selector, bulk
row/column toggles.

**Done when** clicking a cell cycles the three states, a header toggles the whole row, and
a forbidden cell produces `timeOff.forbidden` on the affected cards.

### W3.2 Relations

**Owns:** `modules/timetable/constraint.ts`, `_constraints-router.ts`,
`routes/_private/admin/timetable/relations.tsx`,
`components/timetable/relations/**`.

**Delivers:** list with filters, add/edit driven by kind, enable toggle, strict toggle.

**Done when** every kind in `core.md` can be created from the dialog, the list shows a
readable summary, and a strict relation shows as a hard violation while a relaxable one
shows as soft.

### W3.3 Settings and statistics

**Owns:** `modules/timetable/settings.ts`, `_settings-router.ts`,
`routes/_private/admin/timetable/settings.tsx`, `statistics-dialog.tsx`,
`modules/timetable/statistics.ts`.

**Delivers:** bells, periods, days, weeks, defaults; the statistics payload and dialog.

**Done when** changing a bell time changes the grid header, and statistics match a manual
count on the fixture.

### W3.4 Verification panel

**Owns:** `bottom-panel.tsx` verification tab, `verification-list.tsx`.

**Delivers:** list grouped by kind, click to highlight, settings link, per-card info.

**Done when** clicking a violation dims the grid and highlights exactly the affected
cards, and a card's `Info` lists only its own violations.

---

## Wave 4 — generator (parallel after wave 1 and W2.1)

### W4.1 Generator core

**Owns:** `packages/timetable/src/generator/**`,
`test/{generator,bench-2024-25}.test.ts`.

**Delivers:** greedy seed, GA, local search, modes `normal|draft|test`, subset, fixed
placements, unplaced reasons, relaxed reporting, exactly as `generator.md` states.

**Done when** determinism holds, locked and out-of-subset cards never move, gate 1 (seeded)
is zero hard, gate 2 (scratch, 15 s) is zero hard and zero unplaced.

### W4.2 Generation backend

**Owns:** `modules/timetable/generation/**`, `_generation-router.ts`.

**Delivers:** run lifecycle, in-process single-run lock, progress writer, cancel, apply,
`test` endpoint, restart marks running runs failed.

**Done when** only the lock holder can start; progress goes queued→running→done; apply
keeps locked and legacy cards; a restart fails a stale running row; the retention cron is
registered in the module manifest.

### W4.3 Generate dialog and preview

**Owns:** `generate-dialog.tsx`, `generation-progress.tsx`,
`generation-preview-bar.tsx`, `editor-store.ts` (preview slice).

**Delivers:** test button, mode, complexity, subset, progress, preview overlay with
Accept/Discard, F5.

**Done when** a run can be started, watched, cancelled, previewed and accepted without
leaving the timetable view, and the draft never changes before Accept.

### W4.4 Benchmark and tuning

**Owns:** the fixture, the benchmark report, generator constants.

**Delivers:** a documented run on the real fixture: soft score, generations, elapsed time
per preset.

**Done when** the numbers are in `docs/timetable/README.md` and gate 2 holds on the
development machine.

---

## Wave 5 — parity extras and integration

### W5.1 Exports

KRÉTA xlsx, aSc XML (round-trip test), name report. Done when the xlsx opens with the
eight columns and the XML round-trips.

### W5.2 Publish, duplicate, archive

Publish with strict-violation guard and `force`, duplicate as draft, archive the rest,
public pages read `published` only, teachers notified on publish. Done when two published
rows are impossible and the public timetable always serves the latest published one.

### W5.3 Parity polish

Related-timetable strip, custom views (if time allows), statistics printout, settings
defaults, empty states, loading states.

### W5.4 i18n, a11y, docs

Both locales complete and key-identical; keyboard and screen-reader pass; `README.md`
updated; this directory corrected against what was built.

### W5.5 Integration

Fresh database → migrate → bootstrap → base import → curriculum → generate → fix by hand →
publish → export → print. `bun openapi:generate`, `bun openapi:check`,
`bun fmt && bun lint && bun typecheck && bun run build && bun run test`.

---

## Repository conventions the audit confirmed

- Icons: the admin code uses `lucide-react`. Match it; do not introduce a second icon set.
- Route modules export only `Route`.
- Dialogs follow the `user-dialog.tsx` TanStack Form idiom and are remounted by key; never
  re-seed a form from a prop in an effect.
- Every write handler logs with `context.requestId` and records an activity entry.
- `packages/api` must not import drizzle or Chronos.

## Decided while completing the spec

The five earlier loose ends are resolved in `decisions.md` (R1–R5): nullable teacher colour
with a deterministic fallback, `subject.parallelWith` does not force a room, publish
notifies only changed teachers, no default teacher limits (diagnostics warn), unused periods
collapse by default.

Nothing is left open. A change to any rule in `constraints.md`, `generator.md` or
`editor.md` is a change to the spec first, then to the code.
