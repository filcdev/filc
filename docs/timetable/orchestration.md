# Orchestration plan

How the v0 gets built by a fleet, on OpenChamber, without merge chaos, budget surprises,
or a wave that looks done and is not.

## Preconditions (before any agent runs)

1. `pg-dispo start`, a local database, `apps/chronos/.env` from the example, one seeded
   user per role. The handler suite needs `DATABASE_URL`.
2. A branch `feat/timetable-v0` from `main`, with the docs committed. Nothing runs on
   `main`.
3. `bun install` done on the branch, so agents do not install.
4. The generator fixture exists (W1.5 produces it; until then the benchmark is skipped,
   loudly).

## Ground rules

- **One branch, one working tree.** Parallel agents own disjoint files and edit the same
  checkout. They never run `git`, `bun install`, or the whole-repo gates; the integrator
  does. Ownership tables are in `agents.md`; a file not in your package is read-only.
- **Docs are the source of truth.** An agent that finds a contradiction stops and returns
  a blocker instead of inventing an interface.
- **Every writer returns the same schema** (below), so the integrator never parses prose.
- **One workflow run per milestone**, approved by the user. A milestone run contains its
  waves, each followed by its own gate and review fleet. The fleet pauses for the user at
  M1–M5 only.
- **No force pushes.**
- **A wave is not done when the code compiles.** It is done when its gate commands pass
  and its acceptance walkthrough section (`testing.md`) was executed.

## Agent output schema

```js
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
```

`handoff` is 10–20 lines: what changed, what the next wave must know, and what was left
deliberately. `blocked` means: stop, do not write more.

Reviewers return:

```js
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
```

## Agent prompt template

Every writer prompt is this, filled in:

```
Role: you are implementing one package of the Filc timetable v0, on branch
feat/timetable-v0, in /home/nya/Documents/Code/petrik/filc.

Read first (in this order): AGENTS.md, docs/timetable/README.md,
docs/timetable/validation.md, then the docs listed for your package.

Your package: <id and title>
Read for it: <doc paths>
You own exactly these files: <list>
You may read anything. You must not edit anything outside your list; if the work
needs a change outside it, return it as a blocker with the file and the reason.

Deliver: <the deliverables paragraph from agents.md>

Rules:
- Match the surrounding code; the repo conventions are in AGENTS.md.
- No new dependencies anywhere. The only permitted one, in apps/chronos, is exceljs (W5).
- Never hand-edit generated files (migrations, routeTree.gen.ts, openapi/*).
- Do not run git, bun install, bun fmt, or repo-wide gates. You may run your
  package-local tests.
- Do not leave TODO or "not implemented" in files you own unless the brief says stub.
- If reality contradicts the spec, stop and return a blocker. Do not invent.

Done when: <done-when from agents.md>

Return the JSON schema. Be exact about filesChanged and testsRun.
```

## Waves

Each wave is a workflow run. `phase()` groups the agents; `parallel()` runs the
independent ones; the integrator runs after them.

### Milestones and runs

| Run | Contains                                  | Stops for you at       |
| --- | ----------------------------------------- | ---------------------- |
| M1  | Wave 0 (foundation) + Wave 1 (curriculum) | after M1 walkthrough   |
| M2  | Wave 2 (timetable view)                   | after M2               |
| M3  | Wave 3 (constraints)                      | after M3               |
| M4  | Wave 4 (generator)                        | after M4               |
| M5  | Wave 5 (parity extras) + integration      | after the release gate |

Inside a run, the order is: writers → gate → reviewers → fixer if needed → next wave.

### Wave 0 — foundation (sequential)

| Agent | Package                                                                                         | Model tier |
| ----- | ----------------------------------------------------------------------------------------------- | ---------- |
| 0a    | W0.1 campus extraction                                                                          | strong     |
| 0b    | W0.2 schema + migration                                                                         | strong     |
| 0c    | W0.3 contract + stubs + package skeleton                                                        | strong     |
| 0d    | W0.4 repo integration fixes + seed rewrite                                                      | mid        |
| 0e    | `integrator`: install if needed, migrate on a scratch DB, `openapi:generate`, typecheck, commit | strong     |

Sequential because every pair overlaps in `packages/api`, the schema or the router.

