# Editor — exact behaviour

Two working surfaces (lesson grid, timetable), one settings area. This file defines the
geometry, state machines and interactions precisely enough to implement without guessing.

Routes and permissions are in `api.md`; the words are aSc's (`README.md`).

---

# 0. Hub

Route `/admin/timetable`, permission `timetableEdit`.

- Header: current school year selector (the years that have cohorts), "Új tanév" (clone
  the previous year's curriculum), "Új órarend" (blank draft).
- Table of timetables: name, status badge (vázlat / kiadott / archivált), validity, version,
  lock holder, card count, actions.
- Actions per row: `Szerkesztés` (opens the draft, creating one from the published row on
  first edit), `Megnyitás` (read-only for archived), `Duplikálás`, `Kiadás`, `Törlés`
  (with the existing delete-preview dialog), `Export` (KRÉTA / aSc), `Névellenőrzés`.
- A "current" card on top: the published timetable, the open draft, the unplaced count and
  the last generation result.
- Empty state: "Még nincs órarend" with `Új tanév` and `Importálás`.

---

# 1. Lesson grid

Route `/admin/timetable/lessons?year=2026&subject=&class=`, permission `timetableEdit`.

## 1.1 Layout

```
┌ toolbar: year | search | sort | contracts | divisions ┐
├ top panel (sticky) ───────────────────────────────────┤
│ subject/class · count · teachers · groups · buttons   │
├ grid (scrolls both ways) ─────────────────────────────┤
│ sticky first column: subjects                         │
│ sticky header: classes                                │
│ cells                                                  │
└ status bar: totals, selection summary                 ┘
```

- First column 12rem, sticky left. Header row 2.5rem, sticky top. Both `z-index: 2`.
- Cell height: one row per part; a whole-class part is 2rem, each divided part 1.75rem.
- Column width 5.5rem. Grid scrolls horizontally inside its own container.

## 1.2 Cell model

The grid is derived from the curriculum payload, not stored separately:

```ts
type Cell = {
  subjectId: string;
  cohortId: string;
  parts: CellPart[];
};

type CellPart = {
  requirementIds: string[]; // usually 1; a joined lesson appears once
  blockLengths: number[];
  teacherIds: string[];
  groupIds: string[];
  divisionId: string | null;
  cohortIds: string[]; // > 1 for a joined lesson
  weekDefinitionId: string;
};
```

Build rules:

1. Requirements are grouped by `(subjectId, weekDefinitionId)`.
2. A requirement with `cohortIds = [c]` and no groups is a whole-class part of cell
   `(subject, c)`.
3. A requirement with groups is one part per group, in the cell of each of its cohorts.
4. A requirement with several cohorts is one part drawn in every one of its cohort columns,
   with a join marker.
5. Parts are ordered: whole-class first, then by division order, then group order.

## 1.3 Rendering a cell

- Whole-class: one part. Shows `formatCount(blockLengths)`; the teacher's `short` to the
  right; a coloured left strip for the teacher.
- Divided: one line per part, each with the group's name, count and teacher.
- Joined: a 2px vertical rule between the joined columns and a `⇄` marker in each part.
- No teacher: background `pink` (`bg-pink-100 text-pink-900`, dark: `bg-pink-950`), per aSc.
- A relation covering the cell: a 6px coloured square in the bottom-right (blue =
  `subject.spreadOverWeek`/distribution, green = other subject rules, grey = disabled).
- Empty cell: blank, hover shows a faint `+`.
- Selected: ring; multi-selection shows the count of cells in the top panel.

Column footer: weekly total per class (`sum of all parts`). Row footer: weekly total per
subject. Both update live.

## 1.4 Selection

- Click selects one cell; `Ctrl/Cmd+click` toggles; `Shift+click` selects a range in the
  same column; arrow keys move; `Shift+arrow` extends.
- Selection identity is `(subjectId, cohortId)`, not a part.

## 1.5 Count editing

- Typing any of `0-9`, `*`, `=` while a cell is selected starts an inline editor over the
  cell's count, with a live parse hint below (`221` → `2+2+1`).
- `Enter`/blur commits; `Escape` cancels; invalid input keeps the editor open with a red
  hint naming the error.
- Commit calls `curriculum.upsertCell` with:
  `{ subjectId, cohortIds, groupIds, blockLengths, weekDefinitionId }`.
  For a divided cell, `groupIds` is the union of the selected parts' groups.
- `0` deletes: it calls `removeCell` after a confirm when more than one requirement is
  affected.
- Optimistic: the query cache is updated immediately; on error it rolls back and toasts
  the server message.
- Typing `a-z` picks a teacher: it sets the teacher of the selected part (or all parts of
  a divided cell when there is a single selection) to the next teacher whose `short` starts
  with that letter, cycling on repeats (`aSc §12.5`). No commit until `Enter`/blur? No —
  teacher assignment commits immediately.

## 1.6 Top panel

| Selection                     | Fields                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------ |
| one whole-class cell          | subject, class, count, teacher (+ co-teacher), options, divide, delete                     |
| one divided cell              | one teacher field per part, one checkbox per group (unchecking deletes that part's lesson) |
| multiple cells, one subject   | aggregate count (applies to all), "N osztály", join, delete                                |
| multiple cells, many subjects | counts grouped; only delete and group operations                                           |

`További lehetőségek` opens the lesson dialog for the part. It also exposes: week mask,
room rules, pin, priority, notes.

## 1.7 Right-click on a cell

Items (disabled when not applicable):

- `Órák megnyitása` — lesson dialog (double-click does the same).
- `Osztály bontása…` — division picker or "Új bontás"; creates one requirement per group
  with the same count, teachers and rooms.
- `Bontás megszüntetése` — deletes the group parts and creates one whole-class part with
  the sum of their counts.
- `Bontás módosítása…` — maps old groups to new ones by position, keeps counts.
- `Osztályok összevonása` — enabled on a multi-selection in one subject column; creates one
  requirement with all selected `cohortIds` and the sum of counts.
- `Összevonás megszüntetése`.
- `Termek…` — multi-select of classrooms; sets `allowedClassroomIds`.
- `Másolás osztályokba…` — copy dialog (target classes, overwrite or skip existing).
- `Törlés`.

## 1.8 Lesson dialog

Fields, in order:

1. `Tantárgy` — combobox.
2. `Osztályok` — multi-select; adding a class makes it a joined lesson.
3. `Heti óraszám` — count input with the parse hint.
4. `Hét` — A / B / minden hét.
5. `Csoportok` — division select + group checkboxes; "Egész osztály" when none.
6. `Tanárok` — one row per group; `+` adds a co-teacher; empty allowed with a warning icon.
7. `Termek` — either an allow-list (multi-select) or a type + minimum capacity; both can
   be combined.
8. `Rögzítés` — day + period pin (optional, both or neither).
9. `Prioritás` — 0–9.
10. `Megjegyzés`.

Validation mirrors `requirementWriteSchema`; errors appear under the field. Submit calls
`createLesson` or `updateLesson` and closes; the grid invalidates.

## 1.9 Division manager

Modal per class, permission `timetableSettings`.

- Lists divisions with their groups as editable rows; `+` adds a group; drag reorders.
- `Új bontás` adds a division.
- Save calls `divisions.update` with the full desired state.
- Removing a group that a requirement uses → `CONFLICT` with the lesson list; the dialog
  shows it and the user must reassign first.
- Deleting a division with groups in use → `CONFLICT`.
- The two defaults exist on every class: `1. csoport / 2. csoport`, `Fiúk / Lányok`.

## 1.10 Contracts

Route `/admin/timetable/lessons/contracts/$teacherId` (a tab of the lesson page).

- Table: subject, classes, count, weeks, groups, rooms, week.
- Add/edit uses the same lesson dialog with the teacher prefilled.
- Multi-select + "copy to classes" + delete.
- Sorting by any column.

## 1.11 States

- Loading: 8 skeleton rows.
- Empty: "Még nincs óra ebben a tanévben" with a button to the import dialog.
- Error: message + retry, keeping the last data visible.
- Every mutation shows a toast on failure; success is silent (the grid is the feedback).

---

# 2. Timetable view

Route `/admin/timetable/editor/$timetableId`, permission `timetableEdit`.

## 2.1 Layout

```
┌ toolbar: view | entity | week | colour | undo/redo | save | generate | print | … ┐
├ related strip (only while dragging, Ctrl+R to pin) ──────────────────────────────┤
├ grid (one scroll container) ─────────────────────────────────────────────────────┤
│   sticky top: day headers + period headers                                      │
│   sticky left: row headers (classes/teachers/…), 4rem                            │
│   cards                                                                          │
├ bottom panel (resizable, 12rem default, 3 tabs) ─────────────────────────────────┤
└ status bar: placed/total · violations · version · lock holder ───────────────────┘
```

## 2.2 Geometry

`periods` shown = the union of the education block over the visible entities, expanded by
the toolbar's "mutató órák" toggle (default: collapse periods with no card in the current
view; period 0 collapsed unless used).

Whole / teacher / room / subject views:

```
columns: 4rem  +  for each day: N period columns
rows:    2rem header + one 3.25rem row per entity
```

A card spans `L` period columns inside its day (`grid-column: span L`). A block never
crosses a day.

Class view:

```
columns: 4rem + one column per day
rows:    period rows (3.25rem each)
```

A card spans `L` rows.

Cards are buttons with `grid-row`/`grid-column` set from their slot. The grid container is
one CSS grid; the header is a second grid with the same template, sticky.

## 2.3 Views

| View    | Rows                | Card shows              |
| ------- | ------------------- | ----------------------- |
| whole   | classes             | subject, teacher, room  |
| class   | periods (one class) | subject, teacher, room  |
| teacher | teachers            | subject, class, room    |
| room    | rooms               | subject, class, teacher |
| subject | subjects            | class, teacher, room    |

Persisted per user in `localStorage` key `filc.timetable.view`.

## 2.4 Week selector

- `0` both, `A`, `B`. Persisted per user.
- Mode A/B: cards whose mask includes the week are shown; others hidden.
- Mode 0:
  - a card with mask `11` → one card, no week badge;
  - a single `10` card → badge `A`; a single `01` card → badge `B`;
  - two cards of the same entity/slot with different masks → two half-width cards side by
    side, badges `A` and `B`;
  - cards of two different requirements in the same slot with disjoint masks → two
    half-width cards.
- Dragging in mode 0 places a card with the requirement's mask (`11` unless the lesson is
  A/B specific). There is no per-card mask editing outside the lesson dialog.

