export const meta = {
  name: 'tt-m1-fixture',
  description:
    'Timetable v0 — M1 close-out: read the real aSc database export (TimeTableSchedules), derive requirements/placements from it, generate the committed fixture, then run the full gate and commit the fix wave.',
  phases: ['Parse', 'Fixture', 'Integrate'],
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

// Free quota is exhausted, so the ladder is the single permitted paid model.
const FREE = ['opencode-go/deepseek-v4.1-flash#low'];
const PAID = 'opencode-go/deepseek-v4.1-flash#low';

async function run(id, label, phase, prompt) {
  for (const model of FREE) {
    const result = await agent(prompt, {
      id: `${id}:${model}`,
      label,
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
    label,
    model: PAID,
    phase,
    schema: WRITER_SCHEMA,
  });
}

const XML =
  '/home/nya/Documents/Code/petrik/petrik-timetables/2024_25-11-04.xml';

phase('Parse');

const parse = await run(
  'G1',
  'asc-schedules',
  'Parse',
  `You are completing the aSc export reader for the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

Problem: the production "database" export (encoding windows-1250) keeps the whole week in <TimeTableSchedules>, while <cards> and <lessons> hold only 10 sample rows. parseAscFile currently reads cards/lessons and therefore sees 10 lessons.

The real file ${XML} has this shape:
  <timetable importtype="database" ...>
    <days><day name short day="1"/></days>            day is 1-based
    <periods><period period="0" starttime endtime/></periods>   period is 0-based
    <subjects><subject id="*1" name short/></subjects>
    <classes><class id="*1" name short/></classes>
    <teachers><teacher id="*1" name short/></teachers>
    <classrooms><classroom id="*1" name short capacity="*"/></classrooms>
    <lessons><lesson id classids subjectid periodsperweek teacherid/></lessons>
    <cards><card classids subjectid lessonid teacherid classroomid day period/></cards>
    <TimeTableSchedules>
      <TimeTableSchedule DayID="3" Period="1" LengthID="0" SchoolRoomID="*15" SubjectGradeID="*126" ClassID="*19" TeacherID="*26" OptionalClassID=""/>
    </TimeTableSchedules>

Read the existing parser and types first: apps/chronos/src/modules/timetable/asc/{parse,types,requirements,rooms}.ts and their tests.

You own exactly: everything under apps/chronos/src/modules/timetable/asc/.

Deliver:
1. Parse <TimeTableSchedules> into the parsed database. DayID is the 1-based day; Period is 1-based; LengthID is the zero-based period index. classids/teacherids may be comma-separated.
2. When <cards> is missing or holds fewer rows than <TimeTableSchedules>, derive the placements from the schedules instead. Coalesce rows that share the same class set, subject and day+period into one placement with the union of teachers and rooms (a co-taught lesson appears as several rows).
3. Keep the existing 2012 export path working.
4. Add tests using the real file path above (read it directly in the test, do not copy it into the repo): assert the parsed schedule count is above 2000 for this file, that a known class has cards, and that the 2012 file still parses.
5. Run: bun test --isolate ./src/modules/timetable in apps/chronos, and file-scoped oxlint. Typecheck the chronos workspace.

No new dependencies. Do not edit files outside asc/. If the requirement derivation needs a change in requirements.ts, it is inside your ownership. Return the JSON schema.`
);

phase('Fixture');

const fixture = await run(
  'G2',
  'fixture',
  'Fixture',
  `You are producing the committed timetable fixture and its regression test for the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

The aSc export is ${XML}. The reader under apps/chronos/src/modules/timetable/asc/ now returns the full schedule from <TimeTableSchedules> (previous agent, already in the tree).

Read: docs/timetable/core.md (types), docs/timetable/testing.md (fixtures), packages/timetable/src/model.ts (ModelInput), apps/chronos/src/database/scripts/export-timetable-fixture.ts.

You own exactly:
- apps/chronos/src/database/scripts/export-timetable-fixture.ts
- packages/timetable/test/fixtures/ (new)
- packages/timetable/test/evaluate.test.ts

Deliver:
1. Rewrite the exporter to work without a database: it parses the XML with the asc reader and writes a JSON file shaped { model: ModelInput } to packages/timetable/test/fixtures/asc-2024-25.json. Keep a --xml and --out flag.
2. Requirements: group the derived placements by (subject, sorted class ids, sorted teacher ids); weekly load is the placement count; blockLengths is the multiset of per-day consecutive run lengths, sorted descending. A requirement's cards are those placements. Placements and requirements must balance so nothing is unplaced or overplaced.
3. Build the model ids consistently: day ids, period ids (from the period definitions), and a single "all weeks" week. Use the real Hungarian names.
4. Generate the fixture with the real file and commit it to the repo (write the file; do not commit with git).
5. Add a test in evaluate.test.ts that reads the fixture, buildModel(model), evaluates, and asserts there is no hard violation. If the real data does produce hard violations, do not weaken the assertion: report the first ten violations as blockers with their code and params.

Run: bun test in packages/timetable and bun run typecheck there. Return the JSON schema.`
);

phase('Integrate');

const gatePrompt = `You are the integrator closing milestone M1 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

You ARE allowed and expected to run git, bun install, bun fmt, and repo-wide gates. This overrides any no-git rule: the branch is yours to commit to.

The working tree has the whole M1 fix wave uncommitted. The readers returned:
${JSON.stringify({ parse, fixture })}

Gate, reporting exact output:
1. bun install (apps/iris package.json and bun.lock changed).
2. bun fmt.
3. bun lint — zero errors.
4. bun typecheck.
5. Tests for every workspace except @filcdev/e2e: bun turbo run test --filter='!@filcdev/e2e'. The e2e package needs its docker compose stack and fails without it; say so rather than treating it as a regression.
6. bun run build.
7. apps/chronos: bun run openapi:generate, then bun run openapi:check.
8. Fresh scratch database: migrate, seed, then the fixture test in packages/timetable and the asc parser tests.

Fix integration breakage only (imports, wiring, generated artifacts, openapi). Do not redesign packages.

Commit, one commit per package or coherent area, conventional messages, never force push. Order: timetable package + fixture, api contract, chronos (schema unchanged, so no migration unless one is genuinely missing), iris, docs. Do not commit a red gate; if something cannot go green, commit the green areas and report the rest as blockers.

Return the JSON schema with status done only when every gate is green.`;

let gate;
for (const model of [PAID]) {
  gate = await agent(gatePrompt, {
    id: `integrator:m1-close:${model}`,
    label: 'integrate-m1-close',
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
    id: 'integrator:m1-close:paid',
    label: 'integrate-m1-close',
    model: PAID,
    phase: 'Integrate',
    schema: WRITER_SCHEMA,
  });
}

return { parse, fixture, gate };
