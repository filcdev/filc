export const meta = {
  name: 'tt-lifecycle',
  description:
    'Timetable v0 — pull the timetable lifecycle forward: createDraft, duplicate and publish (archive, substitution remap, cohort links, strict guard with force), plus the manage-page actions, so every later wave can be walked through in the UI. Publish notifications stay in W5.',
  phases: ['Backend', 'UI', 'Integrate'],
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

const MODEL = 'opencode-go/deepseek-v4.1-flash#low';

const STATE = `M1 and M2 are committed and green. The curriculum, base-data import, aSc reader, placement save with edit lock, and the timetable editor (five views, drag, undo, compare, print) all work. timetables.createDraft, duplicate and publish are still INTERNAL 'not implemented' stubs, which is why no draft can be created in the app.`;

const RULES = `Follow AGENTS.md. No new dependencies. Never hand-edit generated files. Do not run git, bun install, bun fmt or repo-wide gates; package-local lint/typecheck/tests only. Read with offset/limit. If the spec contradicts the code, stop and report.`;

async function writer(id, label, phase, brief) {
  return await agent(
    `You are implementing ${id} of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.\n\n${STATE}\n\n${brief}\n\n${RULES}\n\nReturn the JSON schema exactly.`,
    { id, label, model: MODEL, phase, schema: WRITER_SCHEMA }
  );
}

const seedBrief = `Read: packages/timetable/test/fixtures/asc-full-week.json, apps/chronos/src/modules/timetable/schema.ts, apps/chronos/src/modules/timetable/placement.ts (applyToDatabase), apps/chronos/src/database/scripts/seed.ts.

You own exactly:
- apps/chronos/src/database/scripts/seed-timetable.ts (new)
- apps/chronos/package.json (one db:seed:timetable script)
- docs/timetable/testing.md (one paragraph under Test database)

Deliver a non-interactive local seeding script that loads the committed full-week fixture into the running database as a draft timetable: upsert buildings/classrooms/cohorts/teachers/subjects/days/periods/weeks/divisions/groups, then one timetable row (status draft, named after the fixture), its requirements, placements and lesson_* MTM links, and a cohort_timetable_mtm row per cohort. Idempotent by timetable name; never truncates users or other timetables. This is the only way the local app gets data until a draft can be created in the UI.

Done when: running it twice against postgresql://postgres:postgres@localhost:55432/filc leaves one draft with the fixture's 751 requirements and 1783 placements, and the editor payload for it loads.`;

phase('Backend');
const [backend, seed] = await parallel([
  () =>
    writer(
      'L1',
      'lifecycle-backend',
      'Backend',
      `Read: docs/timetable/agents.md W5.2, docs/timetable/api.md (timetables lifecycle), docs/timetable/pipeline.md §6 (publish side effects), docs/timetable/database.md, and the existing apps/chronos/src/modules/timetable/{_timetables-router,placement,edit-lock,requirement}.ts.

You own exactly:
- apps/chronos/src/modules/timetable/draft.ts (new: createDraft, duplicate)
- apps/chronos/src/modules/timetable/publish.ts (new)
- apps/chronos/src/modules/timetable/_timetables-router.ts (wire those three procedures)
- packages/api/src/domains/timetable/timetables.ts (only if a wire schema is missing)

Deliver:
1. createDraft(id): fork the referenced timetable into a new draft — copy its requirements, placements, time-off, constraints and settings; link the same cohorts; status draft, version 0, name from the source with a draft suffix. Refuse when the source is a draft (duplicate is for that).
2. duplicate(id, name?): copy any timetable to a new draft, same data, new name.
3. publish(id, force?): only a draft; evaluate its placements with @filcdev/timetable; refuse with a CONFLICT carrying the strict violations when any exist and force is not set. Otherwise, in one transaction: archive the previous published row (validTo = validFrom - 1 day), remap substitutions dated on or after validFrom by requirementId + day + period + week (abort naming an unmatched substitution, per validation.md V9), mark the draft published, clear sourceTimetableId, release the edit lock, and ensure cohort_timetable_mtm has a row for every cohort referenced by the timetable. No notifications in this pass; leave a one-line comment naming pipeline.md §6 step 6.
4. Every write logs with context.requestId and records activity.

Done when: two published rows are impossible; publish without force refuses on a strict violation; publish archives the previous row and remaps substitutions; a duplicate is an independent draft.`
    ),
  () => writer('L3', 'dev-seed', 'Seed', seedBrief),
]);

phase('UI');
const ui = await writer(
  'L2',
  'lifecycle-ui',
  'UI',
  `Read: docs/timetable/agents.md W5.2, docs/timetable/editor.md (lifecycle bits), apps/iris/src/routes/_private/admin/timetable/manage.tsx and apps/iris/src/hooks/timetables-admin.ts.

You own exactly:
- apps/iris/src/routes/_private/admin/timetable/manage.tsx
- apps/iris/src/hooks/timetables-admin.ts
- apps/iris/src/components/admin/timetable-draft-dialog.tsx (new)
- the en and hu locale files for the new strings
- apps/iris/src/components/admin/sidebar.tsx only if an entry is genuinely needed

Deliver on the manage page, guarded by permissions.timetableEdit / timetablePublish:
1. A "New draft" action on every published row that calls createDraft and opens it in the editor.
2. A "Duplicate" action that asks for a name (TanStack Form dialog, remounted by key) and opens the copy.
3. A "Publish" action on draft rows that calls publish; on CONFLICT show the strict violations in a readable list with a "Publish anyway" path that re-calls with force, gated by timetablePublish.
4. Keep the existing edit/delete/refresh behaviour and the row actions layout.

Done when a person can create a draft from the published row, open it, edit, save and publish it without typing a URL. Use the domain hooks and invalidation pattern; no inline mutations in the route.`
);

phase('Integrate');
const gatePrompt = `You are the integrator for the lifecycle wave of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc. You may run git, bun install, bun fmt and repo-wide gates.

The writers returned:
${JSON.stringify({ backend, seed, ui })}

Gate, reporting exact output:
1. bun fmt, bun lint (zero errors), bun typecheck.
2. bun turbo run test --filter='!@filcdev/e2e'.
3. bun run build.
4. apps/chronos: openapi:generate, then openapi:check.
5. Postgres 127.0.0.1:55432 on a fresh scratch DB: migrate, seed, then a short live check that createDraft, duplicate and publish behave as specified (publish refuses strict violations, archives the previous row, and leaves exactly one published timetable).

Fix integration breakage only. Commit one commit per coherent area, conventional message, never force push. Do not commit a red gate.

Also run the fixture seed path if it exists, so the local database has a timetable to click; otherwise report that the manage page still starts empty.

Return the JSON schema.`;

const gate = await agent(gatePrompt, {
  id: 'integrator:lifecycle',
  label: 'integrate-lifecycle',
  model: MODEL,
  phase: 'Integrate',
  schema: WRITER_SCHEMA,
});

return { backend, seed, ui, gate };
