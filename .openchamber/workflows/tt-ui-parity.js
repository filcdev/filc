export const meta = {
  name: 'tt-ui-parity',
  description:
    'Make the timetable UI usable: fix duplicate React keys and page-level data bugs, add tooltips and labels to every icon-only control, and give Manage, Lessons, Settings, Relations, Time-off and the Editor a consistent, readable layout.',
  phases: ['Pages', 'Editor', 'Integrate'],
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['package', 'status', 'filesChanged', 'testsRun', 'handoff'],
  properties: {
    package: { type: 'string' },
    status: { enum: ['done', 'blocked', 'partial'] },
    filesChanged: { type: 'array', items: { type: 'string' } },
    testsRun: {
      type: 'array',
      items: {
        type: 'object',
        required: ['command', 'ok'],
        properties: { command: { type: 'string' }, ok: { type: 'boolean' } },
      },
    },
    stubs: { type: 'array', items: { type: 'string' } },
    blockers: { type: 'array', items: { type: 'string' } },
    handoff: { type: 'string' },
  },
};

const MODEL = 'opencode-go/deepseek-v4.1-flash#low';

const PROBE = `The UI is verified in a real browser, not by tests. Run this after your change (from the repo root):

  cd apps/e2e && SESSION_TOKEN=$(docker exec filc-local-postgres psql -U postgres -d filc -tAc "select token from session limit 1") TIMETABLE_ID=00000000-0000-4000-8000-00000000a5c1 bun run local-probe.ts

It prints one JSON line per route and exits 1 on any console error, page error, 4xx/5xx or icon-only button without a label. Your routes must print zero events and zero unlabeled buttons. Screenshots land in /tmp/opencode/tt-<route>.png.`;

const RULES = `Follow AGENTS.md. No new dependencies. Use the existing design system (@filcdev/ui) and the Tooltip primitive at packages/ui/src/components/tooltip.tsx. Keep the diff focused: this is a UI-quality pass, not a redesign. Do not run git, bun install or repo-wide gates; package-local typecheck/lint/tests plus the probe only.`;

async function writer(id, label, phase, brief) {
  return await agent(
    `You are fixing the timetable UI in the Filc monorepo, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

State: the backend now works and the local database holds a real draft (id 00000000-0000-4000-8000-00000000a5c1) with 663 requirements and 1625 placements. The browser probe currently reports only duplicate React keys and a handful of icon-only buttons without labels, but the pages also look unfinished. The user judges the feature by this UI, so polish matters as much as correctness.

${brief}

${PROBE}

${RULES}

Return the JSON schema exactly.`,
    { id, label, model: MODEL, phase, schema: SCHEMA }
  );
}

