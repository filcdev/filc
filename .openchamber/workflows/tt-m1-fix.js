export const meta = {
  name: 'tt-m1-fix',
  description:
    'Timetable v0 — M1 fix wave: base-data import (W1.4), the real aSc fixture and regression, backend logging/activity, and the lint debt in the core package and the lesson grid.',
  phases: ['Fix', 'Integrate'],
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

const FREE = [
  'opencode/deepseek-v4.1-flash-free#low',
  'opencode/deepseek-v4.1-flash-free#high',
  'opencode/hy4-flash-free',
  'opencode/mimo-v2.6-flash-free',
];
const PAID = 'opencode-go/deepseek-v4.1-flash#low';

const RULES = `Follow AGENTS.md. No new dependencies. Never edit generated files (migrations, routeTree.gen.ts, openapi/*). Do not run git, bun install, bun fmt or repo-wide gates; package-local tests only. Typecheck and lint are allowed per workspace. Read with offset/limit; at most four documents per prompt. If the spec contradicts the code, stop and report.`;

async function fixer(id, label, brief) {
  const prompt = `You are fixing one area of the Filc timetable v0, branch feat/timetable-v0, in /home/nya/Documents/Code/petrik/filc.

State: wave 0 is committed (campus mounted, old import stack deleted, contract stubs in place). The M1 writers landed the core package, the curriculum backend, the lesson grid and the aSc parser, but the gate is red: bun lint has 82 errors, the W1.4 base-data import stack was never written, and the fixture is missing.

${brief}

${RULES}

Return the JSON schema exactly. If you cannot finish, set status blocked and explain in blockers.`;

  for (const model of FREE) {
    const result = await agent(prompt, {
      id: `${id}:${model}`,
      label,
      model,
      phase: 'Fix',
      schema: WRITER_SCHEMA,
    });
    if (result) {
      return result;
    }
    log(`${id}: ${model} failed, next model`);
  }
  return await agent(prompt, {
    id: `${id}:paid`,
    label,
    model: PAID,
    phase: 'Fix',
    schema: WRITER_SCHEMA,
  });
}

const importBrief = `Your area: W1.4 base-data import, the one deliverable that is entirely missing.

Read: docs/timetable/api.md (the import section, around line 560), docs/timetable/pipeline.md §2, docs/timetable/agents.md W1.4.

You own exactly:
- packages/api/src/domains/timetable/base-import.ts (exists; add the commit result { created, updated, skipped })
- packages/api/src/contract/timetable/import.ts (new)
- packages/api/src/contract/timetable/index.ts (mount it)
- apps/chronos/src/modules/timetable/import.ts (new handler)
- apps/chronos/src/modules/timetable/_import-router.ts (new)
- apps/chronos/src/modules/timetable/_router.ts (mount it)
- apps/iris/src/components/admin/timetable-import-dialog.tsx (new)
- apps/iris/src/routes/_private/admin/timetable/lessons.tsx (empty-year action and paste handling only)

Deliver the preview/commit procedures exactly as api.md names them, a handler that parses tab-separated paste into rows and reports duplicates/invalid rows, the 10 MB / 5000 row limits, and a dialog that shows the preview counts before commit. Use exceljs only if the spec asks for xlsx here; a plain paste path must work.`;

const fixtureBrief = `Your area: the real aSc fixture and the zero-violation regression.

Read: docs/timetable/testing.md (fixtures paragraph and Core unit tests), docs/timetable/agents.md W1.5.

You own exactly:
- apps/chronos/src/database/scripts/export-timetable-fixture.ts (exists)
- packages/timetable/test/fixtures/asc-2024-25.json (new)
- packages/timetable/test/evaluate.test.ts

The real export is at /home/nya/Documents/Code/petrik/petrik-timetables/2024_25-11-04.xml. Postgres runs on 127.0.0.1:55432 (user postgres, password postgres). Create a scratch database filc_fixture, migrate it with bun run db:migrate, then run the bootstrap with that XML (bun run db:timetable-bootstrap -- --database-xml=/home/nya/.../2024_25-11-04.xml), then run the exporter and commit the produced fixture. Add an evaluate test that builds the model from the fixture and asserts zero hard violations.

If the bootstrap or the export fails, report the exact command and the first error as a blocker instead of editing the bootstrap (another agent owns it).`;

const backendBrief = `Your area: backend conventions in the new timetable handlers.

Read: AGENTS.md (Logging And Observability), docs/timetable/api.md (activity log section), docs/timetable/pipeline.md §1.

You own exactly:
- apps/chronos/src/modules/timetable/requirement.ts
- apps/chronos/src/modules/timetable/divisions.ts
- apps/chronos/src/modules/timetable/groups.ts
- apps/chronos/src/database/scripts/bootstrap-timetable.ts

Do:
1. Every write handler in those three files calls recordActivity(context, { action, entityType, entityId, metadata }) after a successful write, in the same transaction where one exists, and includes context.requestId in its logger properties. groups.ts currently has no logging at all.
2. bootstrap-timetable.ts: the qualifications step is report-only in v0. It must count matched and unmatched TeacherSubjectClasses and insert nothing, with no reference to a teacher_subject table. Align the report type to { matched, unmatched }.
3. bootstrap-timetable.ts step 4: only update/link cohorts that the published timetable actually references, never every cohort of the year.
4. bootstrap-timetable.ts requirements step: upsert by natural key on every run instead of returning early when any requirement exists; --force still deletes and recreates.
5. Keep blockLengths intact; do not change generated SQL.

Do not touch the asc/ parser, the schema, or the UI.`;

const coreLintBrief = `Your area: the @filcdev/timetable package — lint errors and two correctness bugs.

Read: docs/timetable/core.md (Count-per-week syntax, Violations), docs/timetable/testing.md (core unit tests).

You own exactly: everything under packages/timetable/src and packages/timetable/test.

Do:
1. Fix every oxlint error in these directories (no-non-null-assertion, unused vars, etc.) without changing behaviour. bun test and bun run typecheck in packages/timetable must stay green.
2. formatCount must round-trip: all singles format as String(n) only when n <= 8, otherwise =<n>. Add round-trip tests for 1..30.
3. legalSlots/canPlace/suitableRooms must respect the division exception used by clash.cohort: two disjoint groups of one division may share a slot, so cohort occupancy is suppressed when only other groups of the same division occupy it. Add a test.
4. suitableRooms must honour forbidden room time-off. Add a test.

Leave evaluate ordering and the constraint validators otherwise as they are.`;

const irisLintBrief = `Your area: the lesson-grid UI lint debt and navigation.

Read: AGENTS.md (Iris Frontend), docs/timetable/editor.md §1, docs/timetable/testing.md (UI).

You own exactly:
- apps/iris/src/components/timetable/lessons/ (every file except lesson-grid.tsx is yours; lesson-grid.tsx is yours too)
- apps/iris/src/hooks/timetable-curriculum.ts
- apps/iris/src/components/admin/sidebar.tsx
- apps/iris/public/locales/en/translation.json
- apps/iris/public/locales/hu/translation.json

Do:
1. Fix every oxlint error in those files: replace non-null assertions with narrowing, give the grid cell/menu elements proper roles, tabIndex, keyboard handlers and aria-labels, and replace window.confirm with the existing delete-confirm dialog or a Dialog-based confirm. Keep behaviour.
2. Add the /admin/timetable/lessons sidebar entry guarded by timetableEdit if it is missing.
3. Ensure the timetable.lessons keys exist in both locales, Hungarian included, and that en/hu key sets match.

Do not touch apps/iris/src/routes/_private/admin/timetable/lessons.tsx, which another agent owns.`;

phase('Fix');
const [imports, fixture, backend, coreLint, irisLint] = await parallel([
  () => fixer('F1', 'import', importBrief),
  () => fixer('F2', 'fixture', fixtureBrief),
  () => fixer('F3', 'backend', backendBrief),
  () => fixer('F4', 'core-lint', coreLintBrief),
  () => fixer('F5', 'iris-lint', irisLintBrief),
]);

phase('Integrate');
const gatePrompt = `You are the integrator for the M1 fix wave of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

The fixers returned:
${JSON.stringify({ imports, fixture, backend, coreLint, irisLint })}

Postgres runs on 127.0.0.1:55432 (user postgres, password postgres).

Gate, reporting the exact output:
1. bun install only if a package.json changed.
2. bun fmt.
3. bun lint — must be zero errors.
4. bun typecheck.
5. bun run test at the root (all workspaces).
6. bun run build.
7. In apps/chronos: bun run openapi:generate then bun run openapi:check.
8. Fresh scratch DB: migrate, seed, then the M1 bootstrap dry-run on /home/nya/Documents/Code/petrik/petrik-timetables/2024_25-11-04.xml and report the assertions.

Fix integration breakage only (imports, wiring, contract mounting, generated files). Do not redesign a package; a package defect goes to blockers with file and reason.

Then commit, one commit per package (timetable package, api contract, chronos, iris), conventional messages, never force push. Do not commit a red gate.

${RULES}

Return the JSON schema with status done only when every gate is green.`;

let gate;
for (const model of [
  'opencode/deepseek-v4.1-flash-free#high',
  'opencode/hy4-flash-free',
]) {
  gate = await agent(gatePrompt, {
    id: `integrator:m1-fix:${model}`,
    label: 'integrate-m1-fix',
    model,
    phase: 'Integrate',
    schema: WRITER_SCHEMA,
  });
  if (gate) {
    break;
  }
}
if (!gate) {
  gate = await agent(gatePrompt, {
    id: 'integrator:m1-fix:paid',
    label: 'integrate-m1-fix',
    model: PAID,
    phase: 'Integrate',
    schema: WRITER_SCHEMA,
  });
}

return { imports, fixture, backend, coreLint, irisLint, gate };
