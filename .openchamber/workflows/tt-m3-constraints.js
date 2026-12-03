export const meta = {
  name: 'tt-m3-constraints',
  description:
    'Timetable v0 — milestone M3: time-off grid, relation kinds and dialogs, settings and statistics, the verification panel, then the gate and the review fleet.',
  phases: ['Constraints', 'Integrate', 'Review', 'Fix'],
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

const STATE = `M1, M2 and the lifecycle are committed and green. The editor opens a draft, drags, saves with a lock, undoes, compares and prints. createDraft, duplicate and publish work, and db:seed:timetable leaves a real draft ('asc-full-week') in the local database. Time-off and constraints procedures exist in the contract as INTERNAL stubs; settings days/periods and statistics are stubs too.`;

const RULES = `Follow AGENTS.md. No new dependencies. Never hand-edit generated files. Do not run git, bun install, bun fmt or repo-wide gates; package-local lint/typecheck/tests only. Read with offset/limit. If the spec contradicts the code, stop and report.`;

async function writer(id, label, phase, brief) {
  return await agent(
    `You are implementing ${id} of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.\n\n${STATE}\n\n${brief}\n\n${RULES}\n\nReturn the JSON schema exactly.`,
    { id, label, model: MODEL, phase, schema: WRITER_SCHEMA }
  );
}

phase('Constraints');
const [timeoff, relations, settings, verification] = await parallel([
  () =>
    writer(
      'W3.1',
      'timeoff',
      'Constraints',
      `Read: docs/timetable/agents.md W3.1, docs/timetable/constraints.md (time-off), docs/timetable/database.md (time_off), docs/timetable/api.md (time-off procedures).

You own exactly:
- apps/chronos/src/modules/timetable/time-off.ts (new handler)
- apps/chronos/src/modules/timetable/_timeoff-router.ts
- apps/iris/src/components/timetable/time-off-grid.tsx (new)
- apps/iris/src/hooks/timetable-constraints.ts (new, or extend if it exists)
- the route that hosts the grid (add it to the timetable admin routes) and its sidebar entry
- en/hu locale keys for it

Deliver the three-state grid (off / maybe / forbidden) for class, teacher, subject and room scopes, a week selector, bulk row/column toggles, and persistence through the existing contract procedures.

Done when clicking a cell cycles the three states, a header toggles the whole row, and a forbidden cell produces timeOff.forbidden on the affected cards in the editor payload.`
    ),
  () =>
    writer(
      'W3.2',
      'relations',
      'Constraints',
      `Read: docs/timetable/agents.md W3.2, docs/timetable/constraints.md (all 30 kinds and their params), docs/timetable/core.md (constraint union), docs/timetable/api.md (constraint procedures).

You own exactly:
- apps/chronos/src/modules/timetable/constraint.ts (new handler)
- apps/chronos/src/modules/timetable/_constraints-router.ts
- apps/iris/src/routes/_private/admin/timetable/relations.tsx (new)
- apps/iris/src/components/timetable/relations/ (new directory: list, dialog, params fields)
- apps/iris/src/hooks/timetable-relations.ts (new)
- en/hu locale keys

Deliver a filterable list with a readable summary per row, an add/edit dialog driven by the kind (the fields come from the kind's params schema), an enable toggle and a strict toggle. Use TanStack Form and the key-remount pattern.

Done when every kind in core.md can be created from the dialog with valid params, unknown params are rejected with VALIDATION, a strict relation shows as hard and a relaxable one as soft.`
    ),
  () =>
    writer(
      'W3.3',
      'settings',
      'Constraints',
      `Read: docs/timetable/agents.md W3.3, docs/timetable/api.md (settings + statistics), docs/timetable/database.md (timetable_setting, day/period/week tables), docs/timetable/editor.md (bell header).

You own exactly:
- apps/chronos/src/modules/timetable/settings.ts (new handler)
- apps/chronos/src/modules/timetable/statistics.ts (new)
- apps/chronos/src/modules/timetable/_settings-router.ts
- apps/chronos/src/modules/timetable/_timetables-router.ts (statistics procedure only)
- apps/iris/src/routes/_private/admin/timetable/settings.tsx (new)
- apps/iris/src/components/timetable/statistics-dialog.tsx (new)
- apps/iris/src/hooks/timetable-settings.ts (new)
- en/hu locale keys, and the sidebar entry for settings

Deliver editing of bells (period start/end), periods, days, weeks and setting defaults, plus the statistics payload (teachers, classes, rooms, subjects, totals) and its dialog from the editor toolbar.

Done when changing a bell time changes the grid header, and statistics match a manual count on the asc-full-week fixture.`
    ),
  () =>
    writer(
      'W3.4',
      'verification',
      'Constraints',
      `Read: docs/timetable/agents.md W3.4, docs/timetable/editor.md §2.9 (bottom panel), docs/timetable/core.md (evaluate/diagnose), docs/timetable/constraints.md.

You own exactly:
- apps/iris/src/components/timetable/editor/verification-list.tsx (new)
- the verification tab in apps/iris/src/components/timetable/editor/bottom-panel.tsx
- small additions to the editor store/page needed to select and highlight a violation
- en/hu locale keys

Deliver the verification tab: violations grouped by code, the human summary per row, click to highlight exactly the affected cards (dim the rest), a link to the relevant settings/relations screen, and per-card info filtering.

Done when clicking a violation dims the grid and highlights exactly the affected cards, and a card's Info lists only its own violations.`
    ),
]);

phase('Integrate');
const gatePrompt = `You are the integrator for milestone M3 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc. You may run git, bun install, bun fmt and repo-wide gates.

The writers returned:
${JSON.stringify({ timeoff, relations, settings, verification })}

Gate, reporting exact output:
1. bun fmt, bun lint (zero errors), bun typecheck.
2. bun turbo run test --filter='!@filcdev/e2e'.
3. bun run build.
4. apps/chronos: openapi:generate, then openapi:check.
5. Postgres 127.0.0.1:55432 on a fresh scratch DB: migrate, seed the fixture, then exercise time-off and constraint create/update/delete through the live contract and report each step of the M3 walkthrough in docs/timetable/testing.md.

Fix integration breakage only. Commit one commit per coherent area, conventional message, never force push. Do not commit a red gate.

Return the JSON schema.`;

const gate = await agent(gatePrompt, {
  id: 'integrator:m3',
  label: 'integrate-m3',
  model: MODEL,
  phase: 'Integrate',
  schema: WRITER_SCHEMA,
});

phase('Review');
async function reviewer(name, focus) {
  return await agent(
    `You are a read-only reviewer for milestone M3 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

Read docs/timetable/README.md, docs/timetable/agents.md W3.1–W3.4, docs/timetable/constraints.md, then the code and tests. Targeted files only.

Your focus: ${focus}

Do not edit. Report only what you verified, with file:line. Return the JSON schema.`,
    {
      id: `review:m3:${name}`,
      label: `review-${name}`,
      model: MODEL,
      phase: 'Review',
      schema: REVIEW_SCHEMA,
    }
  );
}

const [spec, integration, tests] = await parallel([
  () =>
    reviewer(
      'spec',
      'All 30 kinds creatable and validated, the three-state time-off semantics per scope, settings/bells wiring, statistics accuracy, verification highlighting and per-card info.'
    ),
  () =>
    reviewer(
      'integration',
      'Mounting and permissions, requestId logging, activity records, i18n parity, sidebar entries, and that violation codes used by the UI all exist in evaluate().'
    ),
  () =>
    reviewer(
      'tests',
      'Do the M3 tests assert the documented rules for time-off, constraint validation and statistics, or only happy paths? Name the missing cases from testing.md.'
    ),
]);

const findings = [spec, integration, tests]
  .flatMap((r) => r?.findings ?? [])
  .filter((f) => f.severity === 'blocker' || f.severity === 'major');

let fix = null;
if (findings.length > 0) {
  phase('Fix');
  fix = await agent(
    `You are fixing the M3 review findings in /home/nya/Documents/Code/petrik/filc, branch feat/timetable-v0. You may run git, bun fmt/lint/typecheck and repo-wide tests.

Findings:
${JSON.stringify(findings)}

Fix each in place, keep changes minimal and consistent with docs/timetable. Re-run the M3 gate and commit. Return the JSON schema.`,
    {
      id: 'fixer:m3',
      label: 'fix-m3',
      model: MODEL,
      phase: 'Fix',
      schema: WRITER_SCHEMA,
    }
  );
}

return {
  milestone: 'M3',
  timeoff,
  relations,
  settings,
  verification,
  gate,
  reviews: { spec, integration, tests },
  findings,
  fix,
};