## 2.5 Cards

Content, in priority order: subject short (bold), teacher short, room short, badges.

- Background: entity colour at 18% opacity; left border 3px solid the full colour.
- Stripes: bottom border white (no room), red (hard violation), purple (capacity), 2px
  bottom-right square (locked).
- Hover: control panel shows the one-line info.
- Selected: 2px ring.
- Conflicted: red ring; soft: amber ring.

Colour source (`colorBy`): teacher (default) → `teacher.color` or a deterministic palette
index `hash(id) % 12`; class → class palette; room → building colour; building → building.

## 2.6 Row headers

Click = switch the view to that entity. Right-click:

- `Órák` (contracts / curriculum for a class),
- `Időkorlát`,
- `Kapcsolatok`,
- `Statisztika`,
- `Tesztelés erre az osztályra/tanárra`,
- `Nézet erre az osztályra`,
- for classes: `Bontások`.

## 2.7 Empty cells

Hover shows a faint `+`. Right-click opens **`Mi fér ide?`**:

- one row per requirement that `placementCandidates(model, slot)` returns, grouped by
  class, showing subject, teacher, block length;
- limit 50, searchable, keyboard navigable;
- choosing one places all its cards for that block length at that slot and closes;
- plus `Új óra ide…` (opens the lesson dialog with the pin prefilled).

