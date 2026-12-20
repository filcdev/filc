# Modularization research: what other teams learned

> **Archived historical document.** Current guidance lives in
> [AGENTS.md](../../AGENTS.md), [docs/architecture.md](../architecture.md)
> and [docs/module-authoring.md](../module-authoring.md). See the
> [history index](README.md). Earlier-stage statements below are superseded.

Research date: 2026-12-20. Read alongside
[modularization-plan.md](modularization-plan.md) and
[modularization-findings.md](modularization-findings.md). This file is
read-only research; no code or existing docs were changed.

Method: every source in section 1 was fetched and read on 2026-12-20 unless
marked otherwise. I preferred first-party engineering writeups, talks with
transcripts, official docs, and maintainers' docs over summaries. One commonly
cited source could not be verified today and is listed separately in 1.1.

> **Wave 4 current state (authoritative; historical entries below):
> every feature module is a golden package under `packages/modules/*` — the
> former core-admin modules are `@filcdev/module-roles`, `@filcdev/module-users`,
> `@filcdev/module-api-keys`, `@filcdev/module-dashboard` (`dependsOn:
['school','timetable']`) and `@filcdev/module-modules` (directory/package
> `modules`, manifest id/route key `modules`; old `module-admin`); all admin UI,
> layouts/fragments and `/admin/*` code routes are module-owned; `@filcdev/api`
> is only `appContract` composition + client; the removed auth package is folded into
> `@filcdev/kernel/auth*` (`/auth`, `/auth/avatar`, `/auth/client`,
> `/auth/server`, `/auth/avatars`, `/auth/audit`); the removed copy-i18n package is folded
> into `@filcdev/module-notifications/src/i18n` and re-exported from
> `@filcdev/module-notifications/public`; `packages/auth` and `packages/i18n`
> are deleted. The boundary scanner rejects app-local module manifests and
> former core-admin directories and allows browser-safe kernel auth/contracts in
> module UI; `bunfig.toml [lint.overrides]` mirrors that. Baseline 0/0, 0 stale.
> References below to app-local/grouped core-admin describe earlier waves and
> are superseded by this note.

---

## 1. Annotated source list

### 1.1 Verified sources

