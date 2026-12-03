# Decision register

Every choice in the feature, in one list, with the aSc behaviour, the alternative and the
outcome. `parity.md` explains where the expectations come from; the spec documents are
written from this register.

Statuses: **decided** (settled), **v2** (deferred on purpose), **out** (not built).

## Outcomes in one paragraph

The tool is a **v0 that stays local until parity**, and the switch-over is far away. It
keeps aSc's mental model and vocabulary in both locales: a **lesson grid** for the
curriculum, a **whole-school card view** as the default timetable screen, one **bottom
panel** for unplaced cards / verification / generation, and aSc's count syntax. Constraints
are a hybrid of a three-state **time-off** matrix, per-entity limits and a **relations**
list, all strict-or-relaxable. The generator is a hybrid engine, driven by three
complexity presets, with Test and Draft modes, a preview before anything touches the draft,
and a hard edit lock.

## A. Model and vocabulary

| #   | Decision                          | Outcome                                                                                                                                                                                                                                                                              |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A01 | UI terms                          | **decided** aSc's words in both locales (hu: óra, kártya, osztály, csoport, bontás, időkorlát, kapcsolat, elhelyezetlen kártyák, ellenőrzés, generálás; en: lesson, card, class, group, division, time-off, relation, unplaced cards, verification, generation). Code stays English. |
| A02 | Curriculum unit                   | **decided** one `lesson_requirement` = subject + classes + groups + teachers + rooms + `blockLengths` + week.                                                                                                                                                                        |
| A03 | Lesson without a teacher          | **decided** allowed, pink in the grid, soft violation.                                                                                                                                                                                                                               |
| A04 | Two teachers                      | **decided** co-teaching; both attend.                                                                                                                                                                                                                                                |
| A05 | Weeks                             | **decided** A/B only, week selector 0/A/B.                                                                                                                                                                                                                                           |
| A06 | Terms                             | **out**                                                                                                                                                                                                                                                                              |
| A07 | 0.5 lessons, minute-based periods | **out**                                                                                                                                                                                                                                                                              |
| A08 | Student-level picks / seminars    | **out** v0, no student data anyway                                                                                                                                                                                                                                                   |
| A09 | aSc import without students       | **decided** absent `studentcount` means membership unknown: distinct groups of a cohort do not clash, and one class+subject taught by the same teacher in a slot is room supervision, not a double booking.                                                                          |

## B. Curriculum entry

| #   | Decision                 | Outcome                                                                                                                                                |
| --- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B01 | Primary surface          | **decided** the lesson grid (subjects × classes), with the requirement list as a secondary view.                                                       |
| B02 | Count syntax             | **decided** aSc's syntax (`3`, `2*`, `22`, `221`, `=21`), parsed by `@filcdev/timetable`.                                                              |
| B03 | Teacher in the top panel | **decided** per group, first-letter cycling.                                                                                                           |
| B04 | Right-click menu         | **decided** open, divide, cancel/change division, join, split, rooms, remove.                                                                          |
| B05 | Divisions                | **decided** a `division` table per class with ordered named groups, defaults `1./2. csoport` and `Fiúk/Lányok`, migrated from the 403 existing groups. |
| B06 | Joined classes           | **decided** v0.                                                                                                                                        |
| B07 | Teacher contracts        | **decided** v0.                                                                                                                                        |
| B08 | Bulk add and copy        | **decided** v0.                                                                                                                                        |
| B09 | Room rules               | **decided** allow-list, type and minimum capacity in the lesson dialog, presented as "lehetséges termek".                                              |

## C. Timetable editing

