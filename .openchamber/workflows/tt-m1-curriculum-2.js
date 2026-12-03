export const meta = {
  name: 'tt-m1-curriculum-2',
  description:
    'Timetable v0 — milestone M1, part 2: the curriculum (core engine, curriculum backend, lesson grid, base import, bootstrap) after wave 0 landed, then the M1 gate and the review fleet.',
  phases: ['Core', 'Curriculum', 'Integrate', 'Review', 'Fix'],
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

const FREE = [
  'opencode/deepseek-v4.1-flash-free#low',
  'opencode/deepseek-v4.1-flash-free#high',
  'opencode/hy4-flash-free',
  'opencode/mimo-v2.6-flash-free',
];
const PAID = 'opencode-go/deepseek-v4.1-flash#low';

const WAVE0 = `Wave 0 already landed at commit ffa0baa3 on this branch: campus.* is mounted (the handlers still physically live in modules/navigator), permissions.importTimetable is gone, the old timetable-import package is deleted, docs/timetable/api.md now includes classroomTypes in editorPayloadSchema, and every new timetable procedure exists in the contract as an INTERNAL 'not implemented' stub. packages/timetable exports the full surface as throwing stubs.`;

const RULES = `Follow AGENTS.md. No new dependencies. Never edit generated files (migrations, routeTree.gen.ts, openapi/*). Do not run git, bun install, bun fmt or repo-wide gates; package-local tests only. If the spec contradicts the code, stop and report instead of inventing. Read files with offset/limit; the context window is small: at most four documents, never a whole directory.`;

const writerPrompt = (
  id,
  title,
  findings
) => `You are implementing ${id} — ${title} — of the Filc timetable v0 in /home/nya/Documents/Code/petrik/filc, branch feat/timetable-v0.

${WAVE0}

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

Wave 0 landed at ffa0baa3 (campus mounted, import stack deleted, contract stubs in place). This milestone delivered the core package, the curriculum backend, the lesson grid UI, base-data import and bootstrap.

Read docs/timetable/README.md, then docs/timetable/agents.md for W1.1–W1.5, then the package code and tests. The context window is small: read targeted files, not directories.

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

${WAVE0}

${request}

Gate, in order, reporting the exact output of each:
1. Postgres is already running on 127.0.0.1:55432 (user postgres/postgres, database filc).
2. bun install only if a package.json changed.
3. bun fmt, bun lint, bun typecheck.
4. The package tests named in docs/timetable/testing.md for the milestone; handler tests need the migrated test database.
5. bun run build.
6. bun run openapi:generate in apps/chronos, then bun run openapi:check.
7. Bootstrap: create a scratch database, migrate, seed, then run the bootstrap dry-run on the production dump if docs/timetable/pipeline.md names one, and check the report assertions.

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

phase('Core');

const w11 = await writer(
  'W1.1',
  'Core model, count syntax, constraints, diagnostics, slots',
  'Core',
  'V4 moves the text helpers here.',
  'core'
);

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
  `The writers returned:
${JSON.stringify({ w11, w12, w13, w14, w15 })}

Then run the M1 walkthrough in docs/timetable/testing.md and report each step.
Milestone stop: after this gate the fleet waits for the user.`
);

phase('Review');

const [specReview, integrationReview, testReview] = await parallel([
  () =>
    reviewer(
      'spec',
      'Compare every W1 package against docs/timetable/agents.md, core.md, constraints.md and editor.md. Look for invented interfaces, dropped requirements, stubs and TODOs.'
    ),
  () =>
    reviewer(
      'integration',
      'Check imports and call sites, permissions, logging with requestId, activity records, i18n keys, and that the handlers are mounted in the router.'
    ),
  () =>
    reviewer(
      'tests',
      'For every W1 test: does it assert the documented rule, or only that a mock was called? Name missing cases from testing.md.'
    ),
]);

const findings = [specReview, integrationReview, testReview]
  .flatMap((r) => r?.findings ?? [])
  .filter((f) => f.severity === 'blocker' || f.severity === 'major');

let fix = null;
if (findings.length > 0) {
  phase('Fix');
  fix = await integrator(
    'M1 review findings',
    `Three reviewers reported these blocker/major findings:
${JSON.stringify(findings)}

Fix them in place, keep each fix minimal and consistent with the spec, then re-run the M1 gate. Do not redesign.`
  );
}

return {
  milestone: 'M1 part 2',
  core: w11,
  curriculum: { w12, w13, w14, w15 },
  gate1,
  reviews: { specReview, integrationReview, testReview },
  findings,
  fix,
};