| #   | Title / author / year                                                                                                                          | URL                                                                                                                     | Takeaway                                                                                                                                                                                                                                                                                                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S1  | **Deconstructing the Monolith: Designing Software that Maximizes Developer Productivity** — Kirsten Westeinde, Shopify, 2019                   | https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity                 | Shopify chose a modular monolith over microservices, surveyed developers first, moved ~6,000 classes by real-world domain, and tracked boundary/data-coupling violations with an in-house score. Also a warning: the one-big-bang file-move PR lost GitHub rename history.                                                                                                                    |
| S2  | **Packwerk README** — Shopify (maintained OSS tool)                                                                                            | https://github.com/Shopify/packwerk                                                                                     | Package boundaries with public constants and a "don't obstruct existing development" adoption model: new violations can fail CI while existing ones are tolerated and burned down. Static analysis has known false positives/negatives (only checks constant references).                                                                                                                     |
| S3  | **Rails Monolith Decomposition (modular monolith design doc + ADRs)** — GitLab Handbook, last modified 2026                                    | https://handbook.gitlab.com/handbook/engineering/architecture/design-documents/modular_monolith/                        | Backend and frontend decomposition as parallel tracks; "make dependencies explicit and enforced"; new features as modular services; modularize broadly, extract selectively. Strong warning: "boundaries are silent on the database" — shared tables, cross-boundary FKs and ORM associations are what actually block extraction. Also proposes transport-layer adapters and module stewards. |
| S4  | **Paying Technical Debt at Scale — Migrations @Stripe** — Will Larson, Stripe Foundation Engineering, InfoQ/QCon talk (year not shown on page) | https://www.infoq.com/presentations/stripe-technical-debt/                                                              | Treat every migration as a product with Derisk → Enable → Finish; do one easy and then one hard adopter before scaling; strong interfaces prevent migrations; codemods (Sorbet/Ruby AST rewrites) beat mass human edits; dark launch/feature flags and reversible rollout; finish at 100% and prevent backsliding.                                                                            |
| S5  | **Introducing Domain-Oriented Microservice Architecture** — Adam Gluck, Uber, 2020                                                             | https://www.uber.com/blog/microservice-architecture/                                                                    | Domains, layers, gateways and extension points. Layers define allowed dependency direction (stable lower layers must not depend on volatile upper ones), gateways hide internals so future migrations don't fan out, and extension points let others add logic without editing core code. Architecture is "trimming a hedge", not a one-time rewrite.                                         |
| S6  | **Introducing Piranha: An Open Source Tool to Automatically Delete Stale Code** — Sridharan, Barik, Clapp et al., Uber, 2020                   | https://www.uber.com/blog/piranha/                                                                                      | Stale feature flags are inventory/debt. Uber built AST-based diffs to remove flag code, a weekly pipeline to propose them to flag owners, and a reminder bot because cleanup is deprioritized.                                                                                                                                                                                                |
| S7  | **Using AI to Delete Code: Agentic Tech Debt Cleanup at Uber** — Ramos et al., Uber, 2026                                                      | https://www.uber.com/en-US/blog/ai-code-cleanup/                                                                        | AutoClean removed 16,000+ flags and 1M+ lines. Key design: deterministic flag/boolean simplification first, tightly scoped fixers (test fixer can only touch tests), CI as source of truth, explicit validation properties (no additions, preserves semantics, no intent drift, no agent artifacts).                                                                                          |
| S8  | **Airbnb at Scale: From Monolith to Microservices** — Selina Liu, Airbnb, InfoQ/QCon Plus 2023                                                 | https://www.infoq.com/presentations/airbnb-scalability-transition/                                                      | After migrating to SOA, Airbnb hit fragmentation, duplicated logic, tangled dependency graphs and circular calls. Fixed with tiered layers, service blocks + facades (no calling internals, no cycles), platformized common hydration, and a unified client API. Also admits the monorail has a long legacy tail.                                                                             |
| S9  | **The Journey from Monolith to Microservices at GitHub: QCon Plus Q&A** — Sha Ma, GitHub, via InfoQ, 2021                                      | https://www.infoq.com/news/2021/01/monolith-microservices-github/                                                       | GitHub started with data separation/functional groups, extracted core services ("gravitational pulls") first, created reusable workflow templates, assigned explicit ownership for every area, and committed to migrating 100% of traffic so old paths could be shut down. Keep feature work moving; prepare inside the monolith first.                                                       |
| S10 | **Goodbye Microservices: From 100s of problem children to 1 superstar** — Alexandra Noonan, Twilio Segment, 2018                               | https://www.twilio.com/en-us/blog/developers/best-practices/goodbye-microservices                                       | Cautionary story: 140+ services/repos, divergent shared-library versions, slow and fragile test/deploy cycles, and 3 engineers mostly keeping the system alive. Consolidating into one service + monorepo improved velocity, at the cost of fault isolation and cache locality.                                                                                                               |
| S11 | **Large-Scale Changes** (Software Engineering at Google, ch. 22) — Hyrum Wright, 2020                                                          | https://abseil.io/resources/swe-book/html/ch22.html                                                                     | Large changes are non-atomic by nature: generate changes with tooling, shard along ownership boundaries, test each shard, use a central migration owner so costs aren't unfunded mandates, and add checks (Tricorder) to stop new uses of the old API. Type aliases/forwarding functions enable incremental migration; formatting matters for review.                                         |
| S12 | **Strangler Fig** — Martin Fowler, updated 2024                                                                                                | https://martinfowler.com/bliki/StranglerFigApplication.html                                                             | Gradual replacement through seams and transitional architecture; big-bang replacement "goes down in flames most of the time"; outcomes, decomposition, delivery and organization change must all be managed.                                                                                                                                                                                  |
| S13 | **Branch by Abstraction** — Martin Fowler, 2014                                                                                                | https://martinfowler.com/bliki/BranchByAbstraction.html                                                                 | Insert an abstraction between clients and the old supplier, move clients gradually, swap in the new supplier behind the abstraction, then delete both old supplier and abstraction. Lets you ship continuously instead of living on a long branch.                                                                                                                                            |
| S14 | **Feature Toggles (aka Feature Flags)** — Pete Hodgson / martinfowler.com, 2017                                                                | https://martinfowler.com/articles/feature-toggles.html                                                                  | Separate release/experiment/ops/permissioning toggles; decouple the toggle decision point from decision logic; prefer static config where possible; expose current toggle state; flags are inventory with a carrying cost — use removal tasks, expiry dates, time-bomb tests and WIP limits.                                                                                                  |
| S15 | **Branch by abstraction pattern** — AWS Prescriptive Guidance (n.d.)                                                                           | https://docs.aws.amazon.com/prescriptive-guidance/latest/modernization-decomposing-monoliths/branch-by-abstraction.html | Concrete branch-by-abstraction steps for code deep inside a monolith; combine with a feature toggle for easy switch-back; note the costs (overhead, poorly structured code, not a fit when data consistency is involved).                                                                                                                                                                     |
| S16 | **Structuring a repository** — Turborepo docs (Vercel), last updated 2026-12-18                                                                | https://turborepo.com/docs/crafting-your-repository/structuring-a-repository                                            | Workspaces + explicit `exports` entrypoints; avoid barrel files (bundler/compiler cost); treat each package as its own project with a `package.json`; avoid `../` access across package boundaries.                                                                                                                                                                                           |
| S17 | **Enforce Module Boundaries** — Nx docs (Nrwl)                                                                                                 | https://nx.dev/features/enforce-module-boundaries                                                                       | Tag projects (e.g. `scope:shared`, `scope:admin`, `scope:client`) and enforce dependency constraints in lint or CI conformance. Untagged projects can't depend on anything by default; Oxlint support is experimental.                                                                                                                                                                        |
| S18 | **Managing TypeScript Packages in Monorepos** — Juri Strumpflohner, Nx blog, 2025                                                              | https://nx.dev/blog/managing-ts-packages-in-monorepos                                                                   | Workspaces + TypeScript project references are the recommended setup; path aliases don't enforce boundaries; project references give stronger isolation and incremental checking but need synced references; prebuilding is optional.                                                                                                                                                         |
| S19 | **dependency-cruiser README** — Sander Verweij (OSS)                                                                                           | https://github.com/sverweij/dependency-cruiser                                                                          | Rule-based validation/visualization of JS/TS dependencies: cycles, missing/undeclared deps, orphans, forbidden paths; fails builds and can export graphs.                                                                                                                                                                                                                                     |
| S20 | **Migrating to Turborepo – What to Expect** — Steven Tey, Dub, 2023 (updated 2025)                                                             | https://dub.co/blog/turborepo-migration                                                                                 | Practical TS monorepo gotchas: package `dependencies` vs `devDependencies` for workspace packages, `prettier-plugin-organize-imports` for bulk import rewrites, and app Tailwind `content`/CSS scanning must include package paths.                                                                                                                                                           |
| S21 | **Migrating a Large Flow Monorepo to TypeScript** — Shawn Walton, Yelp, 2026                                                                   | https://engineeringblog.yelp.com/2026/08/migrating-a-large-flow-monorepo-to-typescript.html                             | 570-package monorepo migrated package-by-package over ~3.5 years while keeping type safety. Dogfooded tooling with foundation packages first, documented common fixes, used a temporary interop bridge, scored packages by how much they unblocked others, auto-created/closes team tickets, and used deadlines for the long tail.                                                            |

### 1.2 Attempted but not verifiable today

