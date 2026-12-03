# Data pipeline

Bootstrap, yearly imports, exports, publish side effects.

## 1. Bootstrap

`bun run db:timetable-bootstrap -- --database-xml=<file> --dry-run`.

- `--dry-run`: computes everything, prints the report, writes nothing.
- `--force`: re-derives requirements even when the year already has some.
- Idempotent by natural key (`database.md` §6).
- Every step logs `info` with counts and `requestId: 'bootstrap'`; a failure logs `error`
  with the step name, rolls back that step, and stops with exit code 1.
- Exit codes: `0` ok, `1` failed assertion, `2` bad flags.

### Report shape

Written to stdout as JSON and to `tmp/timetable-bootstrap-report.json`:

```ts
type BootstrapReport = {
  weeks: { canonical: number; repointed: number; deleted: number };
  buildings: { merged: number; deleted: number };
  rooms: {
    matched: number;
    promoted: number;
    deleted: number;
    capacitiesCleared: number;
    mapping: {
      legacyId: string;
      legacyName: string;
      targetId: string | null;
    }[];
  };
  cohorts: { yearFilled: number };
  divisions: {
    created: number;
    groupsMoved: number;
    entireClassGroupsRemoved: number;
    cohortsWithoutDivisions: string[];
  };
  requirements: {
    created: number;
    cardsLinked: number;
    cardsDropped: number;
    duplicatesDropped: number;
    suspicious: { requirementId: string; load: number }[];
    longRuns: { requirementId: string; run: number }[];
  };
  qualifications: { matched: number; unmatched: string[] };
  archived: number;
  assertions: { name: string; ok: boolean; detail?: string }[];
};
```

### Steps

1. **Canonical weeks** — target, repoint, delete, assert three rows.
2. **Buildings** — merge `A` into `A épület`, move classrooms, delete.
3. **Rooms** — `roomCode` matching, repoint arrays and FK columns, delete duplicates,
   promote unmatched, clear untrustworthy capacities.
4. **Cohort years** — fill `school_year` from the published timetable.
5. **Divisions** — from `(cohort, division_tag)`, names via `deriveDivisionLabel`,
   `entire_class` groups converted to “no group”, defaults for the rest.
6. **Requirements** — duplicate drop, group by key, runs → `blockLengths`, room rules,
   insert, link cards.
7. **Qualifications** — match `TeacherSubjectClasses` against cohorts/subjects/teachers
   and report matched/unmatched. v0 stores nothing: no consumer exists yet, and the
   qualification check is soft. `teacher_subject` lands with that check.
8. **Archive** — everything except the published timetable.
9. **Assert and report** — the assertions in §1.9 of `agents.md`; any failure exits 1.

### Edge cases with an explicit answer

| Case                                | Behaviour                                                                                     |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| no published timetable              | use the newest by `valid_from`; if none, abort with exit 2                                    |
| a card with no subject              | dropped, counted                                                                              |
| a card with no cohort link          | dropped, counted                                                                              |
| a card with no teachers             | kept; requirement `teacherIds = []`                                                           |
| a card with no room                 | kept; requirement `allowedClassroomIds = []`                                                  |
| two cards identical on every field  | one kept, the other counted as duplicate                                                      |
| a run longer than 8                 | `blockLengths` stores it; the API tells the editor it is invalid and it must be split by hand |
| a group whose cohort was deleted    | deleted with the cohort by the FK                                                             |
| a room referenced by a moved lesson | repointed too, before the legacy row is deleted                                               |

## 2. Yearly base-data import

### Formats and parsing

| Format | Detection                        | Notes                                                                       |
| ------ | -------------------------------- | --------------------------------------------------------------------------- |
| `xlsx` | MIME `…spreadsheetml.sheet`      | first sheet, first row = headers unless “no header” is set                  |
| `csv`  | MIME `text/csv` or extension     | comma, `"` quoting, UTF-8 with or without BOM                               |
| `tsv`  | MIME `text/tab-separated-values` | Excel clipboard; tabs, newlines inside quotes are escaped by Excel as `"…"` |

Header aliases, case- and accent-insensitive, whitespace-collapsed:

| Kind     | `name`                                     | `short`                 | extra                                             |
| -------- | ------------------------------------------ | ----------------------- | ------------------------------------------------- |
| subjects | name, név, megnevezés                      | short, rövid, rövidítés |                                                   |
| classes  | name, osztály                              | short, rövid            | year, évfolyam; headTeacher, osztályfőnök         |
| teachers | lastName, keresztnév, utónév (given names) | short, rövid            | firstName, vezetéknév (surname); email            |
| rooms    | name, terem                                | short, rövid            | building, épület; capacity, férőhely; type, típus |