| #   | Decision                | Outcome                                                                                                                        |
| --- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| C01 | Main layout             | **decided** both exist; the whole-school view (classes in rows, days × periods in columns) is the default.                     |
| C02 | Row headers             | **decided** select on click, menu on right-click.                                                                              |
| C03 | Bottom panel            | **decided** one tabbed panel: unplaced cards, verification, generation. The left rail and separate conflict panel are removed. |
| C04 | Card colour             | **decided** teacher by default, switchable to class, room or building.                                                         |
| C05 | Stripes                 | **decided** white no room, red invalid, purple over capacity, bottom-right lock.                                               |
| C06 | Drop feedback           | **decided** green / blue / red / grey slot states while dragging.                                                              |
| C07 | Collision               | **decided** swap or cancel in v0; the multi-card picker is v2.                                                                 |
| C08 | Right-click empty slot  | **decided** "Mi fér ide?" list in v0.                                                                                          |
| C09 | Right-click card        | **decided** remove, lock, info, classroom, related views, edit.                                                                |
| C10 | Auto room on drop       | **decided** yes, white stripe when none is free.                                                                               |
| C11 | Related-timetable strip | **decided** v0.                                                                                                                |
| C12 | Custom views            | **v2**                                                                                                                         |
| C13 | Undo/redo               | **decided** card placements only.                                                                                              |
| C14 | Save                    | **decided** explicit Save; "duplicate as draft" is the Save-as equivalent.                                                     |
| C15 | Multi-user              | **decided** one editor at a time via a hard edit lock; collaborative editing v2.                                               |

## D. Constraints

| #   | Decision             | Outcome                                                                                                                                                                                                          |
| --- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D01 | Architecture         | **decided** hybrid: `time_off` grid + one `timetable_constraint` table.                                                                                                                                          |
| D02 | Time-off             | **decided** three states (allowed / maybe / forbidden) × day × period × week for class, teacher, subject and room. Absence = allowed.                                                                            |
| D03 | Education block      | **decided** auto-derived from weekly load, overridable per class; no gaps by default, `class.maxGapsPerDay` relaxes it.                                                                                          |
| D04 | Relations            | **decided** a fixed set of 30 kinds in code (never a user DSL), added as objects.                                                                                                                                |
| D05 | Strict vs relaxable  | **decided** per constraint and per relation; strict = hard, relaxable = weighted soft and reported as relaxed.                                                                                                   |
| D06 | Teacher limits       | **decided** max/day, max/week, max consecutive, max days/week, max windows/day, first/last period.                                                                                                               |
| D07 | Class limits         | **decided** education block, max/day, max gaps/day, groups start/end together.                                                                                                                                   |
| D08 | Room rules           | **decided** time-off, capacity (soft), same room for a subject's week, max days per week.                                                                                                                        |
| D09 | Qualification        | **decided** soft: prefer qualified, warn otherwise.                                                                                                                                                              |
| D10 | Subject distribution | **decided** max/day, spread over week, not on consecutive days, forbidden days, time window, not after / not same day as, parallel with, same period across classes, no block over a long break, max in an area. |
| D11 | Global settings      | **decided** v0 settings page: bells, periods, days, weeks, defaults.                                                                                                                                             |
| D12 | Building transitions | **decided** max buildings per day and max transfers per day, strict or relaxable.                                                                                                                                |
| D13 | Cross-lesson timing  | **decided** v0.                                                                                                                                                                                                  |
| D14 | Teacher reserve      | **decided** v0 (`teacher.minFreePerPeriod`).                                                                                                                                                                     |
| D15 | Params storage       | **decided** typed `params` JSON, zod discriminated union, one validator per kind.                                                                                                                                |
| D16 | Unsupported wish     | **decided** a code change, not a user-facing DSL.                                                                                                                                                                |

## E. Generator and verification

| #   | Decision              | Outcome                                                                                     |
| --- | --------------------- | ------------------------------------------------------------------------------------------- |
| E01 | Entry                 | **decided** F5 opens the dialog, with the Test button in it.                                |
| E02 | Complexity            | **decided** Normál / Nagy / Maximális = 60 s / 5 min / 20 min.                              |
| E03 | Draft generation      | **decided** v0 ("vázlat": inherent rules only).                                             |
| E04 | Relaxation            | **decided** relaxable constraints may break and are reported.                               |
| E05 | Progress              | **decided** placed/total, best-so-far, trace, current phase.                                |
| E06 | Test                  | **decided** v0, per entity and subset; implemented as a short subset run.                   |
| E07 | Analyze by generation | **v2**                                                                                      |
| E08 | Advisor               | **v2**                                                                                      |
| E09 | Verification UX       | **decided** list at the bottom, click highlights cards, settings link, per-card info.       |
| E10 | Result landing        | **decided** preview only; Accept writes to the draft, Discard does nothing.                 |
| E11 | Statistics            | **decided** v0.                                                                             |
| E12 | Cancel                | **decided** immediate cancel in v0; "finish quickly" v2.                                    |
| E13 | Engine                | **decided** hybrid: greedy constructor + local search with the GA as the exploration layer. |
| E14 | Edit during a run     | **decided** the draft is locked for the duration.                                           |