| Title / author / year                                                                                              | URL                                                                                                                               | Status                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Scaling up the Prime Video audio/video monitoring service and reducing costs by 90%** — Amazon Prime Video, 2023 | https://www.primevideotech.com/video-streaming/scaling-up-the-prime-video-audio-video-monitoring-service-and-reducing-costs-by-90 | Fetch now redirects to a generic Amazon entertainment page; content could not be verified. The widely cited lesson is that recombining fine-grained distributed components into a coarser unit cut cost/latency, but I did not rely on it for the recommendations below. |

Other companies requested in the brief (Slack, Square, Spotify, Meta, Bun)
did not turn up a first-party, fetchable migration writeup that added a
concrete lesson beyond the sources above. I left them out rather than pad the
list with secondhand summaries.

---

## 2. Synthesized practices, mapped to Filc

### 2.1 Treat the migration as a product with a funded owner and a finish line

**What worked:** Shopify surveyed developers before choosing modularization
and defined an in-house score for component isolation (S1). GitLab assigns
stewards to modules (S3). GitHub assigned explicit ownership for every area
and committed to moving 100% of traffic so old paths could die (S9). Google
centralizes migrations in the owning infrastructure team because "unfunded
mandates" and organic migrations stall; contributors can appeal but local
owners don't hold a veto over mechanical shards (S11). Stripe requires a
willing busy team as sponsor, not just executive approval, and counts only
100% replacement as done (S4). Yelp stalled once eager teams finished, then
recovered by scoring packages by dependency unblocking power, auto-filing
tickets, and setting deadlines (S21).

**For Filc:**

- **Keep** the module ownership/checklist work and `modules:check` in
  `bun run verify`. That is the enforcement half.
- **Add** a concrete progress view: for each of the 17 modules, show
  package extracted? contract/domains moved? router uses module implementer?
  schema registered? jobs/notifications registered? UI moved? locales moved?
  audit covered? dependency edges clean? Yelp's "which package unblocks the
  most others" score maps directly to our blocker graph
  (`kernel`/`rpc` → shared helpers/storage → campus/preferences/notification
  core → timetable/news/kiosk/...). Compute it from `dependsOn` and import
  scan instead of maintaining a spreadsheet.
- **Add** an owner/steward field per module doc (`docs/modules/<id>.md`) and
  make the migration owner explicit: the platform/kernel work (boundary
  checker, registry, schema composition, shared helpers, codemod/scaffold)
  should be funded as infrastructure work, not left to whoever extracts the
  next module. Feature teams should not each reinvent the package template.
- **Change** the definition of "done" for a module: package + UI + locales +
  tests + temp-shim removal condition, not "moved server files". Track old
  paths that remain (`@filcdev/api` wildcards, app `@/` imports in moved code,
  app-local modules) and put a removal condition on each.

### 2.2 Use seams and branch by abstraction; avoid a big-bang branch

**What worked:** Fowler's Branch by Abstraction keeps clients calling an
abstraction while old and new suppliers coexist, then deletes both old
supplier and abstraction (S13, S15). Google used type aliases/forwarding
functions to migrate `scoped_ptr` incrementally before deleting the old alias
(S11). Stripe did one easy adopter then the hardest plausible adopter before
mass rollout, used dark launches/reversible switches, and treated a failed
hard migration as cheap because only one integration had to roll back (S4).
Yelp kept a working Flow↔TS bridge per package and never turned off
typechecking during the migration (S21). Shopify's boldest move — a single
big-bang file-move PR — worked only because tests were strong, and it broke
GitHub history tracking (S1).

**For Filc:**

- **Keep** incremental per-module extraction on the current branch and the
  existing contract seam (`@filcdev/kernel/contracts/*` primitives + `@filcdev/api`
  composition). That is our branch-by-abstraction: routes/clients can keep
  using `orpc.<module>` and `@filcdev/api/domains/*` until the module package
  owns `./schemas`, `./contract`, `./router`, `./public`.
- **Keep** `apps/chronos/src/router.ts` and `packages/api/src/contract/index.ts`
  typed against the full contract as the seam; do not replace them with
  dynamic loose composition just to get a registry. The plan's static typed
  composition is the safer branch-by-abstraction bridge.
- **Change** the wave order: after Wave 0, do **one hard representative
  slice** earlier (e.g. `navigator` or the `news`/`kiosk` pair, including a
  UI route and a locale fragment) before extracting many easy leaves. Stripe's
  "one easy, one hard" rule exists to discover the failure mode while rollback
  is cheap. We already have easy pilots (`health` including the merged `ping` routes, `bug-report`,
  `activity-log`); the next pilot should prove the hard parts: cross-module
  FK/shared table, auth hook registration, notification core boundary, UI
  runtime, non-oRPC surface, or a schema move with a generated migration.