The teacher mapping follows `README.md`: `firstName` = surname, `lastName` = given names.
The importer accepts the natural order (surname first) in a single “name” column and splits
on the first space.

### Preview and commit

- `preview` parses, normalizes names (collapse whitespace, trim), and classifies each row:
  `new`, `existing` (same normalized name), `conflict` (two rows in the file normalize to
  the same name, or a required field is missing), `invalid` (unparsable).
- Limits: 10 MB, 5 000 rows, 64 columns. Over the limit → `VALIDATION` with the number.
- `commit` runs in one transaction, upserts by normalized name, skips `conflict`/`invalid`,
  and returns `{ created, updated, skipped }`.
- Classes: the file’s `year` becomes `school_year`; a class with an existing name in the
  same year is updated, in another year it is created.
- Rooms: `building` is matched by name; unknown building → the import fails that row with
  a readable error (no implicit building creation).
- Teachers: email is normalized and validated; invalid email is dropped with a warning.

### Paste from Excel

The lesson page and the import dialog accept `Ctrl+V`. The browser reads
`navigator.clipboard.readText()` only after a user gesture; the text is posted as a
`tsv` file. If the clipboard permission is refused, the dialog shows the file input only.

## 3. KRÉTA export

`exportKreta` → `orarend-<slug>-<YYYY-MM-DD>.xlsx`. `exceljs`, Chronos only.

- Sheet name `Órarend`.
- Header row, exact order: `Hetirend`, `Nap`, `Óra`, `Osztály`, `Csoport`, `Tantárgy`,
  `Tanár`, `Helyiség`.
- `Hetirend`: `11` → `Minden héten`, `10` → `A hét`, `01` → `B hét`.
- `Nap`: day name. `Óra`: period number as text. `Osztály`: class name. `Csoport`: group
  name, empty for a whole class. `Tantárgy`: subject name. `Tanár`:
  `` `${firstName} ${lastName}` `` (surname first). `Helyiség`: room name or empty.
- One row per **class × (group or none) × teacher × card**.
- Sort: day order, period, class name, subject name.
- Formatting: header bold, frozen, auto-filter; columns autofit with a max width of 40.
- A card with two teachers or two classes becomes several rows. That is KRÉTA’s model.
- Slug: the timetable name lowercased, spaces to `-`, non-alphanumerics removed.

Missing KRÉTA entities are created by KRÉTA on import, which is why names must match its
dictionaries (`nameReport`).

## 4. aSc 2012 XML export

`exportAsc` → `.xml`, UTF-8 prolog.

| Element                | Source                                            | Attributes                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `daysdefs/daysdef`     | `day_definition`                                  | `id`, `name`, `short`, `days` = a mask (`1` for the day’s index, `0` elsewhere)                                                                                                                      |
| `periods/period`       | `period`                                          | `period`, `starttime`, `endtime`                                                                                                                                                                     |
| `weeksdefs/weeksdef`   | the three canonical weeks                         | `id`, `name`, `short`, `weeks`                                                                                                                                                                       |
| `termsdefs/termsdef`   | one synthetic row                                 | `id`, `name="Egész év"`, `short="YR"`, `terms="1"`                                                                                                                                                   |
| `subjects/subject`     | `subject`                                         | `id`, `name`, `short`                                                                                                                                                                                |
| `teachers/teacher`     | `teacher`                                         | `id`, `firstname` = given (`lastName`), `lastname` = surname (`firstName`), `name`, `short`, `email`                                                                                                 |
| `classes/class`        | `cohort`                                          | `id`, `name`, `short`, `teacherid`                                                                                                                                                                   |
| `groups/group`         | `group` + `division`                              | `id`, `name`, `classid`, `entireclass`, `divisiontag` = division order, `studentcount`                                                                                                               |
| `classrooms/classroom` | `classroom`                                       | `id`, `name`, `short`, `capacity`                                                                                                                                                                    |
| `lessons/lesson`       | one per requirement **per distinct block length** | `id`, `subjectid`, `classids`, `groupids`, `teacherids`, `classroomids` (the allow-list), `periodspercard` = that length, `periodsperweek` = count × length, `daysdefid`, `weeksdefid`, `termsdefid` |
| `cards/card`           | placements                                        | `lessonid`, `classroomids`, `period`, `days` (mask), `weeks` (mask), `terms`                                                                                                                         |