## 2.8 Drag state machine

```
idle
  --pointerdown on a card / unplaced chip--> armed
armed
  --move > 4px--> dragging                --pointerup--> selected
dragging
  --pointerup over a slot--> resolving
  --Escape / pointercancel--> idle
resolving
  --legal slot--> commit (mutation)
  --occupied--> swap dialog --igen--> swap then commit
                           --mégse--> idle
  --over bottom panel--> unplace
```

Details:

- `setPointerCapture` on the dragged element; a fixed ghost follows the pointer at
  `left/top = clientX/Y - grabOffset`, `pointer-events: none`.
- Auto-scroll: within 24px of a scroll container edge, 10px per frame.
- Drop target: `document.elementFromPoint(x, y)?.closest('[data-slot]')`; the target
  carries `data-day`, `data-period`, `data-entity`, `data-view`.
- Slot state, computed with `canPlace(model, candidate, { ignorePlacementIds: moved })`:
  - no violations → green;
  - only soft violations → blue;
  - hard clash (teacher/cohort/room) → red;
  - `timeOff.forbidden` → grey.
- The class row is fixed in the whole view: other rows are not drop targets and the held
  card's row is highlighted.
- Whole-block drag: the gene's block length is dragged as a unit. A single period of a
  block cannot be moved alone.
