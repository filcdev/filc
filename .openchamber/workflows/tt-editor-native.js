export const meta = {
  name: 'tt-editor-native',
  description:
    'Redesign the timetable editor as a dense native-style application (flat toolbars, no rounded cards) and fix its render cost, verified by the browser probe and the timing probe.',
  phases: ['Core', 'Chrome', 'Integrate'],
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

const BASELINE = `Measured baseline in the running dev app (1440x900, draft with 1625 placements, 663 requirements, 35 cohorts, 17 periods): editor load 1509 ms, card selection 299 ms, keyboard move 66 ms. Every RPC is 5-8 ms, so the cost is client rendering: the whole model is rebuilt and evaluated (buildModel + evaluate + diagnose over 1625 placements) on state changes, then the entire 35x17 grid re-renders.`;

const DESIGN = `Design rules for the whole editor. It must read as a native scheduling application, not a web dashboard:

- Full-bleed: the editor owns the viewport under the admin navbar. No page padding, no rounded containers, no shadows, no card-in-card.
- Flat chrome: 1px borders (border-border), background tokens only. Buttons are 28px tall, 12px text, square (rounded-none), 6-8px horizontal padding, icon + label where there is room.
- Density: toolbar rows 32-40px, grid header 44px (day + A/B), period subheader 20px, rows 44px in the whole-school view, 11-12px text.
- Grid: sticky class column (~120px) and sticky day header, 1px cell borders, a subtle zebra or hover tint, selected cells with a 2px inset ring.
- Cards: fill their cell edge to edge (2px inset at most), square, 2px left colour bar, subject short on line 1, teacher short and room on line 2, 11px, truncate. Pink tint when no teacher. Red inset ring on a hard violation. Never rounded or shadowed.
- Bottom panel: flat tab strip (Unplaced / Verification / Generate), 200px default height, draggable top edge to resize, collapse toggle. Dense list rows.
- Status bar: 24px, 11px text, counts on the left, version and save state on the right.
- Keyboard first: arrow keys move cell focus, Shift+arrows move the focused card, 0/A/B switch week, Delete removes, Ctrl+Z/Ctrl+Shift+Z undo/redo, Ctrl+S save, Escape closes menus. Focus rings only with :focus-visible.
- Tooltips on every icon-only control, from @filcdev/ui Tooltip, label from an existing or new t() key.`;

const PERF = `Performance requirements (measured by the timing probe):
- Compute buildModel, evaluate and diagnose once per placements change, never per render and never for selection, menu or week changes.
- Build two indexes in that same pass: violations by placementId and violations by slot (day/period/week). Cells read the slot index; cards read their own list.
- Memoize the layout by (model, view, colourBy), and memoize each cell and card component with primitive props (React.memo). No inline arrays/objects as props.
- Add 'contain: layout paint style' to cells (and rows where safe) to isolate layout.
- Selection and menus must not reconstruct the model or the layout.
- Budgets: load <= 1000 ms, selection click <= 50 ms, keyboard move <= 100 ms on the dev server.`;

const VERIFY = `Verification (run both):
  cd apps/e2e
  SESSION_TOKEN=$(docker exec filc-local-postgres psql -U postgres -d filc -tAc "select token from session limit 1") TIMETABLE_ID=00000000-0000-4000-8000-00000000a5c1 bun run local-probe.ts
  SESSION_TOKEN=$(docker exec filc-local-postgres psql -U postgres -d filc -tAc "select token from session limit 1") TIMETABLE_ID=00000000-0000-4000-8000-00000000a5c1 bun run local-perf.ts
The probe must print zero events and zero unlabeled buttons on every route; the perf probe must pass its budgets. Screenshots land in /tmp/opencode/tt-<route>.png.`;

const RULES = `Follow AGENTS.md. No new dependencies. Use @filcdev/ui primitives and the existing tokens; no hard-coded colours. Keep every existing editor feature working: drag, swap, keyboard move, remove to panel, context menus, what-fits, undo/redo, save with lock, compare, print, verification highlighting, generate button. Do not run git, bun install or repo-wide gates; package-local typecheck/lint/tests plus the two probes.`;

async function writer(id, label, phase, brief) {
  return await agent(
    `You are redesigning the Filc timetable editor, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

${BASELINE}

${DESIGN}

${PERF}

${brief}

${VERIFY}

${RULES}

Return the JSON schema exactly.`,
    { id, label, model: MODEL, phase, schema: SCHEMA }
  );
}

phase('Core');
const core = await writer(
  'E1',
  'editor-core',
  'Core',
  `Your package: the editor shell, the grid and the render cost.

Own exactly:
- apps/iris/src/routes/_private/admin/route.tsx (only to give the editor route a full-bleed, overflow-hidden wrapper: detect /admin/timetable/editor in the pathname)
- apps/iris/src/routes/_private/admin/timetable/editor.$timetableId.tsx
- apps/iris/src/components/timetable/editor/timetable-page.tsx
- apps/iris/src/components/timetable/editor/timetable-grid.tsx
- apps/iris/src/components/timetable/editor/card.tsx
- apps/iris/src/components/timetable/editor/editor-store.ts
- apps/iris/src/components/timetable/editor/use-card-dnd.ts

Build the new shell with placeholder slots for the chrome another agent will refine: a 40px toolbar row (title, view tabs, week segment, colour select, undo/redo/save, statistics/print), a flex-1 grid, a 200px bottom panel area with tab strip, a 24px status bar.

Do the performance work in this package: one derived pass for model + violations + indexes, memoized layout and cells, primitives-only props, containment, selection that does not rebuild the model.

The grid must render the whole school readably: sticky class column and day header, square cards with colour bars, A/B badges, pink no-teacher cards, violation rings.

Done when local-perf.ts reports load <= 1000 ms, click <= 50 ms, move <= 100 ms, and local-probe.ts is clean for the editor route.`
);

phase('Chrome');
const chrome = await writer(
  'E2',
  'editor-chrome',
  'Chrome',
  `Your package: the editor's chrome on top of E1 (already in the tree).

Own exactly:
- apps/iris/src/components/timetable/editor/control-panel.tsx
- apps/iris/src/components/timetable/editor/view-switcher.tsx
- apps/iris/src/components/timetable/editor/week-selector.tsx
- apps/iris/src/components/timetable/editor/color-by-selector.tsx
- apps/iris/src/components/timetable/editor/bottom-panel.tsx
- apps/iris/src/components/timetable/editor/card-menu.tsx
- apps/iris/src/components/timetable/editor/what-fits-menu.tsx
- apps/iris/src/components/timetable/editor/related-strip.tsx
- apps/iris/src/components/timetable/icon-button.tsx
- the toolbar section of timetable-page.tsx (edit only the toolbar/bottom-panel wiring, not the data flow)
- the en/hu keys for these controls

Rework these into flat native chrome: flat segmented view/week switches (28px tall, square, selected state by background token), a compact icon+label toolbar, a context menu with 28px dense rows, a resizable bottom panel with a draggable top edge and a flat tab strip, and a related strip that does not steal grid height. Every icon-only control goes through the labeled IconButton with a Tooltip.

Keep all existing actions wired. Do not touch the grid, card, store or dnd.

Done when local-probe.ts is clean on every route and local-perf.ts still passes its budgets.`
);

phase('Integrate');
const gate = await agent(
  `You are the integrator for the timetable editor redesign, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc. You may run git, bun fmt, bun lint, bun typecheck and repo-wide tests.

The writers returned:
${JSON.stringify({ core, chrome })}

Gate:
1. bun fmt, bun lint, bun typecheck.
2. bun turbo run test --filter='!@filcdev/e2e'.
3. bun run build.
4. local-probe.ts over every route: zero events, zero unlabeled buttons.
5. local-perf.ts: load <= 1000 ms, click <= 50 ms, move <= 100 ms. Report the numbers.
6. Check the editor screenshots /tmp/opencode/tt-editor.png renders the whole-school grid with sticky class column, square cards and the A/B badges.

Fix integration breakage only. Commit one commit per area, conventional message, never force push. Do not commit a red gate; report the numbers even when green.

Return the JSON schema.`,
  {
    id: 'integrator:editor',
    label: 'integrate-editor',
    model: MODEL,
    phase: 'Integrate',
    schema: SCHEMA,
  }
);

return { core, chrome, gate };