**Gate:** `bun typecheck`; fresh DB `db:migrate`; `db:seed` runs; `openapi:check`; no
`import:timetable` or `timetable-import` anywhere; the app boots.

### Wave 1 — curriculum (parallel)

| Agent | Package                                              | Depends on                  | Model  |
| ----- | ---------------------------------------------------- | --------------------------- | ------ |
| 1a    | W1.1 core model, count, constraints, diagnose, slots | 0                           | strong |
| 1b    | W1.2 curriculum + divisions backend                  | 0                           | strong |
| 1c    | W1.3 lesson grid UI                                  | 1b's contract (stubs exist) | strong |
| 1d    | W1.4 base-data import                                | 0b                          | mid    |
| 1e    | W1.5 bootstrap + parser move + fixture               | 0b                          | strong |
| 1f    | integrator + gate                                    | all                         | strong |

1a is self-contained and can finish first; 1c's e2e waits for 1b, but its components can
be built against the stubs.

**Gate:** M1 walkthrough; `packages/timetable` tests; handler tests for curriculum;
`bun typecheck`; bootstrap dry-run on the dump; fixture produced.

### Wave 2 — timetable (two stages)

Stage A (parallel): 2a placements backend + edit lock; 2b timetable view shell.

Stage B (parallel): 2c interaction (drag, bottom panel, menus, what-fits); 2d save,
undo, compare, print.

2e integrator.

**Gate:** M2 walkthrough; placement handler tests; the whole view renders the fixture;
save/lock conflict tests; print sheets.

### Wave 3 — constraints (parallel)

3a time-off (backend + grid), 3b relations (backend + list/dialog), 3c settings +
statistics, 3d verification panel. 3e integrator.

**Gate:** M3 walkthrough; one create/update/delete test per kind family; relation dialog
covers all 30 kinds; i18n keys for every violation.

### Wave 4 — generator (parallel + loop)

4a generator core (greedy/GA/local, modes, subset, determinism), 4b generation backend +
retention, 4c generate dialog + preview, 4d benchmark + tuning loop.

4d runs the benchmark, and when the gate fails forks 4a (`forkFrom`) with the trace and
the failing violations; up to three iterations.

**Gate:** M4 walkthrough; determinism test; gate 1 and gate 2 from `testing.md`; the
recorded numbers in `README.md`.

### Wave 5 — parity extras and integration (parallel)

5a KRÉTA + aSc exports + name report, 5b publish + notifications + archive + duplicate,
5c i18n/a11y/docs, 5d integration walkthrough (single agent, runs last).

**Gate:** M5 walkthrough; release gate; all root commands; OpenAPI regenerated and checked;
final review fleet.

## Review fleet

After every wave, three read-only reviewers on cheap models, in parallel, each with the
`REVIEW_SCHEMA`:

1. **Spec compliance** — the package against its docs; stubs, TODOs, invented interfaces.
2. **Integration** — imports, call sites, permissions, logging, activity log, i18n keys.
3. **Tests** — do the tests test the rule, or do they test the mock?

A `fixer` (mid/strong) applies blocker and major findings in the same wave, then the
integrator re-runs the gate. Findings of severity `minor`/`nit` go to a debt list in
`docs/timetable/handoff.md`; they do not block.

## Models — hard policy

Set by the user, not negotiable:

1. **Free first, in this order:**
   1. `opencode/deepseek-v4.1-flash-free` — variant `low` by default, `high` only when the
      `low` result is visibly degraded, never `max`.
   2. `opencode/hy4-flash-free` — no variant by default, `high` if needed.
   3. `opencode/mimo-v2.6-flash-free` — no variants.
2. **When the free limits are hit**, fall back to exactly one paid model:
   `opencode-go/deepseek-v4.1-flash`, variant `low`, `high` only when degraded.
   **No other paid model may ever be used. This is a hard constraint.**
3. Do not use `#max` for a fleet agent. That is for this planning session only.
4. Free models have a smaller context window than the paid ones. Every prompt is written
   for that: at most four docs, read with `offset`/`limit`, never a whole directory, never
   `cat` a large file. A package whose brief cannot fit is split before it is dispatched.
5. Re-read usage before each milestone with `openchamber_usage`. The account on Dec 3:
   monthly 81% used (resets Sat Dec 5), weekly 70% free, 5-hour 80% free, credits $0.02.
   If the monthly window is exhausted mid-milestone, stop after the current agent, report
   the usage and the remaining work.

