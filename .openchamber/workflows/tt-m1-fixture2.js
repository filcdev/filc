export const meta = {
  name: 'tt-m1-fixture2',
  description:
    'Timetable v0 — M1 close-out: resolve aSc 2012 cards through their lessons (class, subject, teachers, groups, day bitstring), regenerate the committed fixture from the complete export with divisions and groups, and pass the strict zero-hard-violation regression.',
  phases: ['Fixture', 'Integrate'],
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

async function run(id, label, phase, prompt) {
  return await agent(prompt, {
    id,
    label,
    model: MODEL,
    phase,
    schema: WRITER_SCHEMA,
  });
}

phase('Fixture');

const fixture = await run(
  'H1',
  'fixture-2012',
  'Fixture',
  `You are finishing the real timetable fixture for the Filc timetable v0, branch feat/timetable-v0, in /home/nya/Documents/Code/petrik/filc.

Read first: packages/timetable/src/model.ts (ModelInput), docs/timetable/core.md (types), apps/chronos/src/modules/timetable/asc/{types,parse,index}.ts, apps/chronos/src/database/scripts/export-timetable-fixture.ts, packages/timetable/test/fixture.test.ts.

Problem: the committed fixture was derived from /home/nya/Documents/Code/petrik/petrik-timetables/2024_25-11-04.xml. That "database" export has NO group or division identity (empty <OptionalClasses>, no <groups>), so split classes collapse onto one cohort and the real week reports 290 hard clashes. The complete export is /home/nya/Documents/Code/petrik/petrik-timetables/asctt2012.xml (2012 XML format): it has 373 <group> rows with classid/divisiontag/entireclass, 808 <lesson> rows with classids, subjectid, teacherids, groupids, periodsperweek, and 1783 <card> rows with lessonid, classroomids, period, days bitstring, weeks bitstring.

Bug: parseAscFile currently returns those cards with classIds [], subjectId null, teacherIds [], groupIds [], and day 0, because a 2012 card only carries lessonid; the values live in the lesson. So the exporter produces 0 placements.

Your work:
1. In asc/parse.ts, resolve each 2012 card through its lesson: copy classIds, subjectId, teacherIds and groupIds; set day from the card's days bitstring (position of "1", 1-based, matching the daysdefs) and keep period as given. Do not break the database-export path (TimeTableSchedules) or the existing tests.
2. In export-timetable-fixture.ts, model divisions and groups from the aSc <group> rows: division per (classid, divisiontag) with a readable name derived from the group names (or "division <tag>"), group.divisionId set, entireClass groups kept with divisionId null. Carry groupIds onto requirements and placements, and include the group in the requirement natural key.
3. Regenerate the fixture from asctt2012.xml. Rename it to packages/timetable/test/fixtures/asc-full-week.json (it is not the 2024/25 year) and update every reference: exporter default, packages/timetable/test/fixture.test.ts, docs/timetable/testing.md, docs/timetable/pipeline.md.
4. Keep the strict assertion in fixture.test.ts: zero hard violations. If hard violations remain, do NOT weaken or delete the assertion. Report status blocked with the count by code and the first ten violations (code + params) so the model can be examined.

Run: cd packages/timetable && bun test and bun run typecheck; cd apps/chronos && bun test --isolate ./src/modules/timetable and bun run typecheck. Return the JSON schema.`
);

phase('Integrate');

const gatePrompt = `You are the integrator closing milestone M1 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

You are allowed to run git, bun install, bun fmt and repo-wide gates.

The fixture agent returned:
${JSON.stringify(fixture)}

Gate, reporting exact output:
1. bun fmt.
2. bun lint (zero errors).
3. bun typecheck.
4. bun turbo run test --filter='!@filcdev/e2e'.
5. bun run build.
6. apps/chronos: bun run openapi:generate, then openapi:check.
7. packages/timetable: the fixture regression must pass with zero hard violations.

Fix integration breakage only. Commit one commit per coherent area, conventional message, never force push. Do not commit a red gate; commit what is green and report the rest.

Return the JSON schema with status done only when every gate is green.`;

const gate = await run(
  'integrator:m1-close2',
  'integrate-m1-close2',
  'Integrate',
  gatePrompt
);

return { fixture, gate };
