# aSc parity — what the users already know

Source: the aSc TimeTables online help (English PDF, 248 pages) and the Hungarian
aScÓrarend manual. This file is the reference for the review; it is not the spec. The
"ours (draft)" column describes the spec **as it was at review time**; the outcome of
each gap is recorded in [`decisions.md`](decisions.md) and the corrected spec.

The point is not to clone aSc. It is to keep the **mental model** and the **vocabulary**
the current timetable keepers already have, so the new system is a change of tool, not a
change of job.

## The workflow they follow

From the Hungarian manual, verbatim in structure:

1. **Data in** — subjects, classes, rooms, teachers. Usually imported from Excel/clipboard,
   once a year, then edited rarely.
2. **Lessons in** — for each class, each subject: teacher, room, count per week, groups.
   This is the curriculum, and it is where most of the work happens.
3. **Constraints** — school parameters (bells, periods per day, weeks), per-entity
   time-off, per-entity limits, and a list of "relations" between lessons.
4. **Test** — generate one class/teacher at a time to prove the input is not impossible.
5. **Generate** — complexity level, optional relaxation, watch progress, stop when good.
6. **Verify** — a list of broken constraints; click one and the affected cards light up.
7. **Fix** — move cards by hand, lock what must not move, add a relation, regenerate.
8. **Export/print** — per class/teacher/room, plus the KRÉTA/aSc file.

The manual's own advice is the **iterative loop**: change → test → generate → verify →
advisor. The tool is built around that loop, and so must ours.

## Screen anatomy

```
┌ menu ─ toolbar ───────────────────────────────────────────────┐
│ rows: classes (the "whole" view)                              │
│ columns: days × periods                                       │
│ cells: CARDs (one per period), coloured by teacher            │
├───────────────────────────────────────────────────────────────┤
│ control panel: card info | view-this-teacher/class |          │
│                 UNPLACED CARDS (tabs + filters)               │
│                 or VERIFICATION ERRORS (same place)           │
└───────────────────────────────────────────────────────────────┘
```

Details that matter:

- **Cards** are the unit. A lesson with 3 periods/week becomes 3 identical cards. Split
  lessons show as a half-width (or third-width) card.
- **Card colour = teacher colour.** Left edge strip = teacher colour in the lesson grid.
- **Stripes on cards**: white = no room assigned; red = placed in a forbidden position;
  purple = over capacity; small bottom-right stripe = locked.
- **Row headers** = the entity (class). Click selects, right-click opens its options.
- **Unplaced cards panel** at the bottom, with tabs for all/class/teacher/subject/room and
  a right-click filter ("only double lessons", "only single-section lessons").
- **Verification replaces the panel content.** Errors are listed; clicking one highlights
  the affected cards and greys the rest.
- **Related timetables**: while holding a card, a strip above the grid shows the timetable
  of the card's teacher (and class), so you can see whether a move creates a teacher gap.

## The seven surfaces

| Surface                    | What it does                                                                                              | How users get there                |
| -------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| **Lesson grid**            | subject × class matrix; each cell is the lesson count for that pair, typed as `1`, `2`, `22`, `221`, `2*` | Main menu                          |
| **Lessons / contracts**    | the list of lessons for one class or one teacher, with add/edit/delete                                    | Class → Lessons; Teacher → Lessons |
| **Timetable**              | the cards, in whole / class / teacher / room / subject views                                              | Main                               |
| **Time-off**               | allowed / question-marked / forbidden, per class, teacher, subject, room                                  | Each entity's dialog               |
| **Relations**              | a list of constraint objects, e.g. "these two subjects cannot be on the same day"                         | Main menu → Kapcsolatok            |
| **Generation**             | complexity, relaxation, draft; progress with unplaced count                                               | F5                                 |
| **Verification + advisor** | broken constraints list, suggestions                                                                      | Space; main menu                   |

## The lesson count mini-language

This is the single most-used input in the tool and it must survive verbatim:

| Input | Meaning                                    |
| ----- | ------------------------------------------ |
| `3`   | three single periods                       |
| `2*`  | one double period                          |
| `22`  | two double periods                         |
| `221` | two doubles and one single                 |
| `=21` | 21 single periods (because `21` means 2+1) |

Our `blockLengths` already holds exactly this; we only need the parser and the display.

## The model, mapped

| aSc                                                                | Ours (draft)                                       | Gap                                                                   |
| ------------------------------------------------------------------ | -------------------------------------------------- | --------------------------------------------------------------------- |
| Lesson (teacher, subject, class(es), group, room(s), count, weeks) | `lesson_requirement`                               | we have no "without teacher" and no joined-class action yet           |
| Card                                                               | `lesson` (placement)                               | matches                                                               |
| Division / group                                                   | `group` + `divisionTag`                            | no division manager UI, no automatic 1st/2nd and Boys/Girls divisions |
| Joint classes                                                      | `cohortIds[]`                                      | no editing action                                                     |
| Time-off (3 states × day × period × week)                          | `teacher_unavailability` (2 states, teachers only) | missing for class, subject, room; missing the middle state            |
| Education block (MUST / CAN)                                       | `cohort_constraint` earliest/latest                | missing the per-day shape and the window report                       |
| Card relation                                                      | none                                               | our constraints are fields on entities                                |
| Contract                                                           | none                                               | we have no per-teacher lesson list view                               |
| Verification                                                       | `evaluate()` violations                            | no list UI in the bottom panel, no click-to-highlight                 |
| Advisor                                                            | none                                               | —                                                                     |
| Test / draft / analyze                                             | none                                               | our generator has only one mode                                       |
| Locked card                                                        | `lesson.locked`                                    | matches                                                               |
| Custom views                                                       | none                                               | one fixed set of views                                                |
| Related timetables                                                 | none                                               | —                                                                     |
| Save as / compare with last saved                                  | draft + version                                    | different vocabulary for the same intent                              |
| Print designs                                                      | our existing print dialog                          | our print is simpler                                                  |
| Room supervision                                                   | deferred                                           | out of v0                                                             |
| Seminars / options                                                 | out of scope                                       | deliberate                                                            |
| 4-week / term cycles                                               | out of scope                                       | the school uses A/B only                                              |

## Where we deliberately differ

- **No files.** aSc opens a `.roz` file and "Save as" is how you make a variant. We have
  one live timetable and drafts. Users must still be able to "save a copy to come back to",
  which becomes "duplicate as draft".
- **No 100 relation types.** aSc has a relation for almost every wish. We ship the twenty
  that the school actually uses and make adding one a code change, not a user task.
- **No cloud generator, no mobile generation, no print designer.**
- **The generator is not the only way.** Manual placement with the same collision feedback
  is a first-class path, exactly as in aSc.

## What this means for the draft spec

Three structural changes followed, and the spec now reflects them:

1. The requirement list is no longer the primary surface; the **lesson grid** is.
2. The main timetable view is **classes in rows, days × periods in columns**, the whole
   school on one screen, with the per-entity views still available.
3. The **bottom control panel** holds unplaced cards, verification and generation progress;
   the left rail and the separate conflict panel are gone.