## F. Data, integration, migration

| #   | Decision            | Outcome                                                                                      |
| --- | ------------------- | -------------------------------------------------------------------------------------------- |
| F01 | Yearly base data    | **decided** CRUD + paste-from-Excel + CSV/XLSX upload.                                       |
| F02 | New school year     | **decided** new cohort rows per year, requirements cloned and renamed; history is preserved. |
| F03 | KRÉTA export        | **decided** Excel primary, aSc XML secondary.                                                |
| F04 | Name alignment      | **decided** align names to KRÉTA's dictionaries; the report proves it.                       |
| F05 | aSc import          | **decided** bootstrap only, then deleted.                                                    |
| F06 | Print               | **decided** per class, teacher, room, subject and whole school; bells, teacher colours.      |
| F07 | Compare versions    | **decided** compare-with-last-saved in v0, compare-with-file v2.                             |
| F08 | Duplicate timetable | **decided** v0, including constraints and time-off.                                          |

## G. Engineering

| #   | Decision            | Outcome                                                                                          |
| --- | ------------------- | ------------------------------------------------------------------------------------------------ |
| G01 | Constraint storage  | **decided** one `timetable_constraint` table + typed params.                                     |
| G02 | Time-off storage    | **decided** one `time_off` table with a scope discriminator.                                     |
| G03 | Division storage    | **decided** `division` table + `group.division_id`; `division_tag` is temporary.                 |
| G04 | Curriculum API      | **decided** grid payload + cell upsert + lesson CRUD + copy/split/join.                          |
| G05 | Save model          | **decided** bulk diff + version, room assigned client-side, server re-validates.                 |
| G06 | Generator placement | **decided** server, in-process, one run at a time, polled.                                       |
| G07 | Generated files     | **decided** OpenAPI and migrations generated, committed.                                         |
| G08 | Permissions         | **decided** campusManage, timetableEdit, timetableGenerate, timetablePublish, timetableSettings. |

## H. Delivery

| #   | Decision              | Outcome                                                                                                             |
| --- | --------------------- | ------------------------------------------------------------------------------------------------------------------- |
| H01 | Release stage         | **decided** v0, local only, until parity; the switch is far away.                                                   |
| H02 | Gate                  | **decided** generate last year's full week with zero unplaced and zero strict violations, publish, export to KRÉTA. |
| H03 | Switch-over           | **decided** during a school break, with the last aSc export kept as the fallback document.                          |
| H04 | Publish notifications | **decided** notify affected teachers (email/push).                                                                  |
| H05 | Group migration       | **decided** migrate the 403 groups into divisions and report gaps.                                                  |
| H06 | Benchmark budgets     | **decided** 60 s / 5 min / 20 min; CI uses 15 s for the gate.                                                       |

## Resolved while completing the spec

| #   | Question                                  | Resolution                                                                                                  |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| R1  | Teacher card colours                      | nullable `teacher.color`, deterministic 12-colour fallback from the id; the colour picker writes the column |
| R2  | `subject.parallelWith` also same room?    | no; only the slot must coincide                                                                             |
| R3  | Publish notifies all or changed teachers? | only teachers with an added, removed or moved card, deduped by `timetable:teacher`                          |
| R4  | Default teacher limits                    | null (no limit); `diagnose` warns when a teacher's load exceeds available slots                             |
| R5  | Collapse unused periods?                  | yes by default, with a "mutató órák" toggle; period 0 collapsed unless used                                 |