phase('Pages');
const [pages, editor, shell] = await parallel([
  () =>
    writer(
      'U1',
      'pages',
      'Pages',
      `Your area: Manage and the lesson grid.

Own exactly:
- apps/iris/src/routes/_private/admin/timetable/manage.tsx
- apps/iris/src/routes/_private/admin/timetable/lessons.tsx
- apps/iris/src/components/timetable/lessons/**
- apps/iris/src/hooks/timetables-admin.ts
- apps/iris/src/hooks/timetable-curriculum.ts
- the en/hu keys for these screens

Fix:
1. The duplicate React key on Manage ("closed:new") — the dialog/remount key must be unique per row and state.
2. Manage: the draft row shows "Aktuális"; render Vázlat for draft, Közzétett for published, Archivált for archived. Valid-from shows "—" although the row has a date; show it. Every icon-only action gets a Tooltip from @filcdev/ui and an aria-label from an existing/new t() key, and the row's actions get a consistent order and spacing.
3. Lessons: 88 duplicate-key console errors. Find the duplicated key (requirement id used twice, e.g. for two week/part entries) and key by the composite cell identity.
4. Lessons readability: the class column headers show raw aSc names; keep them but make the grid legible — frozen subject column, sticky header, compact rows, visible counts with a clear selected state, and the week/class filters aligned in one toolbar row.
5. Empty and loading states for both pages.

Done when the probe prints zero events and zero unlabeled buttons for manage and lessons, and the two screens look deliberate at 1440x900.`
    ),
  () =>
    writer(
      'U2',
      'editor',
      'Editor',
      `Your area: the timetable editor.

Own exactly: apps/iris/src/components/timetable/editor/** (all files), plus the en/hu keys for the editor.

Fix:
1. Toolbar and panels: every icon-only button (undo, redo, save, lock, statistics, print, view switcher, week selector, colour selector, bottom-panel filters, collapse) gets a Tooltip from @filcdev/ui and an aria-label.
2. The grid header currently repeats the period numbers: one day block shows 0..17 and then another 0..5 under the same "Hétfő" heading. Make the day/period header correct: one day heading per day, periods 0..n once per day, and the A/B week pairing legible (a clear A/B marker per position, no silent duplicates).
3. Card readability: subject/teacher/room lines truncate to "Sza..." — give the card a readable hierarchy, at least 3 lines before ellipsis, colour contrast that works on the pale subject colours, and the pink no-teacher stripe as specified.
4. Bottom panel and status bar: consistent padding, readable counts, no overlap with the cookie banner.

Done when the probe prints zero events and zero unlabeled buttons for editor, and the grid is readable at 1440x900 with 18 periods and 35 classes.`
    ),
  () =>
    writer(
      'U3',
      'settings',
      'Pages',
      `Your area: Settings, Relations and Time-off.

Own exactly:
- apps/iris/src/routes/_private/admin/timetable/settings.tsx
- apps/iris/src/routes/_private/admin/timetable/relations.tsx
- apps/iris/src/routes/_private/admin/timetable/time-off.tsx
- apps/iris/src/components/timetable/relations/**
- apps/iris/src/components/timetable/time-off-grid.tsx
- apps/iris/src/components/timetable/statistics-dialog.tsx
- apps/iris/src/hooks/timetable-settings.ts, timetable-relations.ts, timetable-constraints.ts
- the en/hu keys for these screens

Fix:
1. Settings: the bells table repeats "Óra / Kezdés / Vége" above every row — give it one header row, one row per period, 24-hour time display in the Hungarian locale, a single obvious Save bar, and a delete action with a tooltip. Days table: same treatment, and add the missing day-order control only if it is cheap (do not redesign the schema).
2. Relations: header, filters and the add button in one toolbar; the table needs a readable scope/params summary, a hard/soft badge, enabled and strict toggles with tooltips, and an empty state. Dialog: consistent field spacing, labelled group sections, note field present.
3. Time-off: readable grid with sticky headers, a legend for the three states, and a week selector integrated into the toolbar.
4. Every icon-only control on all three screens gets a Tooltip and aria-label.

Done when the probe prints zero events and zero unlabeled buttons for settings, relations and timeoff.`
    ),
]);

phase('Integrate');
const gate = await agent(
  `You are the integrator for the timetable UI parity wave, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc. You may run git, bun fmt, bun lint, bun typecheck and repo-wide tests.

The writers returned:
${JSON.stringify({ pages, editor, shell })}

Then:
1. bun fmt, bun lint, bun typecheck.
2. bun turbo run test --filter='!@filcdev/e2e'.
3. bun run build.
4. The browser probe (see below) over every route; it must report zero events and zero unlabeled buttons.
5. Fix only integration breakage (shared keys, imports, layout collisions). Do not restyle another agent's files.

Probe:
  cd apps/e2e && SESSION_TOKEN=$(docker exec filc-local-postgres psql -U postgres -d filc -tAc "select token from session limit 1") TIMETABLE_ID=00000000-0000-4000-8000-00000000a5c1 bun run local-probe.ts

Commit one commit per area, conventional message, never force push. Do not commit a red gate. Return the JSON schema.`,
  {
    id: 'integrator:ui',
    label: 'integrate-ui',
    model: MODEL,
    phase: 'Integrate',
    schema: SCHEMA,
  }
);

return { pages, editor, shell, gate };
