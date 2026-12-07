export const meta = {
  name: 'tt-m4-generator',
  description:
    'Timetable v0 — milestone M4: the generator core (greedy, GA, local search, modes, subset, determinism), the run backend with apply/progress/cancel, the generate dialog and preview, the benchmark on the real fixture, then the gate and reviews.',
  phases: ['Core', 'Backend', 'UI', 'Benchmark', 'Integrate', 'Review', 'Fix'],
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

const STATE = `M1–M3 and the lifecycle are committed and green. The editor opens a seeded draft ('asc-full-week', 663 requirements, 1625 placements), drags, saves with a lock, undoes, compares and prints. Time-off, all 30 relations, settings/bells, statistics and the verification panel work. The generator surface exists in the contract as INTERNAL stubs: generation.start/cancel/apply/progress and the test endpoint. packages/timetable/src/generator exports stubs. The committed fixture packages/timetable/test/fixtures/asc-full-week.json is the benchmark input.`;

const RULES = `Follow AGENTS.md. No new dependencies. Never hand-edit generated files. Do not run git, bun install, bun fmt or repo-wide gates; package-local lint/typecheck/tests only. Read with offset/limit. If the spec contradicts the code, stop and report.`;

async function writer(id, label, phase, brief) {
  return await agent(
    `You are implementing ${id} of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.\n\n${STATE}\n\n${brief}\n\n${RULES}\n\nReturn the JSON schema exactly.`,
    { id, label, model: MODEL, phase, schema: WRITER_SCHEMA }
  );
}

phase('Core');
const [core, backend] = await parallel([
  () =>
    writer(
      'W4.1',
      'generator-core',
      'Core',
      `Read: docs/timetable/agents.md W4.1, docs/timetable/generator.md (all of it), docs/timetable/core.md, docs/timetable/constraints.md, packages/timetable/src/{model,slots,evaluate}.ts, test/helpers.ts.

You own exactly: packages/timetable/src/generator/**, packages/timetable/test/generator.test.ts, packages/timetable/test/bench-2024-25.test.ts.

Deliver the hybrid generator exactly as generator.md states: greedy seed, local search, GA, the normal/draft/test modes, subset generation, fixed and locked placements, unplaced reasons, relaxed reporting, deterministic seeding, and cancellation through a signal. Keep the public signature already exported from the package.

Done when: a fixed seed reproduces identical output; locked and out-of-subset cards never move; gate 1 on the seeded fixture has zero hard violations; gate 2 on a scratch model within 15 s has zero hard and zero unplaced. If gate 2 cannot be met, report the measured numbers and the SHORTEST plausible improvement rather than loosening the test.`
    ),
  () =>
    writer(
      'W4.2',
      'generation-backend',
      'Backend',
      `Read: docs/timetable/agents.md W4.2, docs/timetable/generator.md (run lifecycle, apply), docs/timetable/api.md (generation procedures), docs/timetable/database.md (generation_run), apps/chronos/src/modules/timetable/_generation-router.ts and placement.ts.

You own exactly: apps/chronos/src/modules/timetable/generation/**, apps/chronos/src/modules/timetable/_generation-router.ts, apps/chronos/src/modules/timetable/_module.ts (register the retention cron).

Deliver the run lifecycle: start (only the edit-lock holder, one run at a time in-process), progress writer (queued → running → done/failed, generations and best score), cancel, apply (writes placements on the draft, keeps locked and legacy cards, requirementId intact), the test endpoint (short subset run), and restart marking a stale running row failed. Register the retention job in the module manifest, not in a shared file.

Done when only the lock holder can start, progress advances, apply keeps locked cards, and a restart fails a stale running row.`
    ),
]);

phase('UI');
const [ui, bench] = await parallel([
  () =>
    writer(
      'W4.3',
      'generate-dialog',
      'UI',
      `Read: docs/timetable/agents.md W4.3, docs/timetable/generator.md (modes, presets, preview), docs/timetable/editor.md (preview), the editor components in apps/iris/src/components/timetable/editor/.

You own exactly: apps/iris/src/components/timetable/editor/generate-dialog.tsx, generation-progress.tsx, generation-preview-bar.tsx (all new), and the preview slice in editor-store.ts plus the toolbar button in timetable-page.tsx.

Deliver the generate dialog: Test button, mode (normal/draft/test), complexity preset (60s/5min/20min), subset choice (whole school or a class/teacher), progress with cancel, and the preview overlay with Accept/Discard. The draft must not change until Accept. Never start a run without the lock.

Done when a run can be started, watched, cancelled, previewed and accepted without leaving the timetable view.`
    ),
  () =>
    writer(
      'W4.4',
      'benchmark',
      'Benchmark',
      `Read: docs/timetable/agents.md W4.4, docs/timetable/generator.md (benchmarks), docs/timetable/README.md (where the numbers go), packages/timetable/test/bench-2024-25.test.ts.

You own exactly: packages/timetable/test/bench-2024-25.test.ts, packages/timetable/src/generator/constants.ts (tuning only), docs/timetable/README.md (the measured-numbers section only).

Run the generator on the committed asc-full-week fixture with each preset (60s, 5m, 20m), record soft score, generations, unplaced and elapsed time, and write them into the README section. Tune only constants; do not change the algorithm or the gate thresholds.

Done when the README carries the measured numbers and the benchmark test passes on this machine.`
    ),
]);

phase('Integrate');
const gatePrompt = `You are the integrator for milestone M4 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc. You may run git, bun install, bun fmt and repo-wide gates.

The writers returned:
${JSON.stringify({ core, backend, ui, bench })}

Gate, reporting exact output:
1. bun fmt, bun lint (zero errors), bun typecheck.
2. bun turbo run test --filter='!@filcdev/e2e'.
3. bun run build.
4. apps/chronos: openapi:generate, then openapi:check.
5. Postgres 127.0.0.1:55432 on a fresh scratch DB: migrate, seed the fixture, then exercise a test run, a cancelled run and an apply through the live contract; report the M4 walkthrough steps from docs/timetable/testing.md.
6. The generator determinism test and both gates from testing.md, with their numbers.

Fix integration breakage only. Commit one commit per coherent area, conventional message, never force push. Do not commit a red gate.

Return the JSON schema.`;

const gate = await agent(gatePrompt, {
  id: 'integrator:m4',
  label: 'integrate-m4',
  model: MODEL,
  phase: 'Integrate',
  schema: WRITER_SCHEMA,
});

phase('Review');
async function reviewer(name, focus) {
  return await agent(
    `You are a read-only reviewer for milestone M4 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

Read docs/timetable/README.md, docs/timetable/agents.md W4.1–W4.4, docs/timetable/generator.md, then the code and tests. Targeted files only.

Your focus: ${focus}

Do not edit. Report only what you verified, with file:line. Return the JSON schema.`,
    {
      id: `review:m4:${name}`,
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
      'The algorithm against generator.md: greedy, local search, GA, determinism, modes, subset, fixed cards, unplaced reasons, and the run lifecycle/apply semantics.'
    ),
  () =>
    reviewer(
      'integration',
      'Lock-holder-only start, single in-process run, progress and cancel through the contract, apply preserving locked/legacy cards, cron registration in the manifest, requestId logging and activity.'
    ),
  () =>
    reviewer(
      'tests',
      'Determinism, gate 1 and gate 2, subset/fixed, cancel, apply, and the preview must-not-change-draft-before-accept rule — which of these are asserted and which are only described?'
    ),
]);

const findings = [spec, integration, tests]
  .flatMap((r) => r?.findings ?? [])
  .filter((f) => f.severity === 'blocker' || f.severity === 'major');

let fix = null;
if (findings.length > 0) {
  phase('Fix');
  fix = await agent(
    `You are fixing the M4 review findings in /home/nya/Documents/Code/petrik/filc, branch feat/timetable-v0. You may run git, bun fmt/lint/typecheck and repo-wide tests.

Findings:
${JSON.stringify(findings)}

Fix each in place, minimal and consistent with docs/timetable. Re-run the M4 gate and commit. Return the JSON schema.`,
    {
      id: 'fixer:m4',
      label: 'fix-m4',
      model: MODEL,
      phase: 'Fix',
      schema: WRITER_SCHEMA,
    }
  );
}

return {
  milestone: 'M4',
  core,
  backend,
  ui,
  bench,
  gate,
  reviews: { spec, integration, tests },
  findings,
  fix,
};
