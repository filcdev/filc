export const meta = {
  name: 'tt-fix-contract-ids',
  description:
    'Fix the timetable wire schemas so every id matches its database column, then prove the seeded editor payload and the public list endpoints validate against the contract.',
  phases: ['Fix', 'Verify'],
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

const state = `Every timetable page currently fails with "Output validation failed" from the RPC layer. Root cause: packages/api declares many timetable ids as z.uuid(), but the drizzle columns are text() and the real data (from the aSc import and the seeded fixture) carries ids like "teacher-02943DE44907D3AB", "class-BF3C9CA23FB5B71A", "*19". AGENTS.md states the rule: an id is z.uuid() only when its column is one; a text column stays z.string().

Confirmed failing endpoints on localhost:3000: timetable.teachers.getAll, timetable.cohorts.getAllForTimetable, timetable.periods.getAll, timetable.placements.getForTimetable. More will surface once these work.`;

return await agent(
  `You are fixing the timetable contract in the Filc monorepo, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

${state}

Read first: AGENTS.md (Shared API Contracts), apps/chronos/src/modules/timetable/schema.ts, apps/chronos/src/modules/campus/schema.ts, packages/api/src/domains/timetable/**, packages/api/src/domains/campus/**.

Task:
1. For every timetable and campus wire schema, make each id field match its column: z.uuid() only where the drizzle column is uuid(); z.string() where it is text(). Includes entity ids, *Id fields referencing them, array items, and delete outputs. Tables whose id is text(): timetable, period, day_definition, week_definition, term_definition, subject, teacher, cohort, cohort_group (groups), lesson (placements), substitution, moved_lesson. Tables whose id is uuid(): division, lesson_requirement, time_off, timetable_constraint, generation_run, and any campus table that is uuid. Check every one against schema.ts rather than trusting this list.
2. Do not change the request schemas' shape otherwise, do not rename fields, do not change any non-id validation (times, emails, arrays).
3. Add a regression test in apps/chronos/src/modules/timetable (e.g. contract-ids.test.ts) that loads a fixture-derived payload through the real handlers or at minimum parses a representative row from every table against its wire schema, so a future text-vs-uuid drift fails loudly.
4. Regenerate the OpenAPI document in apps/chronos (bun run openapi:generate) and make openapi:check pass.

Rules: no new dependencies; never hand-edit generated SQL or migrations; you may run git, bun fmt, bun lint, bun typecheck and the package tests (this is a focused fix and needs commits). Run bun fmt, bun lint, bun typecheck, the chronos timetable tests, bun run build and openapi:check before committing. Commit as one conventional commit, never force push.

Return the JSON schema exactly.`,
  {
    id: 'fix-contract-ids',
    label: 'contract-ids',
    model: MODEL,
    phase: 'Fix',
    schema: SCHEMA,
  }
);
