export const meta = {
  name: 'tt-m2-editor',
  description:
    'Timetable v0 — milestone M2: placements backend and edit lock, the timetable view shell, drag/interaction, save/undo/compare/print, then the gate and the review fleet.',
  phases: [
    'Backend',
    'Shell',
    'Interaction',
    'Save',
    'Integrate',
    'Review',
    'Fix',
  ],
};

const WRITER_SCHEMA = {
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

const REVIEW_SCHEMA = {
  type: 'object',
  required: ['verdict', 'findings'],
  properties: {
    verdict: { enum: ['pass', 'fail'] },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['severity', 'where', 'issue', 'fix'],
        properties: {
          severity: { enum: ['blocker', 'major', 'minor', 'nit'] },
          where: { type: 'string' },
          issue: { type: 'string' },
          fix: { type: 'string' },
        },
      },
    },
  },
};

const MODEL = 'opencode-go/deepseek-v4.1-flash#low';

const STATE = `M1 is committed and green: the core package (count, model, evaluate, diagnose, slots), the curriculum backend and lesson grid, base-data import, the aSc reader and the committed full-week fixture all work. Every timetable procedure exists in the contract; placements.* and the lock procedures are still INTERNAL 'not implemented' stubs. The old aSc import stack is gone.`;

const RULES = `Follow AGENTS.md. No new dependencies. Never hand-edit generated files (migrations, routeTree.gen.ts, openapi/*). Do not run git, bun install, bun fmt or repo-wide gates; package-local lint/typecheck/tests only. Read with offset/limit. If the spec contradicts the code, stop and report instead of inventing.`;

async function writer(id, label, phase, brief) {
  const prompt = `You are implementing ${id} of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

${STATE}

${brief}

${RULES}

Return the JSON schema exactly.`;
  return await agent(prompt, {
    id,
    label,
    model: MODEL,
    phase,
    schema: WRITER_SCHEMA,
  });
}

phase('Backend');
const backend = await writer(
  'W2.1',
  'placements',
  'Backend',
  `Read: docs/timetable/agents.md W2.1, docs/timetable/api.md (placements + lock sections), docs/timetable/core.md, docs/timetable/database.md (placement/timetable tables).

You own exactly:
- apps/chronos/src/modules/timetable/placement.ts (new)
- apps/chronos/src/modules/timetable/edit-lock.ts (new)
- apps/chronos/src/modules/timetable/editor-payload.ts (new)
- apps/chronos/src/modules/timetable/_placements-router.ts (stubs exist)
- apps/chronos/src/modules/timetable/_timetables-router.ts (lock procedures only)
- packages/api/src/domains/timetable/placement.ts and edit-lock.ts (add only missing wire schemas)

Deliver getForTimetable (the editor payload), save (version + lock check, structural error writes nothing, clashing save succeeds and returns violations), validate, suggestSlots, whatFits, and lock/heartbeat/unlock/forceUnlock. Permissions as api.md says. Log with context.requestId and record activity on lock changes and saves.

Done when: save without the lock answers CONFLICT; a stale lock (2 min) can be taken; a published timetable is never written; a clashing save succeeds and returns its violations. Add handler tests only if a harness exists; otherwise report what you verified manually.`
);

phase('Shell');
const shell = await writer(
  'W2.2',
  'view-shell',
  'Shell',
  `Read: docs/timetable/agents.md W2.2, docs/timetable/editor.md §1, docs/timetable/api.md (editor payload), docs/timetable/testing.md.

You own exactly:
- apps/iris/src/routes/_private/admin/timetable/editor.$timetableId.tsx (new)
- apps/iris/src/hooks/timetable-editor.ts (new)
- apps/iris/src/components/timetable/editor/ (new directory: timetable-page, timetable-grid, card, control-panel, view-switcher, week-selector, color-by-selector)
- apps/iris/src/components/timetable/editor/editor-store.ts (new)
- the sidebar entry for the editor if one is needed

Deliver the five views with the whole-school grid as default, cards with subject colour, stripes and the week badge, the week selector (0/A/B), hover info, and read-only rendering from the editor payload. Use the existing hooks/orpc pattern and the core package for block fit checks. No drag yet.

Done when: the full-week fixture renders in one commit, all five views switch instantly, and week 0/A/B show the right cards.`
);

