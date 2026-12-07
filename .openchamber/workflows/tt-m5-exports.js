export const meta = {
  name: 'tt-m5-exports',
  description:
    'Timetable v0 — milestone M5 part 1: KRÉTA xlsx, aSc XML round-trip and the name report with their UI actions, publish notifications for changed teachers, and the remaining parity polish (lesson-grid cell density, statistics print).',
  phases: ['Exports', 'Notifications', 'Polish', 'Integrate', 'Review', 'Fix'],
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

const STATE = `M1–M4 are committed and green on feat/timetable-v0: curriculum CRUD, editor, placements/save/lock, time-off, relations, settings, statistics, verification, draft/duplicate/publish, the generator with preview/apply, and a real fixture (663 requirements, 1625 placements). The only timetable procedures still stubbed are timetables.exportKreta, exportAsc and nameReport. Timetable stays local: do not touch GitHub.`;

const RULES = `Follow AGENTS.md. No new dependencies except exceljs, which is already installed in apps/chronos. Never hand-edit generated files. Do not run git, bun install, bun fmt or repo-wide gates; package-local lint/typecheck/tests only. Read with offset/limit. If the spec contradicts the code, stop and report.`;

async function writer(id, label, phase, brief) {
  return await agent(
    `You are implementing ${id} of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.\n\n${STATE}\n\n${brief}\n\n${RULES}\n\nReturn the JSON schema exactly.`,
    { id, label, model: MODEL, phase, schema: SCHEMA }
  );
}

phase('Exports');
const exports = await writer(
  'E1',
  'exports',
  'Exports',
  `Read: docs/timetable/pipeline.md §3–§5, docs/timetable/api.md (export procedures), the stubs in apps/chronos/src/modules/timetable/_timetables-router.ts, apps/chronos/src/modules/timetable/editor-payload.ts and placement.ts.

You own exactly:
- apps/chronos/src/modules/timetable/export.ts (new: kreta, asc, name report)
- apps/chronos/src/modules/timetable/_timetables-router.ts (the three procedures)
- apps/chronos/src/modules/timetable/export.test.ts (new)
- apps/iris/src/hooks/timetables-admin.ts (export mutations)
- apps/iris/src/routes/_private/admin/timetable/manage.tsx (row actions: Export KRÉTA, Export aSc)
- apps/iris/src/routes/_private/admin/timetable/relations.tsx or settings.tsx: a "Name report" dialog only if one exists to extend; otherwise add the action to manage and a small dialog component under apps/iris/src/components/admin/
- the en/hu keys

Deliver the three procedures exactly as pipeline.md specifies: the KRÉTA xlsx (Órarend sheet, exact header order, one row per class × group × teacher × card, bold frozen header with autofilter, autofit max 40, filename orarend-<slug>-<date>.xlsx), the aSc 2012 XML export (every element and attribute in the table, UTF-8 prolog), and the name report against apps/chronos/kreta-names.json with normalisation, Levenshtein ≤ 3 suggestions, the documented ordering and CONFLICT when the file is missing.

Tests: the xlsx opens and has the eight header cells and the expected row count for a known small model; the aSc XML parses back through apps/chronos/src/modules/timetable/asc and yields the same cards/requirements; the name report classifies match/missing/ambiguous and orders rows correctly.

Done when the manage page can download both files with the right names and types and open the name report, and the tests above pass.`
);

phase('Notifications');
const notifications = await writer(
  'E2',
  'notifications',
  'Notifications',
  `Read: docs/timetable/pipeline.md §6 step 6, docs/timetable/api.md (publish), apps/chronos/src/modules/timetable/_notifications.ts, _module.ts, publish.ts, and an existing notification handler such as the moved-lesson one.

You own exactly:
- apps/chronos/src/modules/timetable/_notifications.ts (add timetable_published)
- apps/chronos/src/modules/timetable/_module.ts (register it)
- apps/chronos/src/modules/timetable/publish.ts (raise it after the publish transaction commits)
- packages/api/src/domains/notifications.ts or the notification type list if the type must be added there
- packages/i18n/locales/en and hu notification strings
- a test beside the existing timetable notification tests

Deliver: after a successful publish, compute the change set against the previously published timetable by card id and slot, and raise one timetable_published notification for every teacher with at least one added, removed or moved card. Audience: the teacher's linked user. Payload: timetable name, valid-from date, changed card count. Dedupe key timetable:<id>:teacher:<id>. No notification when nothing changed, none for a teacher without a linked user, none in a dry-run context. Follow the existing handler shape and engine; do not add per-type bookkeeping to the engine.

Done when a publish with one moved card notifies exactly the affected teacher, a publish with no changes notifies nobody, and the tests prove both.`
);

phase('Polish');
const polish = await writer(
  'E3',
  'polish',
  'Polish',
  `Read: docs/timetable/editor.md (§1.4 cells), docs/timetable/testing.md, apps/iris/src/components/timetable/lessons/lesson-grid.tsx, apps/iris/src/components/timetable/statistics-dialog.tsx.

You own exactly:
- apps/iris/src/components/timetable/lessons/lesson-grid.tsx and helpers.ts
- apps/iris/src/components/timetable/statistics-dialog.tsx
- the en/hu keys for these two

Deliver:
1. Lesson cells become readable at 35 classes: show the total count prominently (as aSc does) plus at most two compact part markers (group short and teacher short), with a hover popover listing every part (group, count, teacher, week, rooms). Divided cells show the part count. Keep inline editing (type a count or a teacher letter) working exactly as now.
2. Statistics: add a print action to the dialog that prints the visible tables on one sheet per section, using the existing print helpers if they exist.

Done when the lessons grid at 1440×900 shows legible counts without truncation fragments, inline editing still works, and the statistics dialog prints cleanly.`
);

phase('Integrate');
const gate = await agent(
  `You are the integrator for M5 part 1, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc. You may run git, bun install, bun fmt and repo-wide gates.

Writers returned:
${JSON.stringify({ exports, notifications, polish })}

Gate:
1. bun fmt, bun lint, bun typecheck.
2. bun turbo run test --filter='!@filcdev/e2e'.
3. bun run build.
4. apps/chronos: openapi:generate, then openapi:check.
5. Live check on 127.0.0.1:55432 with the seeded asc-full-week draft: download the KRÉTA xlsx and open it (header + row count), download the aSc XML and parse it back, run the name report, and publish a draft with one moved card while asserting exactly one notification row.
6. Browser probe: zero events and zero unlabeled buttons on every route.

Fix integration breakage only. Commit one commit per area, conventional message, never force push. Do not commit a red gate.

Return the JSON schema.`,
  {
    id: 'integrator:m5a',
    label: 'integrate-m5a',
    model: MODEL,
    phase: 'Integrate',
    schema: SCHEMA,
  }
);

phase('Review');
async function reviewer(name, focus) {
  return await agent(
    `You are a read-only reviewer for M5 part 1 of the Filc timetable v0, branch feat/timetable-v0, /home/nya/Documents/Code/petrik/filc.

Read docs/timetable/pipeline.md §3–§6, docs/timetable/agents.md W5.1/W5.2, then the code and tests.

Your focus: ${focus}

Do not edit. Report only what you verified, with file:line. Return the JSON schema.`,
    {
      id: `review:m5a:${name}`,
      label: `review-${name}`,
      model: MODEL,
      phase: 'Review',
      schema: REVIEW_SCHEMA,
    }
  );
}

const [spec, tests] = await parallel([
  () =>
    reviewer(
      'spec',
      'The three exports against pipeline.md exactly, and the publish notification audience/change-set/dedupe rules.'
    ),
  () =>
    reviewer(
      'tests',
      'Do the tests assert the documented rules (row expansion, XML round-trip, name classification, notify exactly the changed teachers), or only that a function ran?'
    ),
]);

const findings = [spec, tests]
  .flatMap((r) => r?.findings ?? [])
  .filter((f) => f.severity === 'blocker' || f.severity === 'major');

let fix = null;
if (findings.length > 0) {
  phase('Fix');
  fix = await agent(
    `Fix the M5 review findings in /home/nya/Documents/Code/petrik/filc on feat/timetable-v0. You may run git, fmt, lint, typecheck and repo tests.

Findings:
${JSON.stringify(findings)}

Fix each in place, minimal and spec-consistent. Re-run the gate and commit. Return the JSON schema.`,
    {
      id: 'fixer:m5a',
      label: 'fix-m5a',
      model: MODEL,
      phase: 'Fix',
      schema: SCHEMA,
    }
  );
}

return {
  exports,
  notifications,
  polish,
  gate,
  reviews: { spec, tests },
  findings,
  fix,
};