The workflow helper retries a failed agent (`null`) down the free ladder and only then on
the paid model; a `blocked` result is not retried, it is reported.

The free quota is a daily allowance that runs out. When it does, the ladder collapses to
the single paid model above at variant `low`, and every agent in the run uses it. Read
`openchamber_usage` before dispatching to know which ladder applies.

Tiers in the tables are labels. **strong** means "start on the free deepseek at `low`,
escalate to `high` if needed, then the paid model"; **mid** and **cheap** mean the same
ladder without escalation unless the gate fails.

## Workflow scripts

Saved with `workflow.save`, one per milestone, so they are reviewable and re-runnable.
`tt-m1-curriculum` is written and compiles: 17 agents, phases Foundation → Core →
Curriculum → Integrate → Review, free-model ladder with the single paid fallback, three
reviewers at the end. Start it only after the preconditions above (branch, committed docs,
Postgres).

Example shape (the M1 script follows exactly this):

```js
export const meta = {
  name: 'tt-w1-curriculum',
  description:
    'Timetable v0 wave 1: core, curriculum backend, lesson grid, import, bootstrap',
  phases: ['Core', 'Backend', 'UI', 'Data', 'Integrate'],
};

const brief = (id) => `...the prompt template, filled for ${id}...`;

const [core, backend, ui, data] = await parallel([
  () =>
    agent(brief('W1.1'), {
      id: 'w1-core',
      label: 'core',
      phase: 'Core',
      model: 'opencode-go/deepseek-v4.1-flash',
      schema: WRITER_SCHEMA,
    }),
  () =>
    agent(brief('W1.2'), {
      id: 'w1-backend',
      label: 'curriculum',
      phase: 'Backend',
      model: 'opencode-go/deepseek-v4.1-flash',
      schema: WRITER_SCHEMA,
    }),
  () =>
    agent(brief('W1.3'), {
      id: 'w1-ui',
      label: 'lesson-grid',
      phase: 'UI',
      model: 'opencode-go/deepseek-v4.1-flash',
      schema: WRITER_SCHEMA,
    }),
  () =>
    agent(brief('W1.4'), {
      id: 'w1-import',
      label: 'import',
      phase: 'Data',
      model: 'opencode/deepseek-v4.1-flash-free',
      schema: WRITER_SCHEMA,
    }),
]);

const integration = await agent(
  `You are the integrator for Wave 1. Read docs/timetable/agents.md and testing.md.
   The writers returned: ${JSON.stringify({ core, backend, ui, data })}.
   Run: bun install (only if package.json changed), bun fmt, bun lint, bun typecheck,
   bun test in packages/timetable, the W1 handler tests, the M1 walkthrough.
   Fix only integration breakage. Do not redesign. Commit per package.
   Return the WRITER_SCHEMA with status done/blocked and the exact gate output.`,
  {
    label: 'integrator',
    phase: 'Integrate',
    model: 'opencode-go/deepseek-v4.1-flash',
    schema: WRITER_SCHEMA,
  }
);

return { core, backend, ui, data, integration };
```

`workflow.run` waits for your approval per wave; the report arrives here when it finishes.
`workflow.result` gives any agent's full answer if the summary is not enough.

## Human gates

At the end of each wave you get: the integrator's gate output, the three review verdicts,
the handoff, and a one-screen summary from me. You approve the next wave, or send it back
with a condition. The only mandatory stops are the M1–M5 walkthroughs; the review fleet
runs regardless.

## Failure handling

- Writer `blocked` → the integrator reads `blockers`, decides whether to send the same
  package back with a narrower scope (`forkFrom` the writer) or to ask you.
- Gate red → no next wave; a fixer runs with the failing command output; the integrator
  re-runs the gate.
- Budget alert → pause after the current agent; do not start the next wave; report the
  usage numbers and the remaining work.
- Two writers touch the same file → impossible by ownership; if it happens, the earlier
  writer's version wins and the later writer's change becomes a fixer task.

## What I do, not the fleet

- Own the spec and the architecture decisions.
- Approve each wave's brief before it runs.
- Run the M1–M5 walkthroughs with you.
- Merge the branch and update `docs/timetable/README.md` with measured numbers.
- Keep the debt list and the handoff current.