- Touch: 300 ms long-press starts a drag; a shorter tap selects.
- Keyboard: `Shift+Arrow` moves the selected card one slot; the move is validated like a
  drop and announced in the live region.
- Dropping a card that violates rules is allowed (aSc does this); it gets a red stripe.

### Auto-room algorithm

Run before the save, when the target slot has no room chosen:

```
free = suggestRooms(model, requirement, slot)   // free in that week, matches rules
sort free by:
  1. a home room of the class (cohort.classroomIds)
  2. already used by another card of this requirement this week
  3. already used by this class earlier that day
  4. same building as this class's previous card that day
  5. capacity closest to the requirement's group size (descending)
  6. name
room = free[0] ?? null
```

Deterministic. `null` means the white stripe.

## 2.9 Bottom panel

Resizable, collapsible, three tabs, remembered per user.

### Tab 1 — Elhelyezetlen kártyák

- One chip per missing block of each requirement: `missing = sum(blockLengths) - cards`.
  Blocks are consumed longest-first, so a `[2,2,1]` with two cards shows one `2` and one
  `1` chip.
- Chip: class, subject short, block length, teacher short or `nincs tanár`; pink when no
  teacher.
- Order: class, then subject, then block length descending.
- Drag from a chip places that block.
- Click selects the requirement and opens the lesson dialog on `Enter`.
- Filter menu (right-click): all / class / teacher / subject / room, and
  `csak dupla`, `csak egyes`, `csak tanár nélküli`.
- Header shows the total unplaced period count; zero is the success state.

### Tab 2 — Ellenőrzés

- Rows grouped by severity then code, with a count and the first 50 examples.
- Each row: icon, message from `timetable.violation.<code>` with params, `Beállítások`.
- Click: grid dims to 35% and the affected cards get a focus ring; pressing `Escape`
  restores.
- `Beállítások` navigates to the relation, the time-off grid or the lesson dialog.
- Diagnostics (`info`) render first in a separate "Figyelmeztetések" section.

### Tab 3 — Generálás

See §5.

## 2.10 Toolbar

- View switcher, entity combobox (class/teacher/room/subject), week selector, colour
  selector, period-collapse toggle, zoom (70/85/100/115 %, remembered).
- Search box: typing highlights matching cards (subject, teacher, class, room) and dims
  the rest; `Enter` cycles matches; `Escape` clears. It never filters cards out.
- Undo, redo.
- Save (disabled when clean), with a count of pending changes.
- Generate (F5), Test, Verification (Space).
- Compare, Print, Statistics, Export.
- Overflow menu: duplicate, publish, delete, name report.

---

# 3. State

## 3.1 Store

```ts
type State = {
  timetableId: string;
  version: number;
  placements: ReadonlyMap<string, Placement>; // copy-on-write
  baseline: ReadonlyMap<string, Placement>; // loaded at open, for compare
  pending: ReadonlyMap<string, Change>;
  history: { past: Map[]; future: Map[] }; // cap 100
  selection: string[]; // placement ids
  drag: null | {
    kind: 'card' | 'chip';
    ids: string[];
    requirementId?: string;
    blockLength?: number;
  };
  view: View;
  week: '0' | 'A' | 'B';
  colorBy: 'teacher' | 'class' | 'room' | 'building';
  compare: boolean;
  preview: null | { runId: string; placements: ReadonlyMap<string, Placement> };
  showPeriods: 'used' | 'all';
};
```

Actions: `load`, `move`, `place`, `placeBlock`, `remove`, `update`, `select`, `view`,
`week`, `colorBy`, `undo`, `redo`, `saveStart`, `saveSuccess`, `saveConflict`, `preview`,
`clearPreview`, `compareOn`, `compareOff`.

Every placement-mutating action pushes the previous map to `history.past`, clears
`history.future`, and sets `pending` for the affected ids.

## 3.2 Derived

```ts
model = buildModel({ ...payload, placements: [...placements.values()] })
violations = evaluate(model)
diagnostics = diagnose(model)
violationsByPlacement = index(violations)
cells = indexByView(model, view, week)
unplaced = unplacedBlocks(model)
stats = computed counters for the status bar
```

Recompute on `placements`/`view`/`week` only. Cards are memoised per placement id.

## 3.3 Save

```ts
changes = [...pending.values()]; // { op:'upsert', placement } | { op:'delete', id }
result = await save({ timetableId, version, changes });
```

