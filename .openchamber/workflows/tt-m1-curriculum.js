export const meta = {
  name: 'tt-m1-curriculum',
  description:
    'Timetable v0 — milestone M1: foundation (campus, schema, contract, repo fixes) and the curriculum (core engine, lesson grid, import, bootstrap).',
  phases: ['Foundation', 'Core', 'Curriculum', 'Integrate', 'Review'],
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

// Free first, in the user's order, then exactly one paid fallback.
const FREE = [
  'opencode/deepseek-v4.1-flash-free#low',
  'opencode/deepseek-v4.1-flash-free#high',
  'opencode/hy4-flash-free',
  'opencode/mimo-v2.6-flash-free',
];
const PAID = 'opencode-go/deepseek-v4.1-flash#low';

const RULES = `Follow AGENTS.md. No new dependencies. Never edit generated files. Do not run git, bun install, bun fmt or repo-wide gates; package-local tests only. If the spec contradicts the code, stop and report instead of inventing. Read files with offset/limit; the context window is small: at most four documents, never a whole directory.`;

const writerPrompt = (
  id,
  title,
  findings
) => `You are implementing ${id} — ${title} — of the Filc timetable v0 in /home/nya/Documents/Code/petrik/filc, branch feat/timetable-v0.

Read, in this order and only with targeted offsets:
1. docs/timetable/README.md
2. docs/timetable/agents.md — the ${id} section: ownership, deliverables, done-when
3. the documents that section names
4. docs/timetable/validation.md — ${findings}

You own exactly the files the ${id} section lists; everything else is read-only. If the work needs an edit outside them, return status "blocked" with the file and the reason.

${RULES}

Return the JSON schema exactly. Be precise about filesChanged and testsRun.`;

async function writer(id, title, phase, findings, label) {
  const prompt = writerPrompt(id, title, findings);
  for (const model of FREE) {
    const result = await agent(prompt, {
      id: `${id}:${model}`,
      label: label ?? id,
      model,
      phase,
      schema: WRITER_SCHEMA,
    });
    if (result) {
      return result;
    }
    log(`${id}: ${model} failed, next model`);
  }
  return await agent(prompt, {
    id: `${id}:paid`,
    label: label ?? id,
    model: PAID,
    phase,
    schema: WRITER_SCHEMA,
  });
}

async function reviewer(name, focus) {
  const prompt = `You are a read-only reviewer for the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

Read docs/timetable/README.md, then docs/timetable/agents.md for the packages in milestone M1, then the package code and tests. The context window is small: read targeted files, not directories.

Your focus: ${focus}

Do not edit anything. Report only what you verified in the code, with file:line. Return the JSON schema.`;
  for (const model of FREE) {
    const result = await agent(prompt, {
      id: `review:${name}:${model}`,
      label: `review-${name}`,
      model,
      phase: 'Review',
      schema: REVIEW_SCHEMA,
    });
    if (result) {
      return result;
    }
  }
  return await agent(prompt, {
    id: `review:${name}:paid`,
    label: `review-${name}`,
    model: PAID,
    phase: 'Review',
    schema: REVIEW_SCHEMA,
  });
}

async function integrator(name, request) {
  const prompt = `You are the integrator for ${name} of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

${request}

Gate, in order, reporting the exact output of each:
1. pg-dispo start (if Postgres is not running) and confirm DATABASE_URL.
2. bun install only if a package.json changed.
3. bun fmt, bun lint, bun typecheck.
4. The package tests named in docs/timetable/testing.md for the wave; handler tests need the migrated test database.
5. bun run build.
6. Contract waves: bun run openapi:generate in apps/chronos, then bun run openapi:check.
7. Data waves: bootstrap --dry-run on the production dump and check the report assertions.

Fix only integration breakage (imports, call sites, wiring, generated artifacts). Do not redesign a package. A package defect goes into blockers with file and reason.

Commit after each package's gate passes, one commit per package, conventional message, never force push. Do not commit a red gate.

${RULES}

Return the JSON schema with status done only when every gate is green.`;
  for (const model of [
    'opencode/deepseek-v4.1-flash-free#high',
    'opencode/hy4-flash-free',
  ]) {
    const result = await agent(prompt, {
      id: `integrator:${name}:${model}`,
      label: `integrate-${name}`,
      model,
      phase: 'Integrate',
      schema: WRITER_SCHEMA,
    });
    if (result) {
      return result;
    }
  }
  return await agent(prompt, {
    id: `integrator:${name}:paid`,
    label: `integrate-${name}`,
    model: PAID,
    phase: 'Integrate',
    schema: WRITER_SCHEMA,
  });
}

// ---------------------------------------------------------------- foundation
phase('Foundation');

const w01 = await writer(
  'W0.1',
  'Campus module extraction',
  'Foundation',
  'V3, V4 and V5 touch this package.',
  'campus'
);
const w02 = await writer(
  'W0.2',
  'Schema and migration',
  'Foundation',
  'V7, V13 and V17 touch this package.',
  'schema'
);
const w03 = await writer(
  'W0.3',
  'Contract, stubs and core skeleton',
  'Foundation',
  'V1, V2 and V18 touch this package.',
  'contract'
);
const w04 = await writer(
  'W0.4',
  'Repository integration fixes and seed rewrite',
  'Foundation',
  'V5, V6, V8, V11 and V20 are this package.',
  'repo-fixes'
);

const gate0 = await integrator(
  'Wave 0',
  `The foundation writers returned:
${JSON.stringify({ w01, w02, w03, w04 })}

Verify: bun typecheck; a fresh database migrates; db:seed runs; openapi:check; the app boots; no import:timetable or timetable-import remains.`
);

// A writer can report blocked on something the integrator resolves; only a red gate stops the run.
if (gate0?.status !== 'done') {
  return { stop: 'foundation gate red', w01, w02, w03, w04, gate0 };
}

// --------------------------------------------------------------------- core
phase('Core');

const w11 = await writer(
  'W1.1',
  'Core model, count syntax, constraints, diagnostics, slots',
  'Core',
  'V4 moves the text helpers here.',
  'core'
);

if (w11?.status === 'blocked') {
  return { stop: 'core blocked', w11, gate0 };
}

// --------------------------------------------------------------- curriculum
phase('Curriculum');

const [w12, w13, w14, w15] = await parallel([
  () =>
    writer(
      'W1.2',
      'Curriculum and divisions backend',
      'Curriculum',
      'V1 and V2 are this package.',
      'curriculum-backend'
    ),
  () =>
    writer(
      'W1.3',
      'Lesson grid UI',
      'Curriculum',
      'Read V2 and V15.',
      'lesson-grid'
    ),
  () =>
    writer(
      'W1.4',
      'Base-data import',
      'Curriculum',
      'V12 limits the upload size.',
      'import'
    ),
  () =>
    writer(
      'W1.5',
      'Bootstrap, parser move and fixture',
      'Curriculum',
      'V7 and V11 are this package.',
      'bootstrap'
    ),
]);

const gate1 = await integrator(
  'Milestone M1',
  `The curriculum writers returned:
${JSON.stringify({ w11, w12, w13, w14, w15 })}

Then run the M1 walkthrough in docs/timetable/testing.md and report each step.
Milestone stop: after this gate the fleet waits for the user.`
);

// ------------------------------------------------------------------- review
phase('Review');

const [specReview, integrationReview, testReview] = await parallel([
  () =>
    reviewer(
      'spec',
      'Compare every M1 package against docs/timetable/agents.md, constraints.md and editor.md. Look for invented interfaces, dropped requirements, stubs and TODOs.'
    ),
  () =>
    reviewer(
      'integration',
      'Check imports and call sites the renames touch, permissions, logging with requestId, activity records, i18n keys, and the cron/manifest registration.'
    ),
  () =>
    reviewer(
      'tests',
      'For every M1 test: does it assert the documented rule, or only that a mock was called? Name missing cases from testing.md.'
    ),
]);

return {
  milestone: 'M1',
  foundation: { w01, w02, w03, w04, gate0 },
  curriculum: { w11, w12, w13, w14, w15, gate1 },
  reviews: { specReview, integrationReview, testReview },
};
