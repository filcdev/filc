# Module authoring and extraction checklist

Practical recipe for adding or moving a feature module in Filc. Architecture
rules live in [AGENTS.md](../AGENTS.md#modules-and-boundaries); this file is the
step-by-step checklist. Historical extraction notes live in
[docs/history/README.md](history/README.md).

All 17 feature modules are golden packages under `packages/modules/<id>`:
`activity-log`, `api-keys`, `bug-report`, `dashboard`, `doorlock`, `health`,
`kiosk`, `modules`, `navigator`, `news`, `notifications`, `roles`, `school`,
`theme`, `timetable`, `users` and `wifi`. `health` owns both the `health`
readiness probe and the `ping`/`ping/time`/`ping/uptime` diagnostics route key.
`modules` is the directory/package name (`@filcdev/module-modules`) while its
manifest id and route key stay `modules`; `api-keys` keeps route key
`adminApiKeys`; `school` owns route key `cohort`. `activity-log`, `health`,
`modules`, `roles` and `users` are required; the rest are toggleable. There are
no app-local modules: app infrastructure lives in `apps/chronos/src/registry/`,
kernel auth in `packages/kernel/src/auth/` and the boundary checker in
`apps/chronos/scripts/`.

## 1. Choose the module's shape

- Create one workspace package per real feature module (own schema, routes, UI,
  jobs/notifications or independent ownership). Library/data modules may start
  with no RPC routes (`routeKeys: []`); `@filcdev/module-school` began that way
  and now also owns `cohort` through `./contract`, `./router` and `./schemas`.
- No exceptions: every feature module, including the core-admin modules
  (`roles`, `users`, `api-keys`, `dashboard`, `modules`/former `module-admin`,
  `activity-log`), is its own golden package owning contract/wire
  schemas/router/manifest/UI code routes/locales. The boundary scanner rejects
  any app-local `_manifest.ts` or restored core-admin directory.
- Modules declare backend runtime contributions (jobs, notifications,
  preferences, auth hooks, server extensions) in an optional `src/runtime.ts`
  exported as `./runtime` (one `*Runtime` descriptor `satisfies ModuleRuntime`
  from `@filcdev/kernel/module`); Chronos composes them through the generated
  runtime registry with no per-module edits to `src/registry/*`. The Chronos
  `src/` has no `utils/`, `modules/` or `features/` directory;
  `src/registry/` holds app module infrastructure (`generated-modules`,
  `generated-routers`, `generated-schemas`, `generated-env`,
  `generated-runtime`, `runtime`, `index`, `module`, `module-host`,
  `extensions`, `auth-hooks`, `preferences`, `cron`, `cron-job`), and
  `src/{security,telemetry,openapi-spec,middleware}` hold transport glue.
  Tables go in the schema file, never in a manifest or `_module.ts`.

## 2. Scaffold the package

```bash
bun --cwd apps/chronos run scaffold:module -- <id> \
  [--package <dir>] [--route-key <key>]... [--depends-on <id>]... \
  [--required] [--dry-run]
```

This writes `packages/modules/<dir>/package.json` (private, ESM, explicit
golden exports, `test`/`typecheck` scripts), `tsconfig.json` extending
`@filcdev/tsconfig/react-library.json` (with `resolveJsonModule`),
`src/{manifest,contract,router,public,runtime}.ts`, `src/locales/{index,en,hu}`
(with `modules.<id>.{name,description}`), `src/ui/{presentation,page,routes,nav,settings,kiosk-kind,index}.*`
(presentation descriptor, placeholder admin page/route, nav entry, and empty
optional settings/kiosk-kind entry points) plus a manifest smoke test. It
creates no migrations and defaults the route key to camelCase(`id`); pass
`--route-key` when the appContract/router key differs. `--dry-run` prints the
files first. A real run then invokes `modules:sync`, which validates the
package, regenerates the central module composition and Iris registry and adds
the new package to the `@filcdev/module-*` workspace dependencies of
`packages/api`, `apps/chronos` and `apps/iris`; run `bun install` to link the
new workspace package. `packages/modules/*` is already in the root workspace
glob. The scaffolded module (including its generated registries) is covered by
`modules-sync.test.ts` + `boundaries.test.ts` fixtures (including a temp
workspace `tsc` check).

After changing module files, exports, route keys or manifests, run
`bun run modules:sync` (never hand-edit the generated files) and `bun fmt`.

### Golden anatomy and exports

Required explicit exports (no wildcard, no `.` root):

| Export              | File                     | Purpose                                                                                       |
| ------------------- | ------------------------ | --------------------------------------------------------------------------------------------- |
| `./contract`        | `src/contract.ts`        | oRPC contract fragment, `oc.errors(apiErrors).router(...)` once                               |
| `./manifest`        | `src/manifest.ts`        | exactly `{ id, required, dependsOn, routeKeys }`                                              |
| `./router`          | `src/router.ts`          | plain object literal mirroring the contract; `implement(contract).$context<ChronosContext>()` |
| `./public`          | `src/public.ts`          | the only server surface other modules may import                                              |
| `./locales`         | `src/locales/index.ts`   | default `{ en, hu }` fragments; both languages, including `modules.<id>.{name,description}`   |
| `./ui/presentation` | `src/ui/presentation.ts` | one `*Presentation` descriptor (`icon`, `nameKey`, `descriptionKey`) for the admin cards      |

Optional explicit exports as needed:

- `./schema` → `src/server/schema.ts` (Drizzle table map; leaf imports only).
- `./schemas` → `src/schemas.ts` (hand-written zod wire schemas/types shared by
  contract, handlers and UI; no drizzle imports).
- `./ui` → `src/ui/index.ts` plus explicit `./ui/<entry>` (dialogs, hooks,
  pages) for Iris. Golden generated-registry UI entries: `./ui/routes`
  (`src/ui/routes.ts` or `.tsx`, export `moduleRoutes: readonly
IrisModuleRouteDescriptor[]`), optional `./ui/nav` (`moduleNav`),
  optional `./ui/settings` (`moduleSettings`), optional `./ui/kiosk-kind`
  (`moduleKioskKinds`), and `./ui/presentation`.
- `./locales` → `src/locales/index.ts` default-exporting `{ en, hu }` from
  `src/locales/{en,hu}.json`; generator collects the fragments into
  `apps/iris/src/generated/module-locales.ts`, merged into Iris i18n with
  `mergeModuleLocales` from `@filcdev/iris-runtime/locales` (`admin.wifi` +
  `welcome.wifi*` remain in Iris).
- `./env` → `src/env.ts` (`defineEnvFragment` + `moduleEnv`; accepted as a
  standard optional module package export by the boundary checker).
- `./runtime` → `src/runtime.ts` (one `*Runtime` descriptor `satisfies
ModuleRuntime`; optional generated runtime wiring: `available`, `jobs`,
  `notifications`, `preferences`, `authHooks`, `serverExtensions`).

Package dependencies: `@filcdev/kernel` (including `./contracts/*`), `zod`,
`@orpc/contract`, `@orpc/server`, `drizzle-orm`/`@orpc/tanstack-query`/React
only when needed. Module packages must **not** depend on `@filcdev/api`, use
`@/`/`apps/` aliases, import private `/src/` paths, or depend on kernel/app
code. Manifest fields must be exact: `validateModuleManifests` rejects extra or
missing fields, duplicate ids, unowned/duplicate route keys, unknown
dependencies and cycles.

### Generator validation and guardrails

`apps/chronos/scripts/modules-sync.ts` (descriptor parsing in
`module-ui-scan.ts`) validates every package at sync time and fails with an
actionable message when:

- required exports (`./contract`, `./manifest`, `./router`, `./public`,
  `./locales`, `./ui/presentation`) are missing or point at the wrong/missing
  source file, or optional exports (`./runtime`, `./schema`, `./schemas`,
  `./env`, `./ui`, `./ui/routes`, `./ui/nav`, `./ui/settings`,
  `./ui/kiosk-kind`) disagree with the files present; non-standard/wildcard
  exports are rejected;
- module ids, route keys, presentation ids or locale fragments collide;
  contract/router exports cannot resolve to each manifest route key; a runtime
  file lacks exactly one `*Runtime` export, a schema file lacks one `*Schema`
  map, or an env file lacks one `*EnvFragment`;
- UI descriptors collide: route paths per layout, admin nav section
  ids/orders/labelKeys, admin item URLs/orders, navbar item URLs, navbar
  action ids, settings pane ids/orders (must be a known `SettingsSection`) or
  kiosk kind ids;
- a presentation descriptor misses its icon/nameKey/descriptionKey or keys do
  not match `modules.<id>.{name,description}`, or `src/locales/{en,hu}.json`
  lacks a non-empty `modules.<id>.name`/`description`.

Modules with no UI routes/nav/settings/kiosk-kind (for example `health`, which
still owns presentation + locales) are valid and simply omitted from those
generated registry files. Every generated file carries a do-not-edit header and
is deterministic across runs. `bun run modules:sync` writes only stale files;
`bun run modules:check` (`modules-sync.ts --check`) fails when any generated
file or `@filcdev/module-*` dependency block is stale, and
`bun --cwd apps/chronos run modules:check` runs that stale check together with
the boundary ratchet. Root `dev`, `build` and `typecheck` run `modules:sync`
once before `turbo run ...` (package scripts do not re-enter it, so there is no
recursion). The scaffold CLI (`scaffold-module.ts` + `module-scaffold.ts`) is
tested dry-run and real in a temp workspace by `modules-sync.test.ts`.

## 3. Author the backend pieces

### Contract and handlers

- Define procedures with `filcRoute` from `@filcdev/kernel/contracts/route`,
  flat `.input` and mandatory `.output`; list shapes via `listResponse`; ids
  `z.uuid()` when their column is uuid. Install `oc.errors(apiErrors).router({...})`
  once in the module contract; `appContract` only mounts it.
- Wire schemas are hand-written in `./schemas`; never import drizzle there.
- Routers use `implement(moduleContract).$context<ChronosContext>()`; use
  `requireAuthentication` / `requireAuthorization(permissions.<name>)` from
  `@filcdev/kernel/guards`, permission constants from
  `@filcdev/kernel/contracts/permissions`, and error helpers from
  `@filcdev/kernel/http` or the handler's `errors.<CODE>(...)` factories. Never
  import app `base`, `@/orpc`, or app middleware.
- Module loggers use `getLogger(['chronos', '<id>', ...])` with structured
  properties and `context.requestId`; no silent catches.
- If another module needs a service, expose it only from `./public`; the
  consumer declares the dependency in both its manifest `dependsOn` and its
  `package.json` `@filcdev/module-*` dependency.

### Manifest and registry wiring

- Export the manifest from `src/manifest.ts`; `apps/chronos/scripts/modules-sync.ts` via `bun run modules:sync`
  (root `bun run modules:sync`) scans `packages/modules/*/package.json` and each
  manifest, sorts modules by manifest id, and generates:
  - `packages/api/src/contract/generated.ts` — contracts keyed by route key,
    composed into `appContract` by `packages/api/src/contract/index.ts`;
  - `apps/chronos/src/registry/generated-modules.ts` — metadata (`id`,
    `directory`, `packageName`, `manifest`, `routeKeys`, `hasEnv`,
    `hasSchema`, `hasRuntime`) + `extractedModulePackages` / `moduleManifests`,
    imported directly (no wrapper re-export file);
  - `apps/chronos/src/registry/generated-routers.ts` — `moduleRouters` keyed by
    route key, consumed by `src/router.ts` through the contract-typed
    `base.router(...)` and constrained with `Record<keyof AppContract, unknown>`;
  - `apps/chronos/src/registry/generated-schemas.ts` — spread of module
    `./schema` maps (`moduleSchemas`), leaf imports only; the Chronos
    composition wires it into the runtime Drizzle schema with kernel
    `coreSchema` so module tables are queryable through `db`;
  - `apps/chronos/src/registry/generated-env.ts` — `moduleEnvFragments`, leaf
    imports only, consumed by `env-config.ts`;
  - `apps/chronos/src/registry/generated-runtime.ts` — `moduleRuntimes`
    (`{ id, runtime }` entries, sorted by module id) collected from each
    package's optional `./runtime` export, typed against `ModuleRuntime`;
  - the Iris frontend registry under `apps/iris/src/generated/` —
    `module-presentations.ts`, `module-locales.ts`, `module-routes.ts`,
    `module-nav.ts`, `module-settings.ts`, `module-kiosk-kinds.ts`,
    `configure.ts` and `module-sources.css` — composed from the module UI
    descriptors below;
  - sorted `@filcdev/module-*` workspace deps in `packages/api/package.json`,
    `apps/chronos/package.json` and `apps/iris/package.json`.
- Every contract/router key must appear in exactly one manifest's `routeKeys`;
  its route key must match an exported `<routeKey>Contract` and
  `<routeKey>Router` (or the module's sole `*Contract`/`*Router` export when it
  has one route key). A schema file must export exactly one `*Schema` map and an
  env file exactly one `*EnvFragment` and a runtime file exactly one `*Runtime`
  descriptor; package exports must include the matching subpath (`./runtime` is
  optional and required only when `src/runtime.ts` exists).
- Never hand-edit the generated files; `bun run modules:check` (root
  `modules:sync --check`, part of `verify`) fails when they or the synced
  dependencies are stale.
- Runtime wiring is driven by `./runtime` descriptors. The kernel
  `ModuleRuntime` type covers `jobs?: ModuleJob[]`, `notifications?:
ModuleNotificationHandler[]`, `preferences?: PreferenceModuleDefinition[]`,
  `authHooks?: (register: ModuleAuthHookRegistrar) => void` and
  `serverExtensions?: (host: ModuleHost) => void` and `available?:
() => boolean` (deployment kill switch such as `CHRONOS_WIFI_ENABLED`).
  `registerModuleExtensions()`
  loops the generated descriptors to register preferences, module auth hooks
  and server extensions; `registry/index.ts` merges manifests with the same
  descriptors for cron and notifications; `registry/module-host.ts` implements
  the `ModuleHost` ports (`registerTeacherLinkResolver` currently) so modules
  can reach cross-cutting extension points without importing an unrelated
  module or inverting `dependsOn`. Modules use their declared `dependsOn`
  `./public` surfaces directly for other cross-module calls. Notification
  handlers register with their owning module id, and non-oRPC surfaces (cron
  callbacks, WebSocket, unsubscribe, etc.) check `isModuleEnabledFresh`/module
  state themselves. Deployment availability is declared on the runtime
  descriptor (`available`), so `registry/runtime.ts` forces unavailable modules
  off generically. Adding a module with runtime and UI contributions needs no
  central app edits: backend composition, runtime descriptors/extensions and
  the complete Iris frontend registry are generated by `modules:sync`.

### App composition

- Contract composition, router composition, schema/env fragment wiring and
  runtime descriptors are generated from the module exports by `modules:sync`;
  add no per-module imports to `packages/api/src/contract/index.ts`,
  `apps/chronos/src/router.ts`,
  `registry/{index,extensions,preferences,auth-hooks,generated-runtime}.ts` or
  `env-config.ts` (existing modules are migrated to `./runtime`). Import
  generated backend metadata directly from `registry/generated-*.ts`; there are
  no re-export wrapper files. Global
  middleware order stays `use(auditLog).use(rateLimit).use(moduleGate)`.
- `drizzle.config.ts` already globs `packages/modules/*/src/server/schema.ts`
  only; keep module schema files leaf-only (the generator only spreads the
  exported `*Schema` map into `moduleSchemas`, which Chronos wires into the
  runtime Drizzle schema alongside kernel `coreSchema`).
- Table ownership/FKs: `@filcdev/module-school` owns `building`, `classroom`,
  `classroomType`, `cohort`, `cohortGroup`, `teacher`, plus the cohort list
  contract/router/wire schema. Consumers depend on `school`; runtime school
  tables come from `./public`, schema FK imports from `./schema` (the scanner
  permits a lower-layer `./schema` import only when that module is directly
  declared in `dependsOn`). Cross-module FKs are direction-aware: dependent →
  declared `dependsOn` lower layer allowed; upward/sibling/cyclic/unknown
  rejected; kernel tables always allowed. Migration `0035` drops only the
  `cohort.timetable_id → timetable` FK while keeping the column.
- Env: declare module-owned vars with `defineEnvFragment` + `moduleEnv` in the
  module's `env.ts`, then register the fragment in
  `apps/chronos/src/env-config.ts` (`configureEnv([...])`). Kernel env keeps
  only shared/core vars; duplicate keys fail at boot.
- Auth hooks: export `authHooks: () => registerSchoolAuthHooks()` (or call
  `registerAuthHook` from `@filcdev/kernel/auth-hooks` inside the callback) in
  your module's `./runtime`; `registerModuleExtensions()` installs them before
  auth handles requests. Check module state inside the hook. App-level hooks
  (core preferences row, admin role, avatar ingestion) stay in
  `apps/chronos/src/registry/auth-hooks.ts`.
- Preferences: declare a `PreferenceModuleDefinition` (`moduleId`, `defaults`,
  optional `parse`/`validate`/`merge`, `updatable`) from
  `@filcdev/kernel/preferences` and expose it as `preferences: [definition]` in
  your module's `./runtime`; `registry/extensions.ts` registers it through
  `registry/preferences.ts`. Keep any `register*Preferences()` helper for
  direct tests/public callers. Kernel owns
  `user_preferences` (core `language` only), `user_module_preferences`
  (`user_id` FK cascade, `module_id`, `preferences` jsonb, unique
  `(user_id, module_id)`) and the module store helpers
  (`getUserModulePreferences`, `updateUserModulePreferences`); the module owns
  its payload shape/validation and settings endpoint. Adding payload keys to a
  registered definition is migration-free — no new columns. Legacy flat helpers
  (`completeUserPreferences`/`applyPreferencePatch`) remain for compatibility.
- Audit: import `recordActivity`/`recordAuditEvent`/`withAuditContext` from
  `@filcdev/kernel/audit`, never from activity-log. The global `auditLog`
  middleware covers generic oRPC mutations and failures/denials; explicit
  richer `recordActivity` marks the request recorded and suppresses the generic
  duplicate. If recording inside a transaction, wrap the transaction in
  `withAuditCommit` so rollback does not suppress the failure row. Non-oRPC
  paths use `withAuditContext` with the right actor type/source/request id.
  `/api/auth/*` mutations stay outside the contract and enrich the actor from
  the response cookie for successful 2xx sign-in/up responses (redirects,
  starts and failures stay anonymous `service`). CLI scripts call `recordCliAudit`
  (`actorType: 'system'`, `source: cli.seed`/`cli.reset`/`cli.import-navigator`,
  success/failure); the opt-in integration test runs with
  `CHRONOS_CLI_AUDIT_TEST_DATABASE_URL`. The dev reset always wipes
  `activity_log` then records its reset row. Never log secrets, tokens, raw
  bodies or files.
- Migrations: one global Chronos stream. Run
  `bun --cwd apps/chronos run db:generate` after schema changes (never
  hand-edit SQL/journal); runtime schema composition must include the new
  tables. No per-module migration folders or `./migrations` export yet.
  Recent migrations include `0033` (`activity_log` audit context columns and
  indexes), `0034` (`module_state`), `0035` (drop only the
  `cohort.timetable_id → timetable` FK), then preference migrations `0036`
  (create `user_module_preferences`), `0037` (backfill
  theme/timetable/notifications payloads) and `0038` (drop old `user_preferences`
  module columns); the preference migrations are one-way: rolling back past
  `0038` requires restoring the dropped columns and their data.

### Permissions and errors

- Add new error codes only in `packages/kernel/src/contracts/errors.ts`
  (`apiErrors`); they define status, default message and OpenAPI response. Add
  permission constants only in `packages/kernel/src/contracts/permissions.ts`
  (renaming needs a data migration because roles store them).
- `MODULE_DISABLED` (403 with `{ moduleId }`) is the standard disabled-module
  error; `moduleDisabled()` is in `@filcdev/kernel/http`.

## 4. UI in Iris (module `./ui`)

- Keep Iris file routes for app shell; module pages are code-based routes
  described by typed exports and collected by `bun run modules:sync` into
  `apps/iris/src/generated/*` (no app edits, no runtime filesystem scanning).
  Create `src/ui/routes.ts` (`.tsx` if JSX wrappers are needed) exporting
  `moduleRoutes: readonly IrisModuleRouteDescriptor[]` from
  `@filcdev/iris-runtime/routes`, e.g. `{ layout: 'admin', route:
adminRoute }`; layouts are `admin | private | public | kiosk`. A descriptor
  with `shell: 'navbar'` mounts under the app Navbar slot (wifi self page).
  `apps/iris/src/router.tsx` calls `mountModuleRouteDescriptors` generically
  before `createRouter`. Route descriptors and the small metadata modules
  (nav/presentation/settings/kiosk-kind) are statically imported so SSR and
  route indexing stay synchronous; each page component stays behind
  `lazyRouteComponent` and heavy navbar actions keep their module-level `Lazy`
  load functions for code-splitting. See `bug-report` for the compact shape, `theme` for admin
  route + nav, `kiosk` for `/admin/kiosks` + `/kiosk/*` routes,
  `navigator` for its nine admin routes + kiosk route, and `wifi` for multiple
  admin routes + self route with `shell: 'navbar'`.
- `src/ui/nav.ts` exports `moduleNav` (`satisfies IrisModuleNav` from
  `@filcdev/iris-runtime/navigation`): `adminSections` (section id, labelKey,
  order, optional moduleId/devOnly, items with icon/titleKey/url/order/moduleId
  and optional permission), `navbarItems` (titleKey/url/order/moduleId/icon)
  and optional `navbarActions` (id/order/load/signedInOnly for lazy navbar
  islands such as the notification bell and bug-report dialog). Sections with
  the same id (for example `management`) merge; every nav item declares its
  `moduleId`, and the sidebar/navbar filter through the shared module-state
  query (`useModules`/`useModuleNavFilter` from
  `@filcdev/iris-runtime/module-nav-filter`, `staleTime: 0`). The generator
  validates unique section/item orders and URLs/ids.
- `src/ui/presentation.ts` exports one `*Presentation` descriptor
  (`satisfies ModulePresentation`) with the Lucide icon and the
  `modules.<id>.name` / `modules.<id>.description` keys; every module, including
  server-only `health`/`school`, owns one. The generator emits
  `module-presentations.ts`; `configureGeneratedModuleUi()` installs them so
  `/admin/modules` can resolve any module icon without importing modules.
- Settings contributions: `src/ui/settings.ts` exports `moduleSettings`
  (`satisfies readonly IrisModuleSettingsPane[]` with `id` from
  `SettingsSection`, `labelKey`, `icon`, `order`, `component`). The shell
  `settings-dialog.tsx` builds its nav and panes from generated
  `moduleSettingsPanes` plus the two app-level composite panes (`general`
  composing users+timetable, `appearance` composing theme+timetable) in
  `apps/iris/src/components/settings/`. Module panes own their props
  `{ active, onClose }`; keep single-module panes module-owned.
- Kiosk kinds: `src/ui/kiosk-kind.ts(x)` optional export `moduleKioskKinds`
  contributes browser UI descriptors; the generator emits
  `module-kiosk-kinds.ts` and `configure.ts` registers them into
  `@filcdev/module-kiosk`'s `registerKioskKindUi` registry (server kind
  registration still lives in the owning module's `./runtime`). The built-in TV
  kind remains in kiosk.
- Module UI imports `getIrisRuntime`/`prefetch` from
  `@filcdev/iris-runtime/orpc`, `useHasPermission` from
  `@filcdev/iris-runtime/permissions`, shared components/date/sort helpers from
  `@filcdev/iris-runtime/*`, primitives from `@filcdev/ui`, and its own wire
  schemas (or module `./schemas`) — never server code, Drizzle or kernel
  runtime imports. It must not create a second oRPC client.
- Nav/dialog metadata is plain exports (`./ui/nav`, lazy dialog import) consumed
  by the Iris shell (sidebar/navbar); heavy components stay behind `Lazy`.
  Shared `Lazy`, `PermissionGuard`, `QueryBoundary`, `PageHeader`,
  `EntityTable`, navbar-slot provider/consumer, `ConfirmProvider`/`useConfirm`,
  relative-time and table-header-row live in
  `@filcdev/iris-runtime/components/*` and are imported directly by Iris and
  module UI (no app pass-through re-export shims), so module UI self pages keep
  the app Navbar.
- Module locale fragments: **all 17 module packages** own
  `src/locales/{en,hu}.json` + `index.ts` exported as `./locales`, merged into
  Iris i18n via `mergeModuleLocales` from `@filcdev/iris-runtime/locales`.
  Every fragment must include `modules.<id>.name` and `modules.<id>.description`
  in both languages (pretty name + what the module does); packages also own
  their moved UI namespaces (`roles`, `users`, `apiKeys`, `profile`,
  `adminApiKeys`, `dashboard`, `activityLog`, `featureFlags`, `siteTheme`) and
  module-owned `preferences` slices/preference keys (users, theme, timetable).
  Iris keeps shell/shared/welcome/auth/common keys, including shared
  `preferences.{title,description,general,appearance,appearanceDescription,loadError,saveSuccess,saveError}`,
  plus `admin.*` shell keys and `admin.wifi` + `welcome.wifi*`.
- Module presentation icons come from the single registry
  each module's `src/ui/presentation.ts`, generated into
  `apps/iris/src/generated/module-presentations.ts`; a test beside Iris
  (`apps/iris/src/module-presentation.test.ts`) asserts every manifest id has a
  generated icon plus en/hu name/description and locale parity.
- The module flags UI (`/admin/modules`) is module-owned in
  `@filcdev/module-modules`: `./ui/routes` mounts the code route, page/hooks/
  flags live in `packages/modules/modules/src/ui/` (`modules-page.tsx`,
  `hooks.ts`, `module-flags.ts`), module icons resolve from the generated
  presentation registry via `@filcdev/iris-runtime/module-presentation`,
  with permission `modules:manage`, sidebar key `admin.modules`, and locale
  namespace `featureFlags` plus `admin.modules`/`modules.<id>` metadata. It
  renders a responsive card grid with icon, pretty name, subtle id, localized
  description, enabled/disabled/required/unavailable badges, dependency/
  dependent chips, blocker reasons, inline error feedback, search/status filter,
  summary stats and toggles via `modules.update` with toasts/invalidation. All
  other core-admin pages (`dashboard`, `roles`, `users`, `api-keys`,
  `activity-log`) are module code routes and `./ui` entries too. Settings UI is
  module-owned as well: `api-keys` owns `api-keys-card`, `api-keys-pane`,
  create/rename dialogs, self-service hooks in `ui/hooks.ts`,
  `use-copy-to-clipboard` and `ui/form-schemas`; `users` owns `profile-pane`,
  `profile-hooks`, `avatar-cropper`, `general-section`
  (`useUsersGeneral`/`UsersGeneralSection`) and `ui/form-schemas`; `theme`
  owns `site-theme-notice`, `use-theme-sync` and `appearance-section`
  (`useThemeAppearance`/`ThemeAppearanceSection`); `timetable` owns
  `groups-pane`, `appearance-section`
  (`useTimetableAppearance`/`TimetableAppearanceSection`) and
  `general-section` (`useTimetableGeneral`/`TimetableGroupDisplaySection`).
  `apps/iris/src/components/` is shell-only (`navbar`, `admin/sidebar`,
  `settings-dialog` frame/nav importing module panes, `not-found`,
  `util/cookie-popup`) plus thin `settings/general-pane.tsx` and
  `settings/appearance-pane.tsx` composing module sections behind one Save;
  `apps/iris/src/hooks/` is removed.
- `apps/iris/src/global.css` imports generated
  `apps/iris/src/generated/module-sources.css` (one `@source` per module
  `src/ui` tree) and keeps manual `@source` entries only for `packages/ui` and
  `packages/iris-runtime`; `modules:sync` adds a new module's source
  automatically.
- Module UI may import browser-safe kernel subpaths
  (`@filcdev/kernel/auth/client`, `/auth/avatar`, `/auth`, `/contracts/*`) and
  shared UI helpers from `@filcdev/iris-runtime/*` (`stat-card`, `admin-types`,
  broad `i18n` hook); notification/mail copy i18n is
  `@filcdev/module-notifications/public` (not UI).
- Frontend trees (`apps/iris/src`, `packages/iris-runtime/src`) may import only
  module `./ui`, `./schemas` and `./locales`.

## 5. Tests, boundaries and shims

- Package tests run with `bun test` in the package directory; Chronos' isolated
  suite is configured in `apps/chronos/package.json` and includes
  `scripts/modules-sync.test.ts` (generator validation, scaffold CLI
  dry-run/real in a temp workspace) and `scripts/boundaries.test.ts`. Mock package specifiers
  (`@filcdev/kernel/db`, `@filcdev/kernel/env`), never app aliases. Add tests
  for gating of any non-oRPC surface, audit rows, and dependency behavior.
- `bun --cwd apps/chronos run modules:check` (part of root `bun run verify`)
  checks stale generated registry files/deps, validates manifests and scans
  imports/schemas/exports against
  `apps/chronos/scripts/module-boundary-baseline.json` (currently **0/0
  entries, 0 stale**, no `cross-module-fk` entries). It rejects `@/`/`apps/`/
  private `/src/` imports in packages, kernel→module, module→`@filcdev/api`,
  undeclared cross-module imports/schema imports, leaf-only schema violations,
  app `base`/middleware in modules, server imports in `./ui`, frontend imports
  outside `./ui`/`./schemas`/`./locales`, and wildcard exports. Cross-module FKs
  are direction-aware; kernel tables are always allowed; `./env` is an accepted
  optional package export.
  `module-shims.json` is empty (no registered shims).
  Two app-level guardrails run in the same check: `pass-through-reexport` fails
  on any pure re-export file (`export ... from ...` only) under
  `apps/iris/src` or `apps/chronos/src` unless registered in
  `module-shims.json` — import shared helpers directly from
  `@filcdev/iris-runtime/*`, `@filcdev/ui/*`, or the owning feature/package;
  and `stray-utils` fails if `apps/chronos/src/utils` exists and limits
  `apps/iris/src/utils` to the explicit `APP_UTILS_ALLOWLIST` in
  `apps/chronos/scripts/boundary-scanner.ts` (`admin-ui-permissions`,
  `auth-redirect` + test, `i18n`, `notification-schema-parity.test`, `orpc`,
  `request`, `telemetry`, `web-vitals`; feature helpers and `form-schemas` live
  beside their feature in module `./ui`). Both rules have fixtures and
  real-repo checks in `boundaries.test.ts`; package index barrels are out of
  scope.
  New violations fail; existing debt is keyed `rule|file|specifier` and prints a
  scoreboard. Refresh the baseline only for intentional legacy additions:
  `bun --cwd apps/chronos run modules:check -- --update-baseline` (the script
  also reports stale keys as burn-down notes).
- Every temporary compat re-export/shim must be registered in
  `apps/chronos/scripts/module-shims.json` with `path`, `owner`,
  `removalCondition` and optional `replacement`. Unregistered pure re-exports
  under `apps/`, shim-like paths or re-exports from legacy paths fail the check;
  new uses of legacy paths are forbidden immediately.
- After contract changes run `bun --cwd apps/chronos run openapi:generate` and
  commit `apps/chronos/openapi/chronos-openapi.json`; `openapi:check` fails if
  stale or if a delete returns a row. Schema parity tests in
  `apps/iris/src/utils/notification-schema-parity.test.ts` cover
  `cohortSelectSchema` (school vs timetable) and `classroomRowSchema`
  (timetable vs navigator); `colorSchemeSchema` lives only in
  `@filcdev/module-theme/schemas`. `openapi:check` is
  clean (the committed document matches the contract and every delete answers
  `{ id }` or `{ ok: true }`). Final gates: `bun fmt`,
  `bun run verify`, `bun run test`. Verify UI changes in a browser, not just
  tests.

## 6. Extraction walkthrough

1. **Pick a leaf and check blockers.** Read the module inventory in
   `docs/history/modularization-plan.md` and the boundary scoreboard. A module
   with private imports or aggregator domain use needs those resolved first;
   cross-module FKs are allowed only downward to a declared `dependsOn` module
   (direction-aware scanner; kernel tables always allowed).
2. **Move wire schemas** into the module's `src/schemas.ts` (export `./schemas`).
   Update handlers, Iris hooks/components and other consumers to import
   `@filcdev/module-<id>/schemas`. Register any temporary re-export in
   `module-shims.json`.
3. **Move server code and schema:** scaffold the package if new; move the
   contract into `src/contract.ts` (installing `oc.errors(apiErrors)` once),
   handlers into `src/router.ts` on a module-local implementer, tables into
   `src/server/schema.ts` (leaf imports; any cross-module FK only toward a
   declared lower-layer `dependsOn` module), shared services into `src/public.ts`.
   Replace old app files with nothing; update imports to
   `@filcdev/module-<id>/...`.
4. **Sync composition:** run `bun run modules:sync` to regenerate the API
   contract map, Chronos module metadata/routers/schemas/env/runtime, the Iris
   generated registry under `apps/iris/src/generated/` and the
   `@filcdev/module-*` workspace deps, then `bun install`. Move any jobs,
   notifications, preferences, auth hooks and server extensions into
   `packages/modules/<id>/src/runtime.ts` (`./runtime`) instead of editing
   `apps/chronos/src/registry/*`; add explicit `./runtime` to `package.json`
   when present. Remove any old app files once nothing references them.
5. **Move UI:** put React hooks/components/pages in `src/ui/*` using
   `@filcdev/iris-runtime`; export `./ui/presentation`, `./locales`,
   `./ui/routes` descriptors, `./ui/nav` `moduleNav`, optional
   `./ui/settings` and `./ui/kiosk-kind`, plus explicit dialog entries. Add no
   app imports: `apps/iris` mounts/serves them through the generated registry.
   Admin pages are module code routes, not app file routes. Import shared
   runtime helpers directly from `@filcdev/iris-runtime/*` (no re-export
   shims).
6. **Run checks:** package `bun test` / `tsc`, then `bun run modules:sync`
   (and `bun run modules:check`), `bun fmt`,
   `bun --cwd apps/chronos run modules:check`, `openapi:generate` +
   `openapi:check` after any contract change, and eventually full
   `bun run verify` / `bun run test`.
   Verify UI changes in a browser, not just tests.

## Current ownership notes

- `school` owns school structure/people tables (`building`, `classroom`,
  `classroomType`, `cohort`, `cohortGroup`, `teacher`) + the `cohort` route
  key; consumers depend on `school` and use `./public` for runtime tables and
  `./schema` for FK imports. `./public` also exports the shared teacher-link
  helpers (`linkedTeacherExists`, `isTeacherUser`, backed by the internal
  `teacherLink` predicate).
- `kiosk` owns the kiosk table/protocol/heartbeat/config, `./public`
  (`validateKioskIds`, table, `registerKioskKind`), env, locales, admin UI
  (`/admin/kiosks`) and TV/PetrikTV screen/shell/kinds (`./ui/kiosk-screen`,
  `kiosk-shell`, `kiosk-runtime`, `kiosk-hooks`, `kiosk-kinds`, `kiosk-kind-tv`).
  The admin kind picker disables module-off kinds with a `(module disabled)`
  label and blocks submit/save; the kiosk shell renders
  `ModuleDisabledScreen`/`UnavailableScreen` with heartbeat recovery, no
  enrollment fallback for a disabled navigator, and TV keeps working. Kiosk web
  lives in Iris at `/kiosk`; the disk image is in `../kiosk`.
- `navigator` consolidates navigator schemas, tables/handlers, contract, 3D
  viewer/editor/kiosk-view under `./ui/viewer`, admin routes (`/admin/navigator`,
  overview path `/navigator` with no trailing slash), locales and kiosk
  navigator UI (`petrikNews` under the `navigator` route key, HTTP
  `/kiosk/petrik-news` unchanged). It depends on `school`, `kiosk` and
  `timetable`; the classroom guard calls `findClassroomTimetableReference`.
- `notifications` (`dependsOn: []`) owns the inbox/preferences/delivery engine,
  queue/providers/cleanup/locale/strings/unsubscribe/preview registry/init/jobs,
  schema, env, mail transports/templates (`src/mail`), notification/mail copy
  i18n (`src/i18n`), locales and code routes (`/settings/notifications`,
  `/admin/dev/notifications`, `/unsubscribe`). It owns the `notificationPreferences`
  preference payload (legacy `channelsEnabled` fallback) and the
  `GET`/`PATCH /notifications/settings` endpoints (`getNotificationsSettings`/
  `patchNotificationsSettings`, paths/operationIds preserved), which read/write
  only that payload.
  `initializeNotificationEngine(modules)` takes the app registry; dispatch
  gates notifications + the owning handler module; previews register via
  `registerNotificationPreview`/`resolveNotificationPreview` in `./public`;
  news and timetable call their registration from `./runtime`
  `serverExtensions`. Its role-aware channel defaults use the
  `TeacherLinkResolver` hook exported from `./public`; the school `./runtime`
  registers a school-backed resolver through `ModuleHost`, gated on the school
  module, and disabled school falls back to non-teacher defaults. The module
  has no `school` package dependency.
- `news` owns news tables/handlers/contract, `newsNotifications` +
  `registerNewsNotificationPreviews`, env delays, UI code routes
  (`/admin/news/announcements`, `/admin/news/system-messages`, public `/news`)
  and locales. Its `newsContract.kioskFeed` procedures keep HTTP paths
  `/kiosk/news` and `/kiosk/news/{id}/image`.
- `doorlock` owns its five tables, contract/handlers, public socket surface +
  notifications/jobs, wire schemas, UI code routes (`/admin/doorlock`,
  `/admin/doorlock/devices`, `/admin/doorlock/logs`, `/cards` and self `/cards`)
  and locales.
- `timetable` owns contract/handlers on a module-local base, its `timetable`
  preference payload (`timetableView`, `timetableClassColors`,
  `timetableGroupDisplay`, `timetableNowHighlight`) and `GET`/`PATCH
/timetable/settings` (`getTimetableSettings`/`patchTimetableSettings`),
  `./public` (jobs,
  notifications, preview/preference registration, import store, tables +
  `timetableSchema`, `findClassroomTimetableReference`, `getActiveTimetableId`,
  `getTimetableIdForDate`, `cleanupOrphanedCohorts`), `./schema` (14 tables),
  `./schemas` (all timetable domains + `cohortSelectSchema`; local
  `classroomRowSchema` avoids a navigator schema dependency), env delay
  fragment, UI entries (hooks/nav/route/group-picker, components, dialogs,
  export/import/form schemas, PDF, secondary/public/substitutions views,
  `use-timetable-view`, `useServerNow`, pinch zoom/helpers, settings
  `groups-pane`/`appearance-section`/`general-section`) and timetable
  `preferences` locale keys, admin code routes
  `/admin/timetable/{manage,substitutions,moved-lessons,teachers}` +
  `/admin/timetable/import` redirect, public `/` + `/subs`, and locales. The
  format-agnostic importer core lives in `src/import`; `timetable-import-store`
  and `teacher-email` live in the module.
- `wifi` owns all wifi contracts/wire schemas, handlers on a module-local base
  with `requireWifiEnabled` middleware (503 semantics preserved except status),
  six tables, env fragment, `./public` (`registerWifiAuthHooks`, `wifiJobs`,
  `wifiUser`, `canonicalizeMac`, `cleanUpWifiAuthLogs`, `syncSpeedProfiles`),
  full admin/self UI code routes, nav and locales. `wifiJobs` composes as the
  wifi `./runtime` `jobs` + `authHooks`; the auth hook is gated on fresh wifi state.
- `activity-log` owns the audit persistence/wire/query, registers the Drizzle
  sink, owns the `CHRONOS_ACTIVITY_LOG_RETENTION_DAYS` env fragment (default
  180), `cleanUpActivityLogs` and the daily `clean-up-activity-logs` cron
  (`activityLogJobs`, declared in `./runtime`); other modules use
  `@filcdev/kernel/audit`. `theme` owns the site theme + annual schedule, the
  `theme` preference payload (`colorScheme`, `theme`, `siteThemeAcknowledged`,
  `siteThemeEnabled`, declared in `./runtime`) and `GET`/`PATCH /theme/settings`
  (`getThemeSettings`/`patchThemeSettings`), settings `site-theme-notice`,
  `use-theme-sync`, `appearance-section` and `preferences` locale keys. `users`
  is required and owns core `language` through `GET`/`PATCH
/users/me/settings` (`getUsersSettings`/`patchUsersSettings`), plus settings
  `profile-pane`, `profile-hooks`, `avatar-cropper`, `general-section`
  (language autosave + cohort), `ui/form-schemas`, `profile` locale namespace
  and `users` preference keys; `api-keys` owns `api-keys-card`,
  `api-keys-pane`, create/rename dialogs, self-service hooks in `ui/hooks.ts`,
  `use-copy-to-clipboard`, `ui/form-schemas` and the `apiKeys` locale namespace. Each settings endpoint is gated by
  its owning module; root SSR reads `orpc.theme.settings`, not
  `notifications.settings`. `health` owns `/health` and `/ping*`; `bug-report`
  owns its intake/triage package.

## Known gaps

- No manual browser pass beyond build/e2e.
- There is intentionally no runtime filesystem module scanning: the registry
  is generated by `modules:sync` and imported statically (so UI route
  descriptors and registry imports stay synchronous for SSR).
- Per-module migrations and failed-boot isolation are intentionally deferred;
  keep the single global migration stream and `module_state` gating.
- Module state cache is replica-safe via DB read-through with a 1000 ms TTL
  (other-replica toggles visible within that bound) and an in-flight refresh
  version guard; admin toggles serialize across replicas with a Postgres
  advisory transaction lock and validate dependencies in the same transaction,
  and local toggles mirror the committed snapshot immediately.