Mixed block lengths are the one documented lossy case: a `[2,2,1]` requirement becomes a
2-period lesson with two cards and a 1-period lesson with one card. The round-trip test
asserts exactly that split.

Round-trip test: parse a fixture with the moved parser, serialize, parse the output, compare
counts and every `(subject, class, group, teacher, room, day, period, week)` tuple, allowing
the documented split.

## 5. Name conformance report

Input `apps/chronos/kreta-names.json`:

```json
{ "teachers": [], "classes": [], "groups": [], "subjects": [], "rooms": [] }
```

- Normalize: collapse whitespace, lowercase.
- Row: `{ kind, ourName, normalized, status: 'match' | 'missing' | 'ambiguous', suggestion }`.
- `ambiguous`: several dictionary entries normalize to the same string.
- `suggestion`: closest entry by Levenshtein distance ≤ 3, else null.
- Missing file → `CONFLICT` with the message `Add kreta-names.json`.
- Order: kind (teachers, classes, groups, subjects, rooms), then status (`missing` first),
  then name.

## 6. Publish side effects

Publishing a draft (`timetables.publish`):

1. Archive the previous published row, `validTo = validFrom - 1 day`.
2. Remap substitutions dated on or after `validFrom` from the archived timetable to the
   new cards. The matcher identity is `requirement_id` + day + period + week (+ teachers
   when the requirement has none) and must be unique; an unmatched substitution aborts
   the publish with a message naming it (`validation.md` V9). Stale timer payloads are the
   known limit already documented on the existing remap helper.
3. Mark the draft published, clear `sourceTimetableId`, release the edit lock.
4. Ensure `cohort_timetable_mtm` has a row for every cohort of the timetable
   (`validation.md` V7).
5. Compute the change set against the previously published timetable by card id and slot.
6. For every teacher with at least one added, removed or moved card, raise one notification
   of type `timetable_published` through the existing engine. Audience resolver: the
   teacher’s linked `user`. Payload: timetable name, valid-from date, and the count of
   changed cards. Dedupe key: `timetable:<id>:teacher:<id>`.
7. No notification when nothing changed for a teacher, and none in `--dry-run` contexts.

Adding a notification type touches five places (`validation.md` V10):

1. `packages/api/src/domains/notifications.ts` → `notificationTypeValues`
   (`'timetable_published'`).
2. the same file → `notificationPreferencesSchema` (`timetablePublished: z.boolean()`) and
   the preferences UI that renders the toggles.
3. `apps/chronos/src/utils/notifications/types.ts` → `NotificationType`,
   `NotificationPreferences`, `DEFAULT_NOTIFICATION_PREFERENCES`,
   `NOTIFICATION_PREFERENCES_COLUMN_DEFAULT`.
4. `packages/i18n/src/locales/{en,hu}/notifications.json` → a top-level
   `timetablePublished` object (`title`, `body`, `changed_one`, `changed_other`).
5. `modules/timetable/_notifications.ts` → the handler, audience resolver and preference
   gate.

## 7. Generator fixture

`export-timetable-fixture.ts` writes `{ model: ModelInput }` for the published timetable,
including divisions, time-off and constraints, to
`packages/timetable/test/fixtures/asc-full-week.json` (committed, ~2 MB). Used by the
benchmark and by the evaluate regression (the real timetable must produce zero violations).

## 8. Print

No server work. The client prints from the editor payload: per class/teacher/room/subject,
whole school, bell times, colours. Layout in `editor.md` §7.

## 9. Surfaces outside the editor

- **Public timetable** (`/` and `/subs`): read `timetables.latestValid`, which filters
  `status = 'published'`. A published timetable is immutable, so their queries do not
  change. A card's `requirementId` is irrelevant to them.
- **Substitutions and moved lessons**: unchanged. They read `lesson` rows; a moved lesson
  still references cards by id, and a substitution still targets a card. Neither is
  affected by a draft, because they resolve the timetable by date through
  `getTimetableIdForDate`, which now filters `status = 'published'` as well.
- **Notifications**: `timetable.published` is the only new type; the existing substitution
  and moved-lesson types are untouched.
- **Dashboard**: the timetable card shows the published name, the open draft, the unplaced
  count and the last generation status.
- **Kiosk and navigator**: read campus rooms and the published timetable through the same
  endpoints; no change beyond the `campus.*` rename.