- New placements get `crypto.randomUUID()` on creation; the server accepts client ids.
- If the response's `timetableId` differs (a draft was created from a published row), the
  router replaces the URL with the new id and the store reloads its payload.
- `CONFLICT`: modal "Az órarend időközben módosult" with `Újratöltés`; no auto-retry.
- Success: `baseline = placements`, `pending.clear()`, `version = result.version`,
  `violations = result.violations`.
- `Ctrl/Cmd+S`. Route blocker + `beforeunload` when `pending.size > 0`.

## 3.4 Undo/redo

- Only placements. Not curriculum, constraints or time-off.
- `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z`.
- Undo after a save is allowed and produces a new pending diff.
- Stack cleared on reload or version conflict.

## 3.5 Edit lock

- On mount: `timetables.lock`. Held by someone else →
  full-screen state with holder name, since-time, and `Átvétel` (force unlock) for
  `timetablePublish`.
- Heartbeat every 30 s while mounted and `document.visibilityState === 'visible'`.
- Heartbeat failure: banner "A szerkesztési kapcsolat megszakadt", save disabled, retry
  button.
- Tabs: a `localStorage` key `filc.timetable.lock.<id>` carries the tab id; only the
  owning tab heartbeats.
- On unmount and `beforeunload`: `fetch(unlockUrl, { method: 'POST', keepalive: true,
headers, body })`. `sendBeacon` cannot set the JSON content type oRPC expects
  (`validation.md` V14).
- Expiry: 2 minutes without heartbeat.

## 3.6 Compare with last saved

- On: diff `baseline` vs `placements` by id and by fields (`day`, `period`, `roomIds`,
  `teacherIds`, `groupIds`, `week`).
- Added: 2px green outline. Moved/changed: 2px amber outline. Removed: dashed ghost in its
  baseline slot.
- Bottom panel lists the counts and the differences; clicking one focuses the card.
- Off: normal rendering. Compare never edits.

## 3.7 Preview

- `preview` set → the grid renders `preview.placements` instead of the draft; the toolbar
  shows `Elfogadás` / `Elvetés`; editing is disabled.
- Accept → `generation.apply`, refetch, clear preview, `baseline = placements`,
  `pending.clear()`.
- Discard → clear.
- Leaving the route discards the preview.
- While previewing, the draft lock is still held, so nobody edits underneath.

---

# 4. Related strip

Enabled with `Ctrl+R` or automatically while dragging. Shows up to three mini grids for
the held card's teacher, class and room, in the current orientation (days × periods).

- 3rem tall per mini row, horizontally scrollable.
- Locks: clicking a mini row header pins it regardless of the held card.
- On drop, the strip updates to the dropped card's relations.
- Off by default; the toggle is remembered.

---

# 5. Generator UI

## 5.1 Dialog (F5)

1. `Tesztelés` button first, with the last result summary.
2. Mode: `Normál` / `Vázlat (kapcsolatok nélkül)`.
3. Complexity: `Normál` / `Nagy` / `Maximális`, with the time in the label.
4. Subset (collapsed by default): classes / teachers / rooms / subjects multi-select.
5. `Generálás indítása`.

## 5.2 Progress

- Placed / total, best-so-far bar, a trace sparkline, relaxed-constraint count.
- Phase text from the run (`seed`, `evolve`, `polish`, `done`).
- `Leállítás` cancels; the server stores the best so far and the preview is discarded.
- Runs while the dialog is closed too; the toolbar shows a small progress ring.

## 5.3 Preview