phase('Interaction');
const interaction = await writer(
  'W2.3',
  'interaction',
  'Interaction',
  `Read: docs/timetable/agents.md W2.3, docs/timetable/editor.md §2–§5, docs/timetable/api.md (placements).

The W2.2 shell is in the tree. You own:
- apps/iris/src/components/timetable/editor/use-card-dnd.ts (new)
- apps/iris/src/components/timetable/editor/bottom-panel.tsx (new)
- apps/iris/src/components/timetable/editor/card-menu.tsx (new)
- apps/iris/src/components/timetable/editor/what-fits-menu.tsx (new)
- apps/iris/src/components/timetable/editor/related-strip.tsx (new)
- edits to the W2.2 shell files where interaction needs them (timetable-grid, card, timetable-page, editor-store)

Deliver drag between days and periods with slot feedback, swap-or-cancel on an occupied slot, auto room selection, removal to the bottom panel, the unplaced tab with filters, right-click menus, "Mi fér ide?" from suggestSlots/whatFits, card info, and keyboard moves.

Done when: dragging a block across days works, dropping on an occupied slot swaps, a forbidden position gets a red stripe, and a card placed without a room gets a white one.`
);

phase('Save');
const save = await writer(
  'W2.4',
  'save-print',
  'Save',
  `Read: docs/timetable/agents.md W2.4, docs/timetable/editor.md §6–§9, docs/timetable/api.md, docs/timetable/testing.md.

The shell and interaction are in the tree. You own:
- apps/iris/src/components/timetable/editor/compare-dialog.tsx (new)
- apps/iris/src/components/timetable/editor/print-dialog.tsx (new)
- apps/iris/src/hooks/use-blocker.ts (new)
- edits to the toolbar/control-panel and the editor hook for the save path and undo/redo

Deliver version save with conflict reload (the lock error), undo/redo over placements in the store, compare with the opened snapshot by card id and slot, blocked navigation when there are unsaved changes, and the five print sheets with one page per entity.

Done when: undo/redo survives creating and deleting cards, a conflict reloads the payload, compare highlights only moved cards, and each print sheet prints one page per entity.`
);

phase('Integrate');
const gatePrompt = `You are the integrator for milestone M2 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc. You may run git, bun install, bun fmt and repo-wide gates.

The writers returned:
${JSON.stringify({ backend, shell, interaction, save })}

Gate, reporting exact output:
1. bun fmt, bun lint (zero errors), bun typecheck.
2. bun turbo run test --filter='!@filcdev/e2e'.
3. bun run build.
4. apps/chronos: openapi:generate, then openapi:check.
5. Postgres 127.0.0.1:55432: fresh scratch DB, migrate, seed, then exercise the placement save/lock contract with a short script or test and report each step of the M2 walkthrough in docs/timetable/testing.md.

Fix integration breakage only. Commit one commit per coherent area, conventional message, never force push. Do not commit a red gate.

Return the JSON schema.`;

const gate = await agent(gatePrompt, {
  id: 'integrator:m2',
  label: 'integrate-m2',
  model: MODEL,
  phase: 'Integrate',
  schema: WRITER_SCHEMA,
});

phase('Review');
async function reviewer(name, focus) {
  const prompt = `You are a read-only reviewer for milestone M2 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

Read docs/timetable/README.md, docs/timetable/agents.md W2.1–W2.4, docs/timetable/editor.md, then the code and tests. Targeted files only.

Your focus: ${focus}

Do not edit. Report only what you verified, with file:line. Return the JSON schema.`;
  return await agent(prompt, {
    id: `review:m2:${name}`,
    label: `review-${name}`,
    model: MODEL,
    phase: 'Review',
    schema: REVIEW_SCHEMA,
  });
}

const [spec, integration, tests] = await parallel([
  () =>
    reviewer(
      'spec',
      'Every M2 package against editor.md and api.md: five views, week selector, drag/swap, bottom panel, what-fits, lock semantics, save/conflict, undo/redo, compare, print.'
    ),
  () =>
    reviewer(
      'integration',
      'Imports and mount points, permissions, requestId logging, activity records, i18n keys in en and hu, and that the editor route is reachable from the sidebar.'
    ),
  () =>
    reviewer(
      'tests',
      'Do the W2 tests assert the documented rules, especially the save-without-lock CONFLICT, stale takeover, published-never-written and conflict reload? Name missing cases.'
    ),
]);

const findings = [spec, integration, tests]
  .flatMap((r) => r?.findings ?? [])
  .filter((f) => f.severity === 'blocker' || f.severity === 'major');

let fix = null;
if (findings.length > 0) {
  phase('Fix');
  fix = await agent(
    `You are fixing the M2 review findings in /home/nya/Documents/Code/petrik/filc, branch feat/timetable-v0. You may run git, bun fmt/lint/typecheck and repo-wide tests.

Findings:
${JSON.stringify(findings)}

Fix each in place, keep changes minimal and consistent with docs/timetable. Re-run the M2 gate and commit. Return the JSON schema.`,
    {
      id: 'fixer:m2',
      label: 'fix-m2',
      model: MODEL,
      phase: 'Fix',
      schema: WRITER_SCHEMA,
    }
  );
}

return {
  milestone: 'M2',
  backend,
  shell,
  interaction,
  save,
  gate,
  reviews: { spec, integration, tests },
  findings,
  fix,
};