- **Add** a one-line removal condition for every temporary shim/re-export
  (`shortcut:` comment or module doc entry: "remove when X is extracted").
  Google immediately flags new uses of deprecated APIs in review (S11);
  deferring cleanup is fine only if new code is prevented from using the old
  path. A check in `check-modules.ts` that forbids _new_ imports of
  legacy paths while existing violations sit in a checked-in baseline
  (Packwerk's adoption model, S2/S19) fits us better than a giant cleanup PR.

### 2.3 Dependency direction, layers, gateways and public APIs

**What worked:** Uber's layer design makes "what can call what" explicit and
gateways give each domain one stable entry point so internal service churn
doesn't force upstream migrations (S5). Airbnb fixed its tangled graph by
putting facades in front of service blocks, forbidding calls to internals and
forbidding cycles (S8). GitLab makes dependencies explicit and enforced:
"a dependency that is not declared does not exist" (S3). Stripe notes strong
interfaces are the best way to avoid future migrations, while weak/leaky
interfaces make them expensive (S4).

**For Filc:**

- **Keep** the planned layer order:
  `@filcdev/kernel/contracts/*` primitives/errors/permissions and `@filcdev/kernel`
  (identity/RBAC, db/env/http/logger/time/guards/context/audit) at the
  bottom; modules depend on those and lower shared packages; `@filcdev/api`
  and `apps/chronos/src/router.ts` compose at the top; `@filcdev/iris-runtime`
  and `@filcdev/ui` are presentation infrastructure. Kernel must never import
  a module (already a plan rule).
- **Keep** `./public` as the module gateway and enforce "another module may
  import only `./public` (or explicit shared `./schemas`) and only if
  `dependsOn` names it." Today `check-modules.ts` verifies `dependsOn` equals
  package.json dependencies, but not actual import paths or public-only
  access; extend the scanner to do that.
- **Change** the `news` ↔ `kiosk` relationship before either becomes a
  package: a bidirectional dependency or shared FK is the exact cycle Airbnb
  and Uber warn about. Extract the shared `kiosk` registry table or move the
  news-reading kiosk endpoints (`kiosk.news.*`/image) to the news side (or a
  small `kiosk-display` module depending on both). One owner for the
  relationship, one direction in `dependsOn`.
- **Change** shared table ownership into genuine lower-layer packages:
  `building`/`classroom`/`classroomType` → a shared campus package; `cohort`
  ownership decided with it (landed: school owns the cohort tables and route
  key); `userPreferences` either split by domain or
  moved to a shared preferences/users package. Cross-module FK removal is a
  last resort (it trades DB integrity for app-level checks; AWS also notes
  branch-by-abstraction is weak around data consistency, S15).
- **Add** module extension points instead of core edits: the auth hook
  registry (plan blocker B), cron job registration, notification handler
  registration, and doorlock WebSocket registration should follow Uber's
  logic-extension pattern — the core calls a typed hook/interface, modules
  register implementations in `./setup`, and the core never imports module
  tables. `apps/chronos/src/utils/authentication.ts` importing `teacher`,
  `wifiUser`, `userPreferences` is exactly the anti-pattern to remove before
  extracting those modules (now resolved: auth config lives in
  `apps/chronos/src/features/auth/authentication.ts` and hooks in
  `apps/chronos/src/registry/auth-hooks.ts`).
- **Keep** notification engine/audience loaders behind a public audience
  service or data passed by callers, so the notification core is a platform
  layer rather than a hub that imports every module's schema. This mirrors
  Airbnb platformizing data hydration and GitLab's domain-layer isolation.

### 2.4 Enforce boundaries mechanically, with a ratchet not a wall

**What worked:** Nx tags + dependency constraints fail lint/CI (S17);
Packwerk makes public/private constants enforceable while tolerating existing
violations (S2); dependency-cruiser validates arbitrary path/cycle rules and
renders graphs (S19); GitLab treats undeclared dependencies as nonexistent
(S3); Google adds static checks to stop new uses of deprecated APIs (S11).
Yelp wrote a metatest suite for its conversion tooling and documented fixes
for recurring errors (S21).

**For Filc:**

- **Keep** `apps/chronos/scripts/check-modules.ts` and its tests. Expand it
  from manifest/package-dependency validation to actual import scanning:
  - no `@/` alias, `apps/*`, or `@filcdev/module-x/src/...` private path
    inside packages;
  - no `@filcdev/kernel` → `@filcdev/module-*`;
  - no module → `@filcdev/api` (runtime/composed contract dependency);
  - no cross-module import except declared target's `./public`/explicit
    shared export, and target must be in `dependsOn`;
  - no `.references()` from one module's `./schema` to another module's
    table;
  - no `./*` wildcard exports on module packages (and track remaining
    `@filcdev/api` wildcard imports as a burn-down baseline);
  - schema files are leaf-only (no notification/job/db runtime imports).
- **Add** a baseline file (like Packwerk/dependency-cruiser known violations)
  for the current violations in `apps/chronos` and `apps/iris`, and make CI
  fail on any _new_ violation. That lets us ship the scanner before every
  existing app-local module is extracted, without weakening the rule.
- **Consider** an oxlint plugin rule for the most common forbidden imports in
  editors, but keep the script as the source of truth. Nx's Oxlint plugin is
  still experimental (S17); a repo-local script with unit tests is lower risk
  and already exists. Reuse dependency-cruiser only if graph visualization or
  rule expression becomes worth another dependency; our script needs only a
  handful of path/import rules.
- **Add** module manifest checks for stale duplicates: route key owned by
  exactly one module, every contract/router key covered, package name
  matches, `routeKeys` match `router.ts` and `contract/index.ts` (some of this
  is already in `validateModuleManifests`; keep it in `verify`).

### 2.5 Package/exports mechanics in a TypeScript + Turborepo monorepo

**What worked:** Turborepo explicitly favors `exports` entrypoints over
barrels and forbids crossing package boundaries with `../` (S16). Nx
recommends workspaces + TS project references; path aliases don't create
boundaries; project references improve isolation and incremental checking but
must stay in sync (S18). Dub hit real TS-monorepo integration issues:
workspace dependency fields, bulk import updates via
`prettier-plugin-organize-imports`, and Tailwind scanning across packages
(S20). Yelp used its monorepo to convert one package at a time and defined
interop at package boundaries rather than per file (S21).

**For Filc:**

- **Keep** explicit subpath exports per module (`./contract`, `./manifest`,
  `./router`, `./public`, `./schema`, `./schemas`, optional `./ui`,
  `./locales`, `./setup`). Do not add barrel files just to shorten imports;
  `./public` is the intentional gateway, not a re-export of everything.
- **Change** `@filcdev/api`: finish moving domains into module `./schemas`
  and tighten `/*` wildcard exports. Per plan, decide whether apps import
  module schemas/UI directly or through `@filcdev/api`; either way module
  packages must not depend on the composition package.
- **Add** UI package CSS/Tailwind integration to the Iris runtime checklist:
  if Iris scans Tailwind classes in `packages/modules/*/src/...`, its config
  must include those paths (Dub gotcha, S20). Also make sure module `./ui`
  imports React/Vite types from the workspace consistently and does not pull
  server-only kernel/db code into the client bundle.
- **Keep** workspace packages private and sourced as TS/JIT where possible
  (current modules export TS directly). Prebuilding is optional; only consider
  it for published/external packages, not internal modules (S18).
- **Watch** TypeScript project references / `tsconfig` maintenance if adopted
  later: Nx auto-syncs them; a hand-maintained references array will drift
  (S18). Our current workspace resolution via package `exports` is already
  platform-aligned; don't add project references unless typecheck time becomes
  a measured problem.

### 2.6 Data and migration ownership before package layout

**What worked:** GitLab's sharpest observation is that boundaries are
"silent on the database"; data coupling is what blocks extraction (S3).
GitHub started its migration with data separation and breaking queries that
crossed functional domains (S9). Segment's service split failed partly because
shared libraries and test/dependency coupling across 140 repos became an
operational tax (S10). Yelp had to convert lowest-level packages first
because the interop bridge only generated types in one direction (S21).

**For Filc:**

- **Keep** the plan's rule to resolve shared ownership before extracting
  modules with tables: campus tables, kiosk/news, `userPreferences`,
  notification core, auth hooks. This is the highest-leverage ordering
  decision in the plan and matches the strongest evidence.
- **Keep** one global migration stream while cross-module FKs/shared tables
  still exist. Per-module migration journals/journals split before ownership
  is settled would add ordering and failed-boot complexity without removing
  the shared-schema coupling.
- **Add** runtime relational-schema registration check: kernel `db` only has
  `coreSchema`, and moved module tables are not in the Drizzle schema map.
  Ensure any module package that adds a table exports a named schema map and
  is composed into `prepareDb`/runtime schema; add a test that a package
  module's table is visible to `db.query` if/when relational queries are used.
  Keep the `drizzle.config.ts` glob check (the audit work already caught a
  missing glob that would have dropped moved tables).
- **Add** a schema-ownership table in `docs/modules/<id>.md` and a migration
  checklist item: owner, shared table? FK targets, migration number, and
  whether the table is required for boot when the module is disabled. That
  makes the "disabled optional module has no tables yet" question explicit
  before enabling toggles.

### 2.7 Module registry, feature flags, and runtime state are ops switches, not a feature-flag framework

**What worked:** Fowler/Hodgson distinguishes short-lived release toggles
from long-lived ops kill switches and permission/experiment toggles, and warns
that flags are inventory with a carrying cost; use owner/expiry/removal tasks
and expose current toggle configuration (S14). Uber's Piranha/AutoClean show
that cleanup must be automatic or flags accumulate (S6, S7). Stripe treats
dark launch/reversible switches as migration safety, but still finishes at
100% and removes old paths (S4).

**For Filc:**

- **Keep** manifest `required`, acyclic `dependsOn`, `routeKeys` uniqueness,
  `module_state` persistence, missing row = enabled, required cannot be
  disabled, enabling auto-enables transitive deps, disabling refuses with
  enabled dependents, and a hard env kill switch (`CHRONOS_WIFI_ENABLED`).
  That is a coherent ops/config model, not ad hoc feature flags.
- **Change** the mental model: call this **module availability/kill switch**,
  not feature flags. Do not add per-feature flags inside modules for rollouts;
  if a temporary migration flag is needed, require an owner, expiry date/
  removal task, and both on/off test coverage per Fowler (S14). The disabled
  state should be decided at one edge (`moduleGate` / module registration),
  not sprinkled as `if (enabled)` checks through handlers (decoupled toggle
  point/router, S14).
- **Keep** the single `MODULE_DISABLED` error and static contract. The
  contract must stay compile-time complete; clients get a consistent 403
  rather than routes disappearing. This is the least surprising version of
  "disable an optional module" with a static `appContract`.
- **Fix before production toggles:** the in-memory effective-state cache is
  single-process only. Either document that replicas must not toggle without
  restart/deploy (and make the admin API reject/warn on multi-instance), add
  a short TTL/version check, or use Postgres `LISTEN/NOTIFY`/a version row
  read per request. Toggling a module on one replica while another keeps
  serving its jobs/notifications is a real safety bug. Also audit
  `modules.update` explicitly with before/after enabled state (`recordActivity`
  rich row), and add the admin UI once Iris runtime lands.
- **Add** an enabled/disabled test matrix for every gated surface: oRPC
  procedures, cron jobs, notification dispatch, unsubscribe HTML, doorlock
  WebSocket, and dependent modules auto-enable/disable refusal. Existing
  focused tests cover much of this; turn it into a repeatable contract-level
  check as modules are added.

### 2.8 Audit logging and mutation coverage as a platform service

The research sources don't specifically prescribe audit logging, but the
platformization lessons apply directly: Airbnb moved repeated hydration,
permission checks and transformations into a shared layer (S8); GitLab
proposes transport adapters so web/REST/GraphQL/Sidekiq each depend on the
domain layer, not vice versa (S3); Uber's logic extensions let the core define
an interface and modules register logic without editing core (S5).

**For Filc:**

- **Keep** the kernel audit port vs activity-log sink split, automatic
  `auditLog` middleware before `rateLimit`, explicit `recordActivity`
  suppression marker, non-oRPC audit contexts (cron, WS, unsubscribe HTML),
  and redaction. That architecture matches the platform-gateway lesson: other
  modules depend on `@filcdev/kernel/audit`, not on the activity-log package.
- **Close the remaining gaps before calling mutation coverage complete:**
  - `/api/auth/*` (sign-in/up/out, API key management) is unaudited; decide
    whether platform auth events need audit and add a hook if so.
  - CLI scripts (`database/scripts/*`) emit no `activity_log` rows; at least
    log/audit import/seed mutations or explicitly document operator scripts as
    out of scope.
  - The explicit-record marker is set before a surrounding SQL transaction
    commits; a rollback after an explicit record can suppress the automatic
    failure row. Use a commit-aware marker or record after commit for the
    transactional handlers that matter.
  - Audit writes remain best-effort with no retry/outbox. That is acceptable
    for a local school app if documented, but if compliance/forensics matters,
    add an outbox or durable queue; otherwise log sink failures at least at
    warning/error with request id (already done).
  - Auto-derived actions are HTTP-verb based; ensure domain verbs (`import`,
    `cohort_reselection`, module toggle, etc.) use explicit `recordActivity`
    for readable audit rows.
- **Add** a coverage test that enumerates every `POST/PUT/PATCH/DELETE`
  procedure in `appContract` and asserts a generic-or-explicit audit outcome
  path exists (middleware applies globally today, but a test protects future
  surfaces/composition changes). Add non-oRPC audit assertions for every new
  hook (WebSocket registration, cron registration).
- **Keep** the doorlock WebSocket out of module code via a registration
  hook rather than importing `server` from `@/index`. That is the same
  extension/adapter pattern as GitLab transport adapters and Uber logic
  extensions, and it makes the module package independently testable.

### 2.9 Iris/UI extraction and client API composition

**What worked:** GitLab modularizes frontend build/UI with a shared shell and
explicit module contract; it warns not to couple UI module extraction to
backend extraction unnecessarily (S3). Airbnb built a unified client-facing
API/UI platform, but deliberately scaled back from fully server-driven UI
because it slowed native/client iteration and required tight frontend/backend
collaboration for new sections (S8). GitHub preserved feature delivery and
reused workflow templates so teams didn't each invent operational glue (S9).
Yelp dogfooded foundation packages with the platform team before opening to
feature teams, to avoid a bad first impression (S21).

**For Filc:**

- **Keep** thin route files in `apps/iris/src/routes/**` that import module
  `./ui` components/hooks/route metadata (or, for app-local core-admin,
  `module package `./ui/`*-page.tsx`), and keep
  `createFileRoute`, canonical property order, prefetch and `PermissionGuard`
  in the thin file. This keeps TanStack Start's generated route types and SSR
  data-only inheritance intact, and avoids the Airbnb "too much server-driven
  UI" trap: the module UI owns React rendering, not the backend.
- **Keep** `@filcdev/iris-runtime` as the single runtime configuration point
  (`configureIrisRuntime` once, `getIrisRuntime` inside hooks/functions), with
  module UI importing runtime/ui packages rather than app aliases, and import
  its shared components directly (no pass-through re-export shims under
  `apps/`; enforced by the `pass-through-reexport` boundary rule). Lock its
  API with the bug-report pilot before mass migration (Yelp dogfooding).
- **Add** per-module locale fragments and nav metadata to the module `./ui`
  contract, merged by Iris runtime; add a missing-key check in en and hu.
  Avoid a single giant `translation.json` becoming a merge hotspot (same
  "avoid barrels/cross-boundary files" principle as S16). **Current state:**
  all 17 packages own `./locales` fragments, including
  `modules.<id>.{name,description}` presentation metadata (core-admin metadata
  stays in Iris); `/admin/modules` shows pretty module names, icons and
  descriptions on a redesigned card grid, with a test asserting every manifest
  has icon + en/hu metadata and locale parity.
- **Add** a backend-free UI rule check: module `./ui` must not import
  `@filcdev/kernel` runtime/db, `drizzle-orm`, or `apps/chronos`; it imports
  `@filcdev/iris-runtime`, `@filcdev/ui`, its own `./schemas` and React.
- **Keep** heavy islands (charts, PDF, 3D, dialogs) behind `Lazy` and move UI
  tests with the module; verify visual changes in a browser per project
  convention.

### 2.10 Automation, codemods and migration mechanics

**What worked:** Google generates LSCs with AST tooling, shards by ownership,
runs standard formatting as a separate pass, treats shards as disposable
cattle, and uses automated review approval for patterns; small changes are
easier to test and diagnose (S11). Stripe used AST scripts (Sorbet) instead of
mass manual edits (S4). Yelp used `flowts`/Stripe's codemod, documented
recurring manual fixes, built a graph-based prioritization score, auto-filed
Jira tickets, and accepted a mechanical final batch with suppressions only at
the end (S21). Dub used `prettier-plugin-organize-imports` for bulk import
updates (S20). Uber AutoClean separates deterministic rewrites from scoped
agentic fixers and validates against explicit properties (S7).

**For Filc:**

- **Write a small repo-local extraction script/codemod** for the repeated
  mechanical parts: move files + `git mv`, rewrite `@/modules/<id>/...` and
  contract/domain imports to package subpaths, update test mocks to package
  specifiers, generate `package.json` exports, `tsconfig` extends, manifest,
  router wrapper and `docs/modules/<id>.md` skeleton. Each module is currently
  ~2–23 files; manual repetition is the main source of missed imports and
  mock drift (findings item 8).
- **Use** `bun fmt`/existing formatter as a separate pass after scripted
  moves (Google S11), and review diffs with `git diff --find-renames` to
  preserve history (Shopify lost renames in its big-bang move, S1).
- **Keep** generated files generated (`openapi:check`, migration SQL,
  `routeTree.gen.ts`) and add scripted checks for manifest/router/contract
  drift instead of hand-maintained parallel lists.
- **Do not** automate the judgment parts (which tables are shared, which
  module owns a relationship, what auth hook behavior is). Use automation for
  mechanical moves and repeatable checks; keep ownership decisions explicit in
  docs.

---

## 3. Pitfalls and anti-patterns, with signs to watch for

1. **Big-bang rewrite or mega-branch** (S4 Digg v4, S12, S13, S11).
   - Signs: a branch that cannot be merged/deployed until all modules move;
     "we'll flip everything at once"; tests disabled or typechecking relaxed
     "temporarily"; file-move commit with thousands of renames and no
     incremental verification.
   - Filc guard: keep every wave deployable; use shims and per-module PRs;
     never disable `bun run verify`/tests to land a move.

2. **Over-fragmentation and package sprawl** (S10 Segment 140 services/repos,
   S8 Airbnb fragmentation, S3 GitLab allows big/nested packages, S1 Shopify
   components are real-world concepts).
   - Signs: package count grows faster than distinct owners/boundaries; many
     tiny packages with no schema/UI/independent state; shared helpers split
     into many micro-packages and re-exported everywhere; dependency cycles;
     build graph churn; every change touches 5 packages; no one can name the
     owner of a tiny package.
   - Filc guard: question making `roles`, `users`, `api-keys`, `dashboard`,
     `modules` separate workspace packages just because they are
     router keys (see section 5); keep shared helper packages few and
     purpose-named.

3. **Module boundaries without data boundaries** (S3 GitLab, S9 GitHub,
   S15 data consistency).
   - Signs: module `schema.ts` imports another module's schema and references
     its tables; handlers join another module's tables directly instead of
     calling `./public`; one `userPreferences` row owned by five features;
     bidirectional `news`↔`kiosk` deps; migrations can't be generated from a
     module in isolation; `db.query` can't see moved tables; FK removal used
     to fake independence.
   - Filc guard: enforce no cross-module FK/import in the checker; move shared
     tables to a lower-layer owner instead of dropping FKs; decide ownership
     before extraction.

4. **Boundary checks that only check manifests, not code** (S17 Nx, S2
   Packwerk, S19 dependency-cruiser, S11 Tricorder).
   - Signs: `modules:check` passes while a module imports `@filcdev/api`, an
     `@/` alias, another module's private file, or another module's table;
     wildcard exports hide violations; untagged/unlisted packages bypass
     rules; violations baseline only grows; check runs locally but not in
     `verify`/CI.
   - Filc guard: extend the existing checker to scan real imports and schemas;
     fail on new violations; make exit code fail the build.

5. **Feature flags as permanent debt** (S14 Fowler/Hodgson, S6/S7 Uber
   Piranha/AutoClean, Knight Capital caution in S14).
   - Signs: flags older than a few weeks/sprints with no owner or expiry;
     both branches of a flag need duplicated tests; flags nested under flags;
     release flags mixed with ops kill switches; cleanup repeatedly postponed;
     dead conditional code and stale tests; flag not exposed anywhere except
     code.
   - Filc guard: don't build per-feature flags into module packages; treat
     `module_state` as an ops switch with audit and UI visibility; any
     temporary migration flag gets owner/expiry/removal task and a test that
     fails if expired.

6. **Runtime state without multi-instance consistency** (S14 distributed
   config, S4 dark launch requiring safe switch).
   - Signs: "toggle works on my replica"; in-memory cache with a `shortcut`
     comment; cron or WebSocket gates read a different state than the API;
     no admin UI/status endpoint showing effective state; env kill switch and
     DB state disagree with no documented precedence.
   - Filc guard: solve cache invalidation/read-through before enabling toggles
     in production; expose effective state via `modules.list`.

7. **Unfunded mandate / volunteer-only migration** (S11 Google, S4 Stripe
   sponsor, S21 Yelp stalls).
   - Signs: no platform owner for tooling; migration tasks sit behind product
     work indefinitely; no progress metric; old paths have no owner or
     deadline; repeated "we'll clean up shims later" with no tracking;
     feature work paused during migration.
   - Filc guard: fund Wave 0/platform work; scoreboard; per-module owner;
     keep feature work moving; stop new uses of legacy paths immediately.

8. **Leaky interfaces make the next migration expensive** (S4 Stripe weak
   interfaces, S5 Uber gateways, S8 Airbnb facades).
   - Signs: every caller knows internal table shapes; imports from private
     files; app middleware/base imported by modules; doorlock socket coupled
     to `apps/chronos/src/index.ts`; notification handlers import other
     modules' schemas; contracts re-export drizzle schemas.
   - Filc guard: `./public` gateway only; typed audit/auth/notification/
     WebSocket extension hooks; no app aliases in packages; domains/schemas
     hand-written and separate from Drizzle.

9. **UI extraction coupled to backend or to a dynamic route registry too
   early** (S8 Airbnb UI Platform pullback, S3 GitLab parallel tracks).
   - Signs: Iris routes cannot ship while a backend module is mid-move;
     module UI imports app aliases or server code; two API clients; dynamic
     route registration losing `routeTree.gen.ts` type safety; missing
     Tailwind content paths break styles after moving components (S20).
   - Filc guard: thin route files, runtime singleton, module UI owns
     components/hooks/locales, backend and UI waves run in parallel.

10. **Audit coverage assumed instead of tested** (platformization lessons,
    findings gaps).
    - Signs: non-oRPC surfaces/webhooks/auth endpoints bypass audit; new
      mutation path added without explicit/generic row; transaction rollback
      suppresses failure audit; CLI/import scripts mutate data silently; no
      coverage test enumerating contract mutations.
    - Filc guard: contract-level mutation coverage test; explicit audit for
      module toggles; close auth/script/transaction gaps or document them as
      accepted exclusions.

---

## 4. Top 5 actionable recommendations for the next phases

1. **Upgrade `check-modules.ts` into a real boundary ratchet before Wave 1.**
   Scan imports and schemas (not just `dependsOn` vs `package.json`), add a
   checked-in baseline for current violations, and fail on new ones: no `@/`
   in packages, no kernel→module, no module→`@filcdev/api`, public-only
   cross-module imports, no cross-module FKs, no wildcard exports, leaf-only
   schema files, no app `base`/middleware in modules. Add a progress
   scoreboard derived from the same scan plus `dependsOn` (which module
   unblocks the most dependents). Sources: S2, S3, S11, S17, S19, S21.

2. **Resolve shared ownership (campus, kiosk/news, preferences, notification
   core, auth hooks) before Wave 2, and make the first hard pilot prove that
   slice.** Prefer moving shared tables to a lower-layer owner over dropping
   FKs; keep one global migration stream until those edges are gone; register
   module schemas into the runtime Drizzle schema map. After Wave 0, run one
   hard representative extraction (e.g. `navigator` or `news`/`kiosk` with a
   UI route) before mass-extracting easy leaves (Stripe one-easy-one-hard).
   Sources: S3, S4, S9, S15, S21.

3. **Build one extraction codemod/scaffold and a shim-removal policy.** Script
   file moves/import rewrites/mock updates/package exports/manifest/docs
   skeleton; run formatter as a separate pass; preserve renames. Require every
   temporary re-export/shim to have an owner and removal condition, and
   forbid new uses of legacy paths immediately while burning down existing
   ones. Tighten `@filcdev/api` wildcards as domains move. Sources: S1, S4,
   S11, S20, S21.

4. **Turn the module registry into a boring, consistent, multi-replica-safe
   ops switch.** Keep static `appContract`, `required`/DAG/auto-enable/
   dependent-refusal, `MODULE_DISABLED`, and `CHRONOS_WIFI_ENABLED` as hard
   kill switch. Fix the in-memory module-state cache for multiple instances
   (DB read/version check/`LISTEN/NOTIFY`) before toggles are used in
   production; explicitly audit `modules.update` before/after; add the Iris
   admin UI; add enabled/disabled tests for every gated surface. Do not add
   per-feature flags to modules; any temporary flag gets owner/expiry/removal
   task. Sources: S4, S6, S7, S14.

5. **Make audit coverage a tested invariant and keep non-RPC surfaces behind
   extension/adapter hooks.** Add a contract-wide test that every mutation has
   an automatic-or-explicit audit path, plus non-RPC tests for cron/WS/
   unsubscribe/new hooks. Close or explicitly document the remaining gaps:
   `/api/auth/*`, CLI scripts, the explicit-record-before-commit rollback
   edge, and best-effort delivery (outbox only if compliance requires it).
   Move doorlock WebSocket and auth hooks behind registration interfaces so
   modules never import the app server or module tables. Sources: S3, S5, S8,
   S11.

---

## 5. Where I disagree with the current plan, and why

1. **"One workspace package per module" should not apply mechanically to
   every router key.** The plan's open decision #6 already asks whether
   no-schema admin views (`api-keys`, `roles`, `dashboard`,
   possibly `users`, and our new `module-admin`) should be full packages
   (`cohort` has since merged into the school package).
   Research says don't: Segment's 140-service/repo split shows fragmentation
   costs grow with entity count (S10); GitLab explicitly allows a bounded
   context to be one package or several nested packages, sized by complexity
   and privacy needs (S3); Shopify grouped by real-world business domains, not
   per model/view (S1). `roles`, `users`, `api-keys` mutate kernel-owned
   identity/RBAC tables and have the same owner; `dashboard` is a read-only
   view over timetable (and `cohort` is now part of school). I would keep kernel-adjacent admin in
   `@filcdev/kernel` or one small `@filcdev/module-admin` / core-admin package
   (or app-level admin composition), and only package them separately if they
   gain an independent schema, UI ownership, toggle, or team boundary.
   Keep the manifest/routeKey registry entry for gating/UI even if the
   implementation lives in a core admin package.

2. **Defer per-module migration journals and boot failure isolation
   indefinitely, not just "later".** The plan marks per-module migrations as
   optional later (§4.4). Given that data ownership is already the blocker
   (S3, S9) and Drizzle has a single generated journal with cross-module FKs,
   splitting journals now would add ordering, failed-boot and reset-tooling
   complexity without yielding independent deployability. Keep the single
   global stream, module-tagged ownership in docs, and runtime schema
   composition. Revisit only if a module truly needs independent deployment
   or must boot with its tables absent; even then, module-aware state/gating
   is safer than a split journal.

3. **Move runtime module toggles behind multi-instance consistency and the
   static-contract decision.** The plan/current work already implements a
   lot of gating, and it is good. But enabling/using a single-process
   in-memory toggle cache in production before fixing multi-replica
   invalidation is a correctness risk (a cron job or WebSocket on replica B
   can keep running a disabled module). Also, the plan still lists the
   disabled-module error/status and static-contract semantics as open
   decisions #7; those should be settled and the cache made safe before the
   admin UI exposes a switch. Treat it as an ops kill switch, not a general
   feature-flag system (S14), and add explicit audit of state changes as a
   rich domain row, not only the generic HTTP-verb fallback.

4. **"Defer cleanup/shim removal" is right for mass cleanup, wrong as a rule
   for new code.** Google's LSC process prevents new uses of deprecated APIs
   immediately with static checks (S11), and Stripe's migration model is only
   done at 100% after the old path is gone (S4). I would amend the plan:
   defer bulk deletion of old paths, but record every shim with a removal
   condition and add a baseline check that forbids _new_ imports of legacy
   paths (`@filcdev/api/*` wildcards, app `@/` in moved code, old
   activity-log imports, etc.) from day one. Otherwise shims become permanent
   and the boundary checker's value erodes.

5. **Do not build a general flag/UI-registry framework up front.** For Iris,
   the plan's recommendation of thin route files over code routes is well
   supported (TanStack type safety, GitLab shell/module contract, Airbnb's
   pullback from over-centralized server-driven UI, S3/S8). I would not add
   dynamic route registration or a server-driven navigation/locale system
   until after the bug-report UI pilot proves the runtime shape. Keep locale
   fragments and nav metadata as plain module exports merged by
   `@filcdev/iris-runtime`; add a missing-key check and Tailwind scan paths,
   but skip a generic plugin system.

One smaller audit caveat: the findings say "most callers record at the end of
successful work; a transaction-aware marker would close this edge." I would
treat the transaction rollback edge as a real gap to fix (commit-aware marker
or record after commit) before claiming every mutation has both success and
failure outcomes, especially for multi-step handlers using transactions.