- On `done`: the dialog closes, the grid enters preview, the preview bar appears.
- Bar: `Generálás kész — N kártya, M megsértett kapcsolat`, `Elfogadás`, `Elvetés`,
  `Részletek` (the verification list filtered to the run's result).
- Accept is disabled when the run is cancelled or failed.

---

# 6. Statistics

`statistics-dialog.tsx`, payload from `timetables.statistics`.

| Entity  | Metrics                                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------- |
| teacher | cards, periods, days, gaps, max gaps/day, first period, last period, longest run, distinct buildings |
| class   | cards, periods, days, gaps, max gaps/day, first, last, longest run, distinct buildings               |
| room    | cards, used periods, free periods in the used range, utilisation %                                   |
| subject | periods per class, average per day, classes taught, teachers                                         |

UI: a table per entity kind with sortable columns, a summary card row on top, and a print
button that reuses the print sheet.

---

# 7. Print

`print-dialog.tsx` → renders a print-only tree, then `window.print()`.

Options: scope (classes / teachers / rooms / subjects / whole school), entity selection,
week (A/B/both), show teacher, show room, show bells, colour.

- Page: A4 portrait, `@page { margin: 12mm }`, one entity per page,
  `break-after: page`.
- Header: entity name, school year, week label, date.
- Body: a table, periods as rows, days as columns; a bell-time column on the left.
- Cell: subject bold, teacher and room on two lines, background from the teacher colour at
  15%.
- Whole school: one page per class, in class order.
- Subjects: one page per subject, classes as rows, days as columns.
- Footer: page number, "Filc — <timetable name>".

PDF is the browser's print-to-PDF. No server rendering.

---

# 8. Keyboard

| Context     | Key                               | Action                        |
| ----------- | --------------------------------- | ----------------------------- |
| global      | `F5`                              | generate dialog               |
| global      | `Space`                           | verification                  |
| global      | `Ctrl/Cmd+S`                      | save                          |
| global      | `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` | undo / redo                   |
| global      | `Ctrl/Cmd+R`                      | related strip                 |
| global      | `0` / `A` / `B`                   | week                          |
| grid        | arrows                            | move focus                    |
| grid        | `Shift+arrows`                    | move the selected card        |
| grid        | `Delete`                          | remove                        |
| grid        | `Escape`                          | cancel drag / clear highlight |
| lesson grid | `0-9 * =`                         | count editor                  |
| lesson grid | `a-z`                             | teacher by initial            |
| lesson grid | `Tab` / `Shift+Tab`               | next/previous cell            |

---

# 9. Accessibility

- The grid is `role="grid"`, rows `role="row"`, cells `role="gridcell"`, cards announced
  with subject, class, day, period, teacher and room.
- Focus is visible and moves with the arrow keys; `aria-selected` on the selection.
- Every icon-only button has an `aria-label` from an existing key.
- Conflicts use icon + text + colour; stripes have a `title`.
- Drag results, undo and generation completion announce in an `aria-live="polite"` region.
- Dialogs trap focus, restore it on close, and close on `Escape`.
- The bottom panel is a tablist with `aria-controls` and arrow-key navigation.

---

# 10. Settings

Route `/admin/timetable/settings`, permission `timetableSettings`.

Three tabs:

1. **Csengetési rend** — the period rows (number, start, end) with add/remove/reorder.
   Validation: numbers unique, times parse, no overlap, start before end. Editing a period
   that cards use warns: "N kártya használja ezt az órát; a módosítás után ellenőrizd az
   órarendet." Removing a used period is refused (`CONFLICT`).
2. **Napok** — the day rows (name, short, order). Removing a day with cards is refused;
   renaming is free.
3. **Általános** — `longBreakMinutes`, `latePeriodThreshold`,
   `defaultTeacherMaxPerDay`, `defaultTeacherMaxPerWeek`, and a read-only list of the three
   canonical weeks.

Saving invalidates the editor payload; an open editor shows "A beállítások megváltoztak,
töltsd újra" and reloads on request.

# 11. Name report

`nameReport` opens a dialog: a table of kind, our name, status and suggestion, filterable by
status and kind, with a copy button. `Hiányzó` rows are the ones the user must fix before
exporting to KRÉTA. The dialog is read-only; renaming happens on the base-data pages.

# 12. i18n

Namespaces and the completeness rule:

```
timetable.lessons.{grid,panel,dialog,division,contracts,menu,empty,errors}
timetable.timetable.{view,card,panel,toolbar,week,colorBy,print,compare,lock,empty}
timetable.relations.{list,dialog,kinds.<kind>}
timetable.timeOff.*
timetable.generation.{dialog,mode,complexity,progress,preview,result}
timetable.verification.{title,hard,soft,info,settings,empty}
timetable.statistics.{title,teacher,class,room,subject,unit}
timetable.settings.*
timetable.import.*
timetable.violation.<code>.*
```

- `timetable.violation.*` has one entry per inherent code and per constraint kind, plus
  `diag.*`. The message interpolates the violation's `params`.
- Both locales must have identical key sets; a test walks the English tree and asserts the
  Hungarian one has every key (and no extra).
- No literal user-visible string in a component; `bun lint` plus the i18n test enforce it.
- English uses aSc's English terms; Hungarian uses aSc's Hungarian terms (`README.md`).
