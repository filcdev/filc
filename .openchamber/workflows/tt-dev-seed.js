export const meta = {
  name: 'tt-dev-seed',
  description:
    'Add a local dev seeding script that loads the committed full-week fixture into the running database as a draft timetable, so the editor can be opened and walked through.',
  phases: ['Seed'],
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

return await agent(
  `You are adding a local dev seeding script to the Filc monorepo, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

Problem: the local database has no timetable, so the timetable editor cannot be opened for the M2 manual walkthrough. The committed fixture packages/timetable/test/fixtures/asc-full-week.json holds a complete real week (1783 placements, 751 requirements) as a @filcdev/timetable ModelInput.

Read first:
- packages/timetable/test/fixtures/asc-full-week.json (top-level shape and one of each array)
- apps/chronos/src/modules/timetable/schema.ts (the tables and required columns)
- apps/chronos/src/modules/timetable/placement.ts (applyToDatabase shows exactly how a placement is written; mirror it)
- apps/chronos/src/database/scripts/seed.ts (how the existing seed inserts reference rows and links cohorts to a timetable)

You own exactly:
- apps/chronos/src/database/scripts/seed-timetable.ts (new)
- apps/chronos/package.json (add one script)
- docs/timetable/testing.md (one short paragraph under Test database, saying how to seed a local draft)

Deliver:
1. A non-interactive script: CHRONOS_DATABASE_URL bun run db:seed:timetable. It reads the fixture, then upserts reference rows (buildings, classrooms, classroomsTypes if needed, cohorts, teachers, subjects, days, periods, weeks, divisions, groups) and inserts one timetable row named after the fixture with status 'draft', plus its requirements and placements and the lesson_* MTM links. Use the same id derivation as the fixture (ids are already stable strings).
2. Idempotent: a second run must not duplicate. Deleting and re-creating that timetable by name, or upserting by id, is fine; do not touch other timetables, users or auth rows.
3. Keep the fixture's week masks and block lengths; every cohort of the timetable gets a cohort_timetable_mtm row so the editor payload and public reads work.
4. Do not implement createDraft or any other W5 procedure. Do not edit generated files.

Run: the script against postgresql://postgres:postgres@localhost:55432/filc, then a second time, then query the counts (timetable, lesson, lesson_requirement) and report them. Run bun typecheck and file-scoped oxlint. Do not run git; report the files.

Return the JSON schema.`,
  {
    id: 'seed-dev',
    label: 'dev-seed',
    model: 'opencode-go/deepseek-v4.1-flash#low',
    phase: 'Seed',
    schema: SCHEMA,
  }
);
