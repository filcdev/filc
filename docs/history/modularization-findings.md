# Modularization findings (first module packages)

> **Archived historical document.** Current guidance lives in
> [AGENTS.md](../../AGENTS.md), [docs/architecture.md](../architecture.md)
> and [docs/module-authoring.md](../module-authoring.md). See the
> [history index](README.md). Earlier-stage statements below are superseded.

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

Branch: `feat/modular-packages`

> **Status note (chronological log):** earlier sections record the state when
> each slice landed; later sections and inline **Resolved** markers supersede
> stale "not yet" statements. Current rules and the authoring recipe live in
> [AGENTS.md](../../AGENTS.md#modules-and-boundaries) and
> [module-authoring.md](../module-authoring.md). Wave 2 moved grouped core-admin
> to `packages/modules/<id>/`, app infrastructure to
> `apps/chronos/src/registry/`, Chronos auth helpers to
> `apps/chronos/src/features/auth/`, and the boundary checker to
> `apps/chronos/scripts/`; `apps/chronos/src/{modules,utils}` are gone, and
> references to them below are historical. Wave 3 colocated app-local
> core-admin Iris UI under `module package `./ui/`` (with
> thin `routes/_private/admin/*` file routes), deleted the
> `components/confirm-provider`/`admin/table-header-row`/`util/relative-time`
> pass-through shims in favor of direct `@filcdev/iris-runtime/*` imports, and
> added the `pass-through-reexport` + `stray-utils` boundary guardrails
> (`apps/chronos/scripts/module-shims.json` stays empty, baseline 0/0).
> Resolved since the first sections: single error-map wrapping, explicit
> golden package exports, manifest registry with runtime gating/no cascade,
> kernel auth-hook and preference-field extension points, module env fragments,
> multi-instance-safe module-state cache, boundary ratchet/baseline and shim
> registry, scaffold helper, bug-report UI code-route pilot, `theme` extraction
> (`@filcdev/module-theme`: schema/contract/handlers/wire schemas + admin UI
> code route and nav metadata; locale strings later extracted), and audit coverage
> for `/api/auth/*` and CLI scripts, `@filcdev/module-school` extraction
> (`building`, `classroom`, `classroomType`, `cohort`, `cohortGroup`, `teacher`
> via `./schema` + `./public`; later also owns the `cohort` route key with
> `./contract`/`./router`/`./schemas` and `./locales` presentation, merging
> the former core-admin cohort module; no standalone core-admin cohort), direction-aware
> cross-module FK enforcement (dependent → declared `dependsOn` lower layer
> allowed; upward/sibling/cyclic/unknown rejected; kernel tables always
> allowed), kiosk/news cycle resolution (`news/kiosk-feed.ts` under the `kiosk`
> route key; `news` dependsOn `['kiosk', 'school']`, `kiosk` `dependsOn: []`;
> `announcement_kiosk_mtm` FK preserved), migration `0035` (drops only
> `cohort.timetable_id → timetable` FK, column remains), core-admin grouping
> (`roles`, `users`, `api-keys`, `dashboard`, `module-admin` under
> `apps/chronos/src/modules/core-admin/<id>/`; contracts/wire schemas stay in
> `packages/api`; scanner recursively discovers nested grouped manifests,
> tested), and the Iris `/admin/modules` flags UI as app-local core-admin
> composition (file route, permission `modules:manage`, blocker reasons,
> toggles `modules.update`, locale `featureFlags` + `admin.modules` en/hu; not
> a module-owned code route), with module presentation metadata added across
> all 13 package `./locales` fragments (`modules.<id>.{name,description}`),
> core-admin metadata in Iris locales, a single icon registry in
> `packages/modules/modules/src/ui/module-presentation.ts`, and a redesigned responsive
> card-grid `/admin/modules` page (icon, pretty name, subtle id, description,
> status badges, dependency chips, blockers/errors, search/filter, stats),
> `@filcdev/module-kiosk` extraction (schema,
> contract/schemas from `@filcdev/api`, handlers, `./public`
> `validateKioskIds` + table, `./env`, `./locales`, UI code route
> `/admin/kiosks` + nav/hooks/dialog; no migration/OpenAPI/DB generate
> changes), `@filcdev/navigator-schemas` zod-only package breaking the
> `module-kiosk → navigator-3d → api → module-kiosk` Turbo cycle (later
> consolidated into `@filcdev/module-navigator`; navigator shim removed), and
> shared Iris `Lazy`, `PermissionGuard`, `QueryBoundary`,
> `PageHeader`, `EntityTable` moved to `@filcdev/iris-runtime`. Boundary checker
> accepts `./env` as a standard optional module export; baseline is **31
> entries, 0 stale, no `cross-module-fk` items** (down from 88 after core-admin
> and 84 before kiosk extraction removed stale kiosk/navigator-3d aggregator
> debt; wifi extraction left baseline unchanged). `@filcdev/module-wifi` landed
> end-to-end (contract/schemas/handlers/six-table schema/env/public/locales/UI
> code routes) and `@filcdev/iris-runtime` added navbar-slot, confirm-provider,
> relative-time and table-header-row exports. Navigator consolidation + kiosk
> split landed (`nav-kiosk-ownership` resolved/implemented):
> `@filcdev/module-navigator` (`dependsOn: ['school', 'kiosk']`) owns navigator
> schemas, 3D viewer/editor/kiosk-view (`./ui/viewer`), server tables/handlers/
> contract, 9 Iris admin code routes, locales and kiosk navigator config/screen;
> former `navigator-schemas`/`navigator-3d` packages are deleted. `petrikNews`
> lives under the `navigator` route key with unchanged HTTP path
> `/kiosk/petrik-news`, operationId and tag (OpenAPI regenerated; no schema/
> migration change). Module-kiosk keeps kiosk table/protocol/heartbeat/base
> config + TV/PetrikTV screen/UI/shell/hooks/kinds and exports
> `registerKioskKind`; navigator registers its kind with `moduleId: navigator`
> (disabled navigator rejects navigator config/create/heartbeat with
> `MODULE_DISABLED`, TV keeps working); `apps/kiosk` is a thin TanStack
> route/mount shell over module-owned TV/navigator screens. Full `bun run verify`
>
> - `bun run test` passed (13 e2e; wifi landing pass with no
>   migration/OpenAPI/baseline diff; navigator OpenAPI regenerated). Module
>   `./locales` fragments landed for `bug-report`, `theme`, `kiosk`, `wifi`,
>   `navigator` and `notifications` (`src/locales/{en,hu}.json` + `index.ts`,
>   merged into Iris i18n via `mergeModuleLocales` from
>   `@filcdev/iris-runtime/locales`); other modules still use Iris locale trees
>   (`admin.wifi` + `welcome.wifi*` remain in Iris). Notifications extraction
>   landed as `@filcdev/module-notifications` (10th package, `dependsOn:
['school']`, `routeKeys: ['notifications']`) owning contract/schemas/handlers/
>   public engine+types+preferences+audience+queue+providers+cleanup+locale+
>   strings+unsubscribe+preview registry+init/jobs, schema notification/fcmToken,
>   moved env, explicit `./ui/*` entries with Iris code routes
>   `/settings/notifications` (Private layout), `/admin/dev/notifications` (Admin
>   layout), `/unsubscribe` (Public layout), and locales; `handleUnsubscribe` in
>   module public while app index keeps `/api/notifications/unsubscribe`
>   dispatch/gating/audit. Engine decoupling: `initializeNotificationEngine
(modules)` takes app registry; dispatch gates notifications + owning handler
>   module; `notificationsJobs` runtime Module; previews in news/timetable
>   `_previews.ts` wired in `extensions.ts`; missing provider `VALIDATION`,
>   disabled owner/notifications `MODULE_DISABLED` (UI
>   `devNotifications.moduleDisabled`); timetable audience helpers moved into
>   `timetable/utils`; local `colorSchemeSchema` parity test avoids theme
>   dependency; app-local manifests news `['kiosk','notifications','school']`,
>   timetable `['notifications','school']`, doorlock `['notifications']`; old app
>   notifications module and `apps/chronos/src/utils/notifications` deleted; no
>   OpenAPI/migration change. `settings-dialog-store` moved to
>   `@filcdev/iris-runtime/components/`. **News extraction landed** as
>   `@filcdev/module-news` (11th package, `id: news`, `required: false`,
>   `dependsOn: ['kiosk', 'notifications', 'school']`, `routeKeys: ['news']`)
>   owning contract/schemas from api, handlers, `./public` (`newsNotifications`
>   - `registerNewsNotificationPreviews`), six-table schema (FKs school/kiosk),
>     env delay fragment moved from app, explicit UI entries with code routes
>     `/admin/news/announcements`, `/admin/news/system-messages`, public `/news`,
>     and locales (news/announcements/systemMessages/systemMessagesBanner with
>     parity tests). Old app news module/UI/routes deleted, app shell consumes
>     module nav/UI, routeTree regenerated; modules/index composes
>     `newsNotifications`, extensions registers previews. Kiosk-feed ownership
>     resolved: `kioskContract.news` list/image moved to `newsContract.kioskFeed`
>     with HTTP paths `/kiosk/news`, `/kiosk/news/{id}/image`, operationIds,
>     tags, schemas and auth preserved; RPC path becomes `orpc.news.kioskFeed.*`
>     (kiosk TV hook/consumers updated); kiosk manifest stays `dependsOn: []`;
>     explicit fresh-news checks remain. OpenAPI regenerated (also carried prior
>     branch drift and reordered `/kiosk/news` blocks); no schema/migration change
>     (`db:generate` no changes). Shared infra moved to kernel (`/storage` generic
>     S3 client/env with `storageEnvFragment` registered from `env-config`,
>     `announcementImageKey` local to news; `/values` `diffActivity`/`valuesEqual`
>     - test; avatar/users/timetable/doorlock imports updated) and Iris runtime
>       (`filter-combobox`, `delete-confirm-dialog`, `row-actions`, `table-toolbar`,
>       `cohort`, broad i18n hook; news UI uses runtime orpc types). **Doorlock
>       extraction landed** as `@filcdev/module-doorlock` (12th
>       package, `id: doorlock`, `required: false`, `dependsOn: ['notifications']`,
>       `routeKeys: ['doorlock']`) owning contract from api (single error map),
>       module-local handlers, `./public` socket surface
>       (`DOORLOCK_SOCKET_PATH`, `DeviceSocketData`, `DoorlockSocketPublisher`,
>       `registerDoorlockSocketServer`, `doorlockSocketHandlers`,
>       `upgradeDoorlockSocket`) + `doorlockNotifications` + `doorlockJobs`,
>       `./schema` (5 doorlock tables unchanged), `./schemas` (merged wire
>       schemas), explicit UI entries (hooks/nav/route; pages/dialogs/charts/form
>       schemas/PDF+CSV export/module-local StatCard) and `./locales`
>       (`doorlock`, `doorlockCards`, `doorlockDevices`, `doorlockDashboard`,
>       `doorlockLogs`, `admin.doorlock`). WebSocket: `device-socket` no longer
>       imports `@/index`; app index dispatches `GET /api/doorlock/ws` to
>       `upgradeDoorlockSocket`, passes `doorlockSocketHandlers` to `Bun.serve`,
>       calls `registerDoorlockSocketServer(server)`; preserved 403 disabled, 401
>       token auth, request-id correlation, audit and ignored messages while
>       disabled; `security.ts` imports `DeviceSocketData` type-only from module
>       public. `doorlockNotifications`/`doorlockJobs` compose as doorlock runtime
>       `Module`; notifications owning module id `doorlock` unchanged. Iris code
>       routes: `/admin/doorlock` (dashboard `/doorlock/`), `/admin/doorlock/devices`,
>       `/cards`, `/admin/doorlock/logs` + self `/cards` under authenticated layout;
>       sidebar `doorlockAdminNav`; navbar `/cards` works via code route; locales
>       merged. Old app doorlock module/`_module`/`_notifications` and old app UI/
>       routes deleted; routeTree regenerated. Shared CSV helpers/tests moved to
>       `@filcdev/kernel/csv` (doorlock + timetable export imports updated); Iris
>       runtime shared components use broad i18n hook. No OpenAPI/migration/shim
>       change. Baseline is **14/14 entries, 0 stale, no `cross-module-fk` items**
>       (down from 18 after doorlock extraction removed 4
>       `module-api-aggregator` entries); the old app-local `news/utils/kiosks.ts`
>       follow-up is obsolete; `module-shims.json` is empty. Full verify + test
>       pass (17 tasks, 13 e2e; doorlock tests 15, chronos isolated 71, iris 51,
>       kernel 45). Remaining navigator/kiosk gaps: shared kiosk falls back to
>       enrollment when navigator disabled (graceful rejection; dedicated disabled
>       message later), admin kind picker still shows navigator when disabled but
>       server rejects `MODULE_DISABLED`, `navigatorAdminOverviewRoute` `/navigator/`
>       preserves trailing slash, navigator timetable classroom-reference guard
>       uses direct SQL until timetable is packaged. Still pending:
>       `userPreferences` cross-domain columns, avatar helper extraction, per-module
>       migrations/boot isolation, missing per-module docs, notifications dependsOn
>       school for teacher-role email defaults (disabling school blocks enabling
>       notifications), no separate manual browser pass beyond build/e2e; the
>       dead `SystemMessagesDialog`/`user-card-list.tsx` and domain wildcards
>       were later removed in final cleanup. **Timetable extraction completed
>       (last feature module):**
>       `@filcdev/module-timetable` is the 13th package (`id: timetable`,
>       `required: false`, `dependsOn: ['notifications', 'school']`, `routeKeys:
['timetable']`) owning contract/handlers on a module-local base, `./public`
>       (`timetableJobs`, `timetableNotifications`,
>       `registerTimetableNotificationPreviews`, `registerTimetablePreferences`,
>       `timetableImportStore`, all timetable tables + `timetableSchema`,
>       `findClassroomTimetableReference`, `getActiveTimetableId`,
>       `getTimetableIdForDate`, `cleanupOrphanedCohorts`), `./schema` (14 tables
>       unchanged), `./schemas` (all former api timetable domains +
>       `cohortSelectSchema`; local `classroomRowSchema` removes timetable→navigator
>       schema dep), `./env` delay fragment, explicit UI entries (`hooks`, `nav`,
>       `route`, `group-picker` plus components/admin dialogs/export/import/form
>       schemas/PDF/secondary/public/substitutions views, `use-timetable-view`,
>       `useServerNow`, pinch zoom/helpers), admin code routes
>       `/admin/timetable/{manage,substitutions,moved-lessons,teachers}` + `/import`
>       redirect under Admin layout and public `/` + `/subs` under Public layout,
>       and locales (`timetable`, `substitution`, `movedLesson`, `teachers`,
>       `export`, `schedule`, `substitutions`, `PageTitles.timetable`/
>       `substitutions`, `admin.timetable` with parity test). Old app timetable
>       module/UI/routes deleted, routeTree regenerated; Iris sidebar/navbar/
>       settings/welcome consume module nav/hooks/group-picker; `global.css` adds
>       `@source '../../../packages/modules/timetable/src/ui'` for subject-color/chip
>       utilities. Shared moves: `timetable-import-store` + `teacher-email` into
>       module; app `utils/collections.ts` deleted (`toDateOnlyString`/`distinctIds`
>       in package utils); seed/reset/dashboard/navigator/scripts import via module
>       public/schema; navigator dependsOn `['school', 'kiosk', 'timetable']` and its
>       classroom guard calls `findClassroomTimetableReference` (direct SQL gap
>       closed). OpenAPI regenerated (large diff mostly prior branch drift;
>       paths/tags/operationIds preserved; `openapi:check` passes with known
>       `deleteNewsAnnouncementsByIdImage` divergence); `db:generate` no schema
>       changes. Baseline **14 → 6 → 0/0 entries, 0 stale after final cleanup**.
>       Final cleanup: `@filcdev/kernel/auth/avatar` now holds `AVATAR_EXTENSIONS`,
>       `MAX_AVATAR_BYTES`, `AVATAR_URL_PREFIX`, `avatarUrl` (used by
>       core-admin/users/avatar, Chronos avatars and Iris profile-pane; API
>       users domain keeps wire schemas only); `@filcdev/api` exposes explicit
>       domain exports (`admin-api-keys`, `dashboard`, `modules`, `roles`,
>       `users`) and `@filcdev/ui` explicit component/hook/lib+CSS exports, with
>       boundary tests covering explicit vs wildcard and real-repo completeness;
>       dead `SystemMessagesDialog`, `user-card-list.tsx` and the empty
>       notifications UI test directory are removed, and
>       `apps/chronos/src/modules` holds only core-admin plus shared app
>       infrastructure. Tests: package 46 pass/9 files; full verify + test pass
>       (18 tasks incl. 13 e2e; chronos isolated 71, iris 18, notifications 93,
>       navigator 6). No app-local feature modules remain except grouped
>       core-admin (`roles`/`users`/`api-keys`/`dashboard`/`module-admin`; `cohort` later merged into school).

## What moved

- `packages/rpc` (`@filcdev/api/client`) — historic move; in Wave 1 these contract primitives were folded into `packages/kernel/src/contracts/*` (`@filcdev/kernel/contracts/{errors,list,route,permissions}`) and `packages/rpc` was deleted. Shared contract primitives pulled out of
  `@filcdev/api` so module packages can build contracts without depending on the
  composed API package: `filcRoute`, `listResponse`/`paginationSchema`,
  `apiErrors`, and `permissions`.
- `packages/kernel` (`@filcdev/kernel`) — runtime shared by modules:
  env, logger, http error helpers, time-zone helpers, the Drizzle client and
  core identity tables, the `ChronosContext` type, RBAC (`authorization.ts`),
  and the oRPC auth guards (`requireAuthentication`, `requireAuthorization`).
- `packages/modules/health` (later also folded in the former `ping` module),
  `packages/modules/bug-report` — the first module packages. Each exports
  `./contract`, `./manifest`, `./router`; `bug-report` also exports its wire
  schemas (`./schemas`) and Drizzle table (`./schema`).
- Iris's `bug-report-dialog.tsx` imports the wire schema from
  `@filcdev/module-bug-report/schemas`; all other bug-report UI is still in
  Iris.

`bun run verify` and `bun run test` pass, including the OpenAPI check (the
contract shape is unchanged, so no document or migration diff).

## Issues / decisions found during the first modules

1. **Workspace glob.** Root `workspaces.packages` only had `packages/*` and
   `apps/*`; `packages/modules/*` had to be added or `bun install` fails to
   resolve `@filcdev/module-*`. Turbo also warns until the new packages are in
   the lockfile.
2. **`@filcdev/api` cannot both own primitives and compose module contracts.**
   Modules need `filcRoute`, `listResponse`, `apiErrors` and permission
   constants, while the API package needs module contracts for `appContract` and
   the typed client. Importing module contracts from `@filcdev/api` while
   modules imported `@filcdev/api/*` would be a workspace cycle. The primitives
   now live in `@filcdev/kernel/contracts/*`; `@filcdev/api` stays the composition/client
   package for now. As more modules move, `@filcdev/api` will depend on every
   module contract package — consider moving composition into a dedicated
   package (or keep it as the deliberate composition package) and tightening its
   wildcard exports.
3. **Module contracts must install the error map themselves.** A module handler
   built with `implement(fragmentContract)` does not type-check against the app
   base router (`oc.errors(apiErrors).router(...)`) unless the module contract
   also calls `oc.errors(apiErrors).router(...)`; otherwise the handler
   procedure is missing the `MergedErrorMap` and `base.router({...})` rejects
   it. Modules now wrap their contract with `oc.errors(apiErrors)`, which the
   root contract also wraps. It works, but the error map is currently applied
   twice on the root; clean this up once all contracts move.
   **Resolved:** every contract (module and app-local) installs
   `oc.errors(apiErrors).router(...)` once at its definition and `appContract`
   only mounts them with `oc.router({...})`; no double wrapping remains.
4. **Server session type and `ChronosContext` drifted.** better-auth's inferred
   session user in `apps/chronos/src/utils/authentication.ts` has optional
   custom fields, while `@filcdev/kernel/auth`'s `AuthUser` has them required. Kernel's
   `ChronosContext` cannot import the app's auth instance, so it uses `AuthUser`
   and `apps/chronos/src/middleware/auth.ts` casts the user once in
   `resolveCaller`. Tighten the server auth option typing or derive the context
   type from the shared package instead of keeping the cast.
5. **Auth guards are reusable; auth config is not yet.** Guards only needed
   context + RBAC, so they moved to kernel. `authentication.ts` still imports
   module tables (`teacher`, `wifiUser`, `userPreferences`) for better-auth
   hooks and the user-create hook — it cannot move to kernel until those become
   module registrations or the tables move to core. Modules can be extracted if
   they only use the guards.
   **Resolved:** `@filcdev/kernel/auth-hooks` is the lifecycle hook registry and
   `@filcdev/kernel/preferences` + `preferences-store` own the preference table
   and field registry. Module hooks/fields register in
   `apps/chronos/src/modules/auth-hooks.ts` and `preferences.ts`, composed by
   `registerModuleExtensions()` before auth serves requests; `authentication.ts`
   stays free of module tables.
6. **Kernel's Drizzle client has no module tables in its schema map.** `db` is
   built with the core tables only. Normal `db.select`/`join` against module
   tables works (no code currently uses `db.query`), but a future relational
   `db.query.*` query in a module will need module schemas registered at
   composition time. Also `apps/chronos/src/modules/schemas.ts` is now dead for
   the moved tables and the app rename script/config still lives in `apps/chronos`.
   **Partially resolved:** `drizzle.config.ts` globs
   `packages/modules/*/src/server/schema.ts` and `modules/schemas.ts` holds the
   runtime schema map, but `db` is still constructed with `coreSchema` only, so
   relational `db.query` on module tables remains unwired until `moduleSchemas`
   is passed to the Drizzle instance.
7. **Migrations are still global.** `drizzle.config.ts` now points at
   `packages/kernel/src/database/schema/*.ts` and
   `packages/modules/*/src/server/schema.ts` in addition to app module schemas;
   the migration journal is still one stream in `apps/chronos`. Per-module
   migrations/failed-boot isolation are not implemented yet.
8. **Test module mocks use app aliases.** Tests mock `@/database` and
   `@/utils/environment`; after imports moved they must mock
   `@filcdev/kernel/db` and `@filcdev/kernel/env` (updated for the existing
   notification tests). New modules should mock package specifiers.
9. **Manifests are not yet wired into a registry.** Each module has a
   `manifest.ts` (`id`, `required`), but `apps/chronos/src/router.ts` and
   `packages/api/src/contract/index.ts` still import modules explicitly. No
   runtime toggle/state table or dependency enforcement exists yet — this was
   the package-boundary slice first.
   **Resolved:** manifests now carry exactly `id`, `required`, `dependsOn`,
   `routeKeys`; `modules/manifests.ts` is the single list, the registry is
   validated, `module_state` persists toggles with no dependency cascade and
   `MODULE_DISABLED` gating, and the multi-instance read-through cache is in
   place. Contract/router literals still import modules explicitly by design
   for compile-time completeness.
10. **UI is not split yet.** There is no `@filcdev/iris-runtime` or `./ui`
    export; Iris still owns routes/hooks/components/locales for these modules.
    The single-package approach works for the server/contract side so far; next
    step is extracting one UI module and deciding thin route files vs code
    routes.
    **Partially resolved:** `@filcdev/iris-runtime` exists and the bug-report,
    theme and kiosk UIs moved to `@filcdev/module-{bug-report,theme,kiosk}/ui/*`
    with code-based `IrisModuleRouteFactory`s mounted by `mountModuleRoutes` in
    `apps/iris/src/router.tsx` (theme admin page/schedule UI, kiosk
    `/admin/kiosks` + nav/hooks/dialog; bug-report nav metadata and lazy dialog
    exports). These three modules also export `./locales`
    (`src/locales/{en,hu}.json` + `index.ts`) merged into Iris i18n via
    `mergeModuleLocales` from `@filcdev/iris-runtime/locales`; other modules
    still use Iris locale trees and still have their UI in Iris. Shared Iris
    `Lazy`, `PermissionGuard`, `QueryBoundary`, `PageHeader`, `EntityTable` now
    live in `@filcdev/iris-runtime/components/*`.
11. **Wildcard exports on `@filcdev/api` remain.** Modules now have explicit
    subpath exports, but `@filcdev/api` still exposes `./*`; tighten it once
    its remaining contracts move.
    **Resolved:** `./*` and `./contract/*` wildcards were removed, and final
    cleanup replaced the remaining domain wildcards with explicit `./domains/
<domain>` exports; `./client` and `./contract` remain.

## Audit logging by design

Implemented in this slice:

- **Kernel audit port, separate from telemetry.** `@filcdev/kernel/audit`
  owns the audit event/context types (`AuditEvent`, `AuditOutcome`,
  `AuditActorType`, `AuditContext`), the `AuditSink` port and registration
  (`registerAuditSink`), the request `AsyncLocalStorage` (`withAuditContext`,
  `getAuditContext`, `markAuditRecorded`, `wasAuditRecorded`), metadata
  redaction (`sanitizeAuditMetadata`), low-level `recordAuditEvent` and the
  backwards-compatible `recordActivity(context, {...}, tx?)`.
  `@filcdev/module-activity-log` is now only the persistence/wire/query
  implementation: `record.ts` registers a Drizzle sink at import time, so
  other modules import `recordActivity` from `@filcdev/kernel/audit` instead of
  depending on the activity-log package. Structured request logs stay for every
  request/read; `activity_log` is the durable mutation audit trail.
- **Audit model.** `activity_log` now carries `outcome`
  (`success`/`failure`/`denied`), `actor_type` (`user`/`system`/`device`/
  `service`), `request_id`, and `source` alongside the existing action,
  entity, actor, IP, user-agent and metadata fields, with indexes on the new
  filter columns. The migration `0033_audit_context.sql` was generated by
  Drizzle Kit (not hand-edited). Metadata is recursively sanitized: sensitive
  keys (`token`, `secret`, `password`, `apiKey`, `cardData`, `cardUid`,
  `authorization`, `cookie`, `session`, etc.), raw bodies/files and binary
  values are redacted; automatic rows never store input/output bodies, and
  failure rows store only a safe `{ code, name, status }` error summary, never
  the raw error message.
- **Query/API/UI.** The wire row schema exposes the new fields and query
  filters accept `outcome`, `actorType`, `source`, and `requestId` while all
  existing filters keep working. Iris displays outcome/source/actor type,
  supports filtering by outcome, and shows the request id in the metadata
  details. `apps/chronos/openapi/chronos-openapi.json` was regenerated.
- **Automatic oRPC middleware.** `auditLog` wraps the whole router before
  `rateLimit` so rate-limited, auth-denied, validation and thrown-handler
  mutations are audited too. It derives `outcome` (`401`/`403`/`UNAUTHORIZED`/
  `FORBIDDEN` → `denied`, other throws → `failure`), `source` from the first
  procedure segment, and records actor/request/IP/user-agent from the request
  context. Handlers that call `recordActivity` explicitly still mark the
  request through the kernel ALS and keep their richer domain row without a
  generic success duplicate.
- **Non-oRPC mutation paths.** Every cron job is wrapped in a system-actor
  audit context and emits `cron_job` `run` rows with `success`/`failure`
  outcome and duration. The aegis WebSocket audits connection attempts
  (denied/success) and card reads as `device` actor events using the handshake
  request id as correlation (card uid is never written to `activity_log`). The
  HTML unsubscribe form (`POST /api/notifications/unsubscribe`) records
  `success`, `failure` (malformed) and `denied` (invalid token) with request id,
  client IP and user agent, without storing the token.

Focused tests live in `packages/modules/activity-log/src/audit.test.ts` and
cover outcome/error/source derivation, secret/metadata redaction, the kernel
audit port/context, and automatic middleware success/failure/denied/explicit
record behavior. `bun fmt`, `bun run verify` and `bun run test` (including the
13 e2e tests) pass.

Bugs / gotchas found while implementing:

- `apps/chronos/drizzle.config.ts` was missing the
  `packages/modules/*/src/server/schema.ts` glob, so the next migration would
  have dropped the moved module tables (including `activity_log`). Added it.
- `apps/chronos/src/router.ts` had `use(rateLimit).use(auditLog)`, meaning
  rate-limited mutations never reached the audit middleware. Reordered to
  `use(auditLog).use(rateLimit)`.
- `updateCard` in `apps/chronos/src/modules/doorlock/cards.ts` only records an
  audit row when the diff is non-empty; the automatic middleware fallback
  therefore still records no-op updates as generic `update` rows. That is
  intentional double-safe behavior (manual record marks the request only when
  it actually writes), but means a no-op card update has a generic row.
- `UpgradeDeviceSocket` now takes the handshake request id; the WebSocket
  message path has no per-message HTTP request id, so card-read audit rows on
  one connection share the handshake id. If per-message correlation is needed,
  mint an id per message or add a device protocol sequence id.

Remaining gaps (updated by the audit hardening pass):

- **Resolved:** `/api/auth/*` mutations are audited through the auth mutation
  adapter (`apps/chronos/src/utils/auth-audit.ts`), and CLI scripts
  (seed/reset/import-navigator) emit system-actor `recordAuditEvent` rows.
- **Resolved (commit edge):** `withAuditCommit` delays the explicit-record
  marker until the wrapped transaction commits; future callers recording via
  `recordActivity(..., tx)` must wrap their transaction in `withAuditCommit`.
- Remaining: pre-session `/api/auth/*` events use an anonymous `service` actor
  until better-auth hooks can enrich the actor; CLI audit calls lack automated
  integration tests; `activity_log` writes remain best-effort with no
  retry/outbox or retention job (unlike the separate door-lock `audit_log`
  cleanup).
- Auto-derived oRPC actions remain HTTP-verb based (`create`/`update`/`delete`);
  domain verbs such as `import` or `cohort_reselection` still rely on explicit
  `recordActivity` calls. Anonymous mutations are recorded with
  `actorType: 'service'` and no actor id.
- Middleware typing still needs the generic `TOutput` function shape to be
  assignable from the root `base.use(...)`; keep `MiddlewareOptions`/
  `MiddlewareResult` from `@orpc/server` when adding future global middlewares.

## Module registry, runtime flags and gating

Implemented on the same branch, building on the audit/activity-log work:

- **Manifests and validated registry.** `@filcdev/kernel/module` owns the
  `ModuleManifest` model (`id`, `required`, `dependsOn`, `routeKeys`) and pure
  validation (`validateModuleManifests`): unique ids, each router/contract key
  owned by exactly one module, known dependencies, and acyclic dependency
  graphs. Extracted packages export manifests with `routeKeys` and `dependsOn`;
  app-local modules have pure `_manifest.ts` files; `modules/manifests.ts` is
  the one manifest list and `modules/index.ts` merges it with runtime `jobs` /
  `notifications`. `src/router.ts` still keeps the static typed `base.router`
  literal, now with a `modules` router key for the admin API.
- **Module count.** The original 17 router keys are all covered, and the new
  admin API adds an 18th `modules` router key/module (`module-admin`,
  `required: true`). After `ping` folded into `health`, 17 module packages remain
  and `health` owns both its `health` and `ping` route keys. Required/core set
  is currently `activity-log`, `health` (including ping), `roles`, `users`,
  `modules`; other modules are optional. Dependency
  rules: `cohort`/`dashboard`/`navigator` → `timetable`, `news` → `timetable`,
  `kiosk` → `news`, `notifications` → `news`, `timetable`; the extracted
  packages currently have no inter-module dependencies (matching their
  package.json files).
- **Boundary check in verify.** `apps/chronos/scripts/check-modules.ts`
  (exposed as `bun --cwd apps/chronos run modules:check`) runs the manifest
  validation against `Object.keys(appContract)`, and for every extracted
  package checks that `dependsOn` equals the package's `@filcdev/module-*`
  dependencies and that the manifest's package name matches. Root
  `bun run verify` now runs it after lint. The same check is covered by
  `apps/chronos/src/modules/registry.test.ts`.
- **Persistence and migration.** `module_state` (`module_id` pk, `enabled`,
  `updated_at`, `updated_by` FK to `user` with `on delete set null`) lives in
  kernel's core schema and is included in `coreSchema`. Migration
  `0034_dazzling_clint_barton.sql` was generated by Drizzle Kit. Absent rows
  mean enabled; required modules ignore stored false values and cannot be
  disabled. `initializeModuleRuntime()` loads rows after `prepareDb()` in
  `src/index.ts`; toggles write the changed rows in one transaction before
  updating the in-memory effective-state cache. `CHRONOS_WIFI_ENABLED=false`
  remains a hard deployment kill switch: wifi is unavailable, forced off and
  non-togglable regardless of stored state.
- **Gating.** `MODULE_DISABLED` was added to the shared error map (403, data
  `{ moduleId }`); `@filcdev/kernel/http` has a `moduleDisabled` helper. Global
  oRPC middleware `moduleGate` maps the first procedure segment to its module
  and rejects disabled modules with `MODULE_DISABLED`. `POST
/api/notifications/unsubscribe` returns 403 when the notifications module is
  disabled, and the door-lock WebSocket rejects new connections (audited
  `module_disabled`) and ignores messages when doorlock is disabled. Cron jobs
  check module state on every tick (`utils/cron-job.ts`), and notification
  handlers are gated at dispatch/fire time by both the notifications module and
  the module that declared the handler (`registerHandler(handler, moduleId)`).
  Toggling takes effect without a restart for all of these.
- **Admin API.** New contract `modules.list` (`GET /modules`) and
  `modules.update` (`PATCH /modules/{id}`) with permission `modules:manage`;
  states expose `id`, `enabled`, `required`, `dependsOn`, `dependents`,
  `available`, `togglable`. There is no dependency cascade: enabling is refused
  with `CONFLICT` listing every disabled dependency, disabling is refused while
  enabled dependents exist, and required modules stay locked on. OpenAPI was
  regenerated (`openapi/chronos-openapi.json`).
- **Tests.** Added focused tests:
  `packages/kernel/src/module.test.ts` (validation errors, dependency
  resolution/auto-enable/disable blocking, required and unavailable locks),
  `apps/chronos/src/modules/registry.test.ts` (real registry/boundary checks),
  `apps/chronos/src/modules/gating.test.ts` (`moduleGate` rejection and cron
  callback gating), and notification gating cases in
  `apps/chronos/src/utils/notifications/engine.test.ts`. Targeted checks passed
  in this worktree: kernel `bun test` (9 pass), chronos isolated tests
  (162 pass across 17 files), package typechecks (kernel/rpc/api/chronos and
  all extracted module packages), `modules:check`, `openapi:check`, chronos
  build, and targeted oxlint/fmt. These were run directly rather than
  repo-wide `bun fmt`/`bun run verify`/`bun run test` because the Iris UI child
  is editing `apps/iris`, `packages/iris-runtime` and the bug-report UI
  concurrently.

### Remaining gaps / notes

- **Resolved:** the Iris `/admin/modules` flags UI landed as app-local
  core-admin composition (`routes/_private/admin/modules.tsx`,
  `packages/modules/modules/src/ui/{modules-page,use-modules,module-flags}.ts(x)`, permission `modules:manage`,
  sidebar `admin.modules`, locale `featureFlags` + `admin.modules` en/hu,
  logic tests). It is a file route, not a module-owned code route. Consumers
  may also use the typed `orpc.modules.*` contract or OpenAPI endpoints.
- **Resolved:** module state is no longer a single-process-only cache — the
  database is the source of truth, each replica caches read-through for
  `MODULE_STATE_REFRESH_TTL_MS`, gated surfaces refresh before checking, and a
  local toggle applies immediately after its DB commit. Module migrations are
  still one global Chronos stream, not per-module migrations/failed-boot
  isolation.
- `modules` admin module is marked required to avoid locking out the toggle
  API; roles/users/activity-log/health (including its merged ping routes) are also required. Whether any
  other optional module should be core-locked is a product decision.
- The notification engine gate hardcodes the `notifications` module id in
  addition to each handler's owning module id; extracted module packages that
  later add notification handlers should pass their module id through the
  registry.
- Walkthrough/live-DB toggle behavior was not run in that early slice; after
  the final core-admin/flags landing, full `bun run verify` and `bun run test`
  passed (11 tasks including 13 e2e).

## Module conventions, API layering and env ownership (this pass)

### Feature flags: no dependency cascade

- `configureModules`/`recomputeEffective` now keep each module's own stored
  state (plus `required` locked on and deployment-unavailable forced off);
  dependencies never cascade a dependent off.
- `planModuleToggle(id, true)` is refused with `CONFLICT` if any transitive
  dependency is disabled, and the error message lists every missing dependency.
  It never auto-enables dependencies. `planModuleToggle(id, false)` is refused
  while enabled dependents exist, and required modules stay non-togglable.
- The `modules.update` contract description and generated OpenAPI document were
  updated to match. `packages/kernel/src/module.test.ts` covers canonical
  manifest fields, no-cascade state, missing-dependency rejection with the full
  list, dependent-blocked disable, required lock and unavailable handling.

### API layering and single error-map convention

- `@filcdev/api` remains the composed contract/typed-client package. Its unused
  `./*` and `./contract/*` wildcard exports were removed; final cleanup replaced
  the remaining domain wildcards with explicit exports (`./client` and
  `./contract` remain).
  Apps may import module packages directly for `./ui` and `./schemas`; module
  server code is never imported by frontend apps.
- Error-map wrapping has one convention: every contract installs
  `oc.errors(apiErrors).router(...)` once at its own definition (the four module
  contracts plus every app-local contract in `packages/api/src/contract`).
  `appContract` only mounts them with `oc.router({...})` and no longer applies
  a second identical error map. The OpenAPI document is unchanged apart from
  the module-toggle description.

### Golden module package standard

- Canonical package anatomy under `packages/modules/<id>/src`:
  - required explicit exports: `./contract` (`contract.ts`), `./manifest`
    (`manifest.ts`), `./router` (`router.ts`), `./public` (`public.ts`);
  - optional explicit exports as appropriate: `./schema`
    (`server/schema.ts`), `./schemas` (`schemas.ts`), `./ui` (`ui/index.ts`,
    plus explicit `./ui/<entry>` files), `./locales`; `./migrations` is not
    allowed yet while migrations remain one global stream.
  - no wildcard exports and no legacy `.` root export.
- Every manifest has exactly the same fields: `id`, `required`, `dependsOn`,
  `routeKeys`; `validateModuleManifests` rejects any extra or missing field.
- The first four extracted packages were normalized: `health`, `ping` (later
  folded into `health`) and the backend part of `bug-report` gained explicit `./public`, `activity-log`
  exposes `./public` (re-exporting `auditLog` and `recordActivity`) and no
  longer exports `.` or `./middleware`, and duplicate status constants were
  removed from the bug-report Drizzle schema file. Bug-report UI files owned by
  the concurrent Iris child were left untouched at that time. `theme` later
  landed as the fifth package following the same golden anatomy plus `./ui`
  explicit entries (admin code route, nav metadata, hooks, catalog/dialog/panel
  components); its locale strings remain in Iris.

### Module-owned env fragments composed by kernel

- `@filcdev/kernel/env` now exports `defineEnvFragment`, `configureEnv`,
  `moduleEnv` and `envBoolean`. The core env schema holds only shared/core vars;
  module fragments supply their own zod shapes, the kernel composes and
  validates them together, rejects duplicate keys, and camel-cases the result.
  The core `env` export is a lazy proxy so fragments can be registered before
  the first read; `moduleEnv(fragment)` returns a typed lazy view for one
  module.
- Migrated two module groups as the first consumers:
  - `kiosk`: `CHRONOS_BKK_API_KEY`, `CHRONOS_WEATHER_API_KEY`,
    `CHRONOS_KIOSK_WEATHER_LOCATION` in
    `apps/chronos/src/modules/kiosk/env.ts`;
  - `wifi`: `CHRONOS_WIFI_*`, `CHRONOS_FREERADIUS_*`, `UNIFI_*` in
    `apps/chronos/src/modules/wifi/env.ts` (later moved to
    `@filcdev/module-wifi/env`; kiosk later moved to `@filcdev/module-kiosk/env`).
    `apps/chronos/src/env-config.ts` calls `configureEnv([...])` as the first
    side-effect import of the server entrypoint.
    Auth/Entra config, notification/provider config and user preferences were not
    touched.
- Tests: `packages/kernel/src/env.test.ts` covers fragment composition,
  camel-casing, defaults and duplicate-key rejection.

### Compatibility shims and boundary checks

- Removed the `requireAuthentication`/`requireAuthorization` re-export from
  `apps/chronos/src/middleware/auth.ts`; every app module now imports guards
  from `@filcdev/kernel/guards` (and the notifications test mocks that package).
  Removed the unused `apps/chronos/src/database/index.ts` `prepareDb`
  re-export shim.
- `apps/chronos/src/modules/boundaries.ts` (`bun --cwd apps/chronos run
modules:check`, part of root `verify`) now checks:
  - canonical manifest fields and registry/route-key coverage;
  - golden explicit module package exports/required files, package metadata and
    no wildcard/legacy exports;
  - no module dependency on `@filcdev/api`, no `@/` or `apps/` imports in
    modules/packages, no private `/src/` imports, and no server-side UI imports
    in modules;
  - cross-module imports only via another module's `./public` with a declared
    `dependsOn`/package dependency;
  - kernel stays free of module/app/@filcdev/api dependencies/imports;
  - `@filcdev/api` has no `./*` wildcard export;
  - every `packages/modules/*` directory is registered in `extractedModulePackages`;
  - frontend trees (`apps/iris/src`, `apps/kiosk/src`, `packages/iris-runtime/src`)
    only import module `./ui`, `./schemas` or `./locales`, never server exports.

### Remaining gaps after this pass

- **Updated:** all feature modules are package modules — `health` (now also
  owning `ping`), `bug-report`, `activity-log`, `doorlock`, `kiosk`, `navigator`,
  `news`, `notifications`, `school`, `theme`, `timetable` and `wifi` (17 packages
  now including `api-keys`, `dashboard`, `modules`, `roles`, `users`; school owns
  `routeKeys: ['cohort']` + school tables). No app-local modules remain
  (`roles`, `users`, `api-keys`, `dashboard`, `module-admin`). `bug-report`, `theme`,
  `kiosk`, `wifi`, `navigator`, `notifications`, `news`, `doorlock` and
  `timetable` also own their UI in `./ui` (admin/self/settings/public code
  routes + nav metadata) and their locale fragments in `./locales`
  (`src/locales/{en,hu}.json` + `index.ts`, merged via `mergeModuleLocales`
  from `@filcdev/iris-runtime/locales`); only core-admin UI keys and
  `admin.wifi`/`welcome.wifi*` remain in Iris. Per-module docs remain missing
  (architecture refreshed).
- **Resolved further:** env fragments now cover kiosk, news, notifications,
  timetable and wifi plus shared storage (`utils/storage/env.ts`), all
  registered in `apps/chronos/src/env-config.ts`. Only truly shared/core env
  (auth/Entra, logging, database, rate limit, Sentry, etc.) remains in kernel
  core env.
- Per-module migrations are deferred (single global stream kept). School table
  ownership landed as `@filcdev/module-school` owning school structure and
  people (`building`, `classroom`, `classroomType`, `cohort`, `cohortGroup`,
  `teacher`) via `./schema` + `./public`; timetable reads them via public
  services. Cross-module FKs are direction-aware and enforced (dependent →
  declared `dependsOn` lower layer allowed; upward/sibling/cyclic/unknown
  rejected; kernel tables always allowed). Kiosk/news cycle resolved via
  `news/kiosk-feed.ts` with `news` dependsOn `['kiosk', 'school']`, `kiosk`
  dependsOn `[]`, and the `announcement_kiosk_mtm` FK preserved.
  `userPreferences` cross-domain columns remain open.
- **Final cleanup resolved the last debt:** boundary baseline is **0/0
  entries, 0 stale** with no scanner exceptions. `@filcdev/kernel/auth/avatar` holds
  `AVATAR_EXTENSIONS`, `MAX_AVATAR_BYTES`, `AVATAR_URL_PREFIX` and `avatarUrl`
  (core-admin/users/avatar, Chronos avatars and Iris profile-pane updated;
  `@filcdev/module-users/schemas` keeps wire schemas only); `@filcdev/api`
  exposes only `./contract` + `./client` (Wave 4) and `@filcdev/ui` exposes every component/hook/
  lib file plus three CSS exports explicitly. Boundary tests assert explicit vs
  wildcard workspace exports plus real-repo coverage. Dead
  `SystemMessagesDialog`, `user-card-list.tsx` and the empty notifications UI
  test directory are removed; `module-shims.json` remains `{"shims": []}`;
  `apps/chronos/src/modules` contains only core-admin plus shared app
  infrastructure.
- Validation in this pass was targeted (kernel tests/typecheck, API and RPC
  typechecks, all four module package typechecks and activity-log tests,
  modules:check, OpenAPI generate/check, chronos isolated tests/typecheck/build)
  because the Iris UI child is editing shared trees concurrently; full repo
  `bun run verify` / `bun run test` still need a clean pass after both children
  finish.

## Boundary ratchet, shims and extraction scaffold (platform pass)

Implemented on `feat/modular-packages` without moving another module and without
touching the concurrent audit/admin or preferences/auth-hook work.

### Boundary ratchet and baseline

`bun --cwd apps/chronos run modules:check` (still in root `bun run verify`) now
runs the manifest check plus an import/schema/package scanner in
`apps/chronos/src/modules/boundary-scanner.ts` and `boundaries.ts`. It checks:

- no `@/` or `apps/` aliases inside packages, no private `/src/` or escaping
  relative imports, and no kernel → module imports/dependencies;
- module packages may import another module only through declared
  `dependsOn` + `package.json` `@filcdev/module-*` dependencies and only via
  that module's `./public`; no self-package subpath imports;
- no module/app-local module direct imports of `@filcdev/api` (and no other
  non-api package imports of the aggregator in new code);
- **Updated (direction-aware):** cross-module FKs are allowed only when
  directed from a dependent module to a module declared in its `dependsOn`
  (lower layer); upward/sibling/cyclic/unknown targets are rejected; kernel
  tables are always allowed. Schema files are leaf-only except lower-layer
  `./schema` imports directly declared in `dependsOn`; `.references()` into a
  permitted lower-layer schema table is allowed, others are flagged;
- no app `@/orpc`/`@/middleware`/server base inside module packages, no
  UI-only imports in server module code and no kernel/server imports in module
  `./ui`; explicit module package exports/anatomy with no wildcards (all
  workspace wildcard exports are ratcheted through the baseline);
- frontend trees (`apps/iris/src`, `apps/kiosk/src`,
  `packages/iris-runtime/src`) may import only module `./ui`, `./schemas` and
  `./locales`.

Existing legacy debt is checked in at
`apps/chronos/scripts/module-boundary-baseline.json`. At the platform pass it
had **111** violations (53 `package-api-aggregator` mostly
`packages/navigator-3d`, 24 `cross-module-private`, 22
`module-api-aggregator`, 6 `wildcard-export`, 3 `cross-module-fk`, 3
`schema-leaf`); after the direction-aware FK change (**106**), school
extraction (**88**), core-admin path refresh (88), kiosk extraction plus stale
kiosk/navigator-3d aggregator debt removal (**84 → 31**), navigator
consolidation removing the navigator classes→timetable private import and
navigator-3d wildcard (**31 → 29**), notifications extraction (**29 → 21**),
news extraction removing 3 `@filcdev/api/domains/news` entries (**21 → 18**),
doorlock extraction removing 4 `module-api-aggregator` entries (**18 → 14**),
timetable extraction (**14 → 6**), and final cleanup (**6 → 0**, fixing
core-admin/users/avatar via `@filcdev/kernel/auth/avatar`, explicit `@filcdev/api`
domain exports and explicit `@filcdev/ui` component/hook/lib+CSS exports with
real-repo coverage tests) it is currently **0/0 entries, 0 stale, with no
`cross-module-fk` items**; `./env` is an accepted optional module export. Any
violation not present in the
baseline fails;
baselined violations pass and the script prints a concise scoreboard of
remaining debt per module and the next unblocking modules. The old
`news/utils/kiosks.ts` private-import follow-up is obsolete now that news is a
package. Regenerate the baseline only for intentional legacy additions with:

```bash
bun --cwd apps/chronos run modules:check -- --update-baseline
```

Decisions applied to the checks and scaffold:

- **Granularity:** small kernel-adjacent admin/view modules (`roles`, `users`,
  `api-keys`, `dashboard`) may stay app-local or share one core
  admin package; per-module manifest/route entries still exist for gating and
  UI. The checker enforces route-key ownership/coverage, not one workspace
  package per route key.
- **Migrations:** one global Chronos migration stream for now. No per-module
  migration folders/journals are created, and `./migrations` is not an allowed
  module package export yet.

### Shim and legacy-path policy

- Temporary re-exports/shims must be registered in
  `apps/chronos/scripts/module-shims.json` with `path`, `owner` and a concrete
  `removalCondition` (and optional `replacement`). The scanner flags shim-like
  paths, `@shim`/`@legacy-shim` comment markers, and re-exports from legacy
  paths (`@/`, `apps/`, legacy `@filcdev/api` domain imports, `@filcdev/module-*`); an
  unregistered candidate or an entry missing owner/removal condition fails
  `modules:check`.
- New uses of legacy paths are forbidden immediately: the baseline is keyed by
  `rule|file|specifier` (no line numbers), so adding a new file or a new legacy
  specifier fails even if an existing legacy import in the same module is
  baselined.
- Current registered shims (both in `apps/iris`, which this pass did not edit):
  1. `apps/iris/src/hooks/navigator.ts` — re-exports `ClassroomRow` from
     `@filcdev/api/domains/navigator/classroom`; owner `platform (Iris UI
extraction)`; remove when navigator schemas move to
     `@filcdev/module-navigator/schemas`.
  2. `apps/iris/src/utils/notification-labels.ts` — re-exports
     `notificationTypeValues` from `@filcdev/api/domains/notifications`; owner
     `platform (Iris UI extraction)`; remove when notification schemas move to
     `@filcdev/module-notifications/schemas`.
- No other shims were found in `apps/chronos/src` or `packages`.

### Extraction scaffold helper

`bun --cwd apps/chronos run scaffold:module -- <id> [--package <dir>]
[--route-key <key>]... [--depends-on <id>]... [--required] [--dry-run]
[--force]` generates the golden package skeleton: private `type: module`
`package.json` with explicit `./contract`, `./manifest`, `./router`, `./public`
exports and `test`/`typecheck` scripts; `tsconfig.json` extending
`@filcdev/tsconfig/node.json`; `manifest.ts`, `contract.ts`, `router.ts`,
`public.ts` and a manifest smoke test. It creates no migrations and does not
assume a route key equals the module id. `--dry-run` was validated against the
repo and the generated skeleton is covered by `validateScaffoldedPackage` in
`apps/chronos/src/modules/boundaries.test.ts`.

### Checks run in this pass

- `bun --cwd apps/chronos run modules:check` — pass, ~0.12s, baseline
  111/111 existing, 0 stale.
- `bun test apps/chronos/src/modules/boundaries.test.ts
apps/chronos/src/modules/registry.test.ts` — 13 pass (ratchet/baseline,
  new violation failure, shim registry validation, frontend import rule,
  scaffold dry-run + skeleton validation).
- `bun --cwd apps/chronos run typecheck` — pass; targeted `bun fmt --check` and
  `bun lint` on touched files — pass.
- Full repo `bun run verify` / `bun run test` were intentionally not run
  because concurrent children are editing backend/UI files; the boundary
  baseline may need a `--update-baseline` refresh only if another child
  intentionally adds legacy debt (stale keys alone are warnings). Current
  authoring rules now live in `AGENTS.md` and `docs/module-authoring.md`.

## School extraction and direction-aware boundaries

Landed after the passes above:

- **`@filcdev/module-school`** started as a library/data module with no RPC
  routes and now owns the `cohort` route key (`id: school`, `required: false`,
  `dependsOn: []`, `routeKeys: ['cohort']`). It owns `building`, `classroom`,
  `classroomType`, `cohort`, `cohortGroup`, `teacher` via `./schema` and
  exports runtime tables + services/`findMissing*` helpers from `./public`,
  plus the cohort list contract/router/wire schema (`./contract`, `./router`,
  `./schemas`) and `./locales` presentation. The former core-admin `cohort`
  module and `packages/api/src/contract/cohort.ts` are removed. Consumers declare `school` in
  `dependsOn`, import runtime school tables from `./public` and schema FK
  imports from `./schema`. The teacher auth hook moved into the school package,
  gated on school, and is registered through Chronos app auth hooks.
- **Migration `0035`** drops only the `cohort.timetable_id → timetable` FK; the
  `cohort.timetable_id` column remains.
- **Direction-aware FK check:** cross-module FKs are allowed only from a
  dependent module to a module declared in its `dependsOn` (lower layer);
  upward/sibling/cyclic/unknown targets are rejected; kernel tables are always
  allowed. The scanner permits lower-layer `./schema` imports when directly
  declared in `dependsOn`. Baseline went 111 → 106 (FK check direction-aware) →
  88 (school extraction), now 0 stale with no `cross-module-fk` entries.
- **Kiosk/news cycle resolved:** kiosk news-feed handlers moved to
  `apps/chronos/src/modules/news/kiosk-feed.ts`, still mounted under the `kiosk`
  route key and explicitly rejecting when `news` is disabled; `news` dependsOn
  `['kiosk', 'school']`, `kiosk` dependsOn `[]`; the `announcement_kiosk_mtm`
  FK is preserved.
- **Remaining follow-ups (later resolved/updated):** the old
  `news/utils/kiosks.ts` private-import item is obsolete now that news is a
  package; notification core and storage helpers moved into
  `@filcdev/module-notifications` and `@filcdev/kernel/{storage,values}`.
  `userPreferences` cross-domain column ownership and per-module docs remain
  pending/missing.

## Core-admin grouping and module flags UI

Landed after the school pass:

- **Core-admin grouping:** `roles`, `users`, `api-keys`, `dashboard` and
  `module-admin` moved under `apps/chronos/src/modules/core-admin/<id>/`
  (`cohort` was later merged into `@filcdev/module-school` as its `cohort`
  route key). Each keeps `_manifest.ts`, `_router.ts` and handlers; their
  contracts and wire schemas stay in `packages/api`.
  `apps/chronos/src/modules/manifests.ts`
  lists them, and the boundary scanner recursively discovers nested grouped
  app-local manifests (covered by a boundary test). Baseline was refreshed at
  **88 entries, 0 stale** with paths updated for relocated `core-admin` debt.
- **Module flags UI:** Iris `/admin/modules` added as **app-local core-admin
  composition** — a normal file route
  (`apps/iris/src/routes/_private/admin/modules.tsx`),
  `packages/modules/modules/src/ui/{modules-page,use-modules,module-flags}.ts(x)`, permission `modules:manage`, sidebar entry
  `admin.modules`, locale namespaces `featureFlags` + `admin.modules` in en/hu.
  It shows module state, dependencies, dependents and blocker reasons
  (required, unavailable, transitive disabled dependencies, enabled dependents),
  toggles via `modules.update` with toasts/invalidation, and has logic tests.
  It is explicitly **not** a module-owned code route.
- `routeTree.gen.ts` was regenerated: stale bug-report/theme file routes
  removed, `/admin/modules` added.
- **Validation:** full `bun run verify` and `bun run test` passed (11 tasks
  including 13 e2e).

## Kiosk extraction, navigator schemas and shared Iris helpers

Landed after the core-admin/flags pass:

- **`@filcdev/module-kiosk`** is the seventh module package (`id: kiosk`,
  `required: false`, `dependsOn: []`, `routeKeys: ['kiosk']`). It owns the
  `kiosk` table, contract/wire schemas moved from `@filcdev/api`, handlers,
  `./public` (`validateKioskIds` + table), its env fragment (`./env`), `./locales`
  and `./ui` (admin `/admin/kiosks` code route + nav/hooks/dialog). News keeps
  kiosk-feed handlers in `news/kiosk-feed.ts` under the `kiosk` route key and
  depends on module-kiosk schema/public; no migration was added, OpenAPI is
  unchanged and `db:generate` reports no changes.
- **`@filcdev/navigator-schemas`** is a zod-only package of navigator wire
  schemas extracted from `@filcdev/api` to break the Turbo cycle
  `module-kiosk → navigator-3d → api → module-kiosk`. `navigator-3d`, the API
  contract, Iris/kiosk/Chronos imports were updated; the obsolete navigator
  shim registry entry was removed (only
  `apps/iris/src/utils/notification-labels.ts` remains).
- **Shared Iris helpers:** `Lazy`, `PermissionGuard`, `QueryBoundary`,
  `PageHeader`, `EntityTable` moved into `@filcdev/iris-runtime/components/*`
  and Iris/module imports updated.
- **Boundary checker/baseline:** `./env` is accepted as a standard optional
  module package export; baseline was refreshed from 84 to **31 entries, 0
  stale**, removing stale kiosk and navigator-3d aggregator debt.
- **Validation:** full `bun run verify` and `bun run test` pass (13 e2e).
- **Remaining follow-ups:** `userPreferences` cross-domain column ownership,
  avatar/UI/locale extraction for remaining modules, and per-module docs.
  (Notification core/storage moved later; the old `news/utils/kiosks.ts`
  private-import follow-up is obsolete after news extraction.)

## Wifi extraction and Iris runtime helpers

Landed after the kiosk pass:

- **`@filcdev/module-wifi`** is the eighth module package (`id: wifi`,
  `required: false`, `dependsOn: []`, `routeKeys: ['wifi']`). It owns
  `./contract` (from `@filcdev/api`), `./schemas` (all wifi domains in one
  file), handlers on a module-local base with `requireWifiEnabled` middleware
  (503 semantics preserved except status), `./public` (`registerWifiAuthHooks`,
  `wifiJobs`, `wifiUser`, `canonicalizeMac`, `cleanUpWifiAuthLogs`,
  `syncSpeedProfiles`), `./schema` (six tables), `./env` (moved from app env.ts;
  consumed by `env-config` + `modules/runtime.ts`), `./ui` (admin
  `/admin/wifi`, `/users`, `/nas`, `/speed-profiles` + self `/wifi` as module
  code routes via `wifiAdminRoutes`/`wifiSelfRoute`; nav `wifiAdminNav` +
  `wifiSelfNavItem`; hooks/dialogs/chart/filters/forms/pages moved), and
  `./locales` (top-level wifi namespaces moved; `admin.wifi` + `welcome.wifi*`
  remain in Iris). `wifiJobs` is composed as the wifi runtime `Module` in
  `modules/index.ts`; the auth hook moved to the module, gated on fresh wifi
  state, registered via app auth hooks; old app wifi module/middleware deleted.
  No migration/OpenAPI/baseline diff (baseline stays 31 entries).
- **Iris runtime additions:** `components/navbar-slot` (provider/consumer so
  module self pages keep the app Navbar), `components/confirm-provider`
  (`ConfirmProvider`/`useConfirm`), `components/relative-time` and
  `components/table-header-row`; Iris app paths re-export them for existing
  callers.
- **Validation:** full `bun run verify` + `bun run test` pass (13 e2e).
- **Navigator consolidation followed:** the queued direction was implemented
  as `@filcdev/module-navigator` with kiosk TV/navigator kind split; see the
  final “Navigator consolidation and kiosk split” section below.

## Navigator consolidation and kiosk split

Landed after the wifi pass:

- **`@filcdev/module-navigator`** is the ninth module package (`id: navigator`,
  `required: false`, `dependsOn: ['school', 'kiosk']`,
  `routeKeys: ['navigator']`). It owns navigator wire schemas (former
  `navigator-schemas`), 3D viewer/editor/kiosk-view under `./ui/viewer` (former
  `navigator-3d`; `bunfig.toml `[lint.overrides]`` browser override updated to
  `packages/modules/navigator/src/ui/viewer/**`), server schema/tables
  (`navigatorCorridor/Lift/Stair/Translation`, FKs to school) and handlers,
  contract from `@filcdev/api`, Iris admin UI (9 `/admin/navigator/*` code
  routes, nav, hooks/components), locales, and kiosk navigator config/screen/
  hooks/components/petrik-news from kiosk/apps/kiosk. `packages/navigator-schemas`
  and `packages/navigator-3d` are deleted and imports updated. The `navigator`
  route key owns `petrikNews` while HTTP/OpenAPI path `/kiosk/petrik-news`,
  operationId and tag are unchanged (OpenAPI regenerated; no schema/migration
  change).
- **Kiosk split:** `@filcdev/module-kiosk` keeps the kiosk table/protocol/
  heartbeat/base config and TV/PetrikTV screen/UI/shell/hooks/kinds (exports
  `./ui/kiosk-screen`, `kiosk-shell`, `kiosk-runtime`, `kiosk-hooks`,
  `kiosk-kinds`, `kiosk-kind-tv`) with no navigator dependency. Server
  extension point `registerKioskKind` in module-kiosk `./public` registers TV
  built-in and navigator via app `extensions.ts` with `moduleId: navigator`;
  a disabled navigator rejects navigator config/create/heartbeat with
  `MODULE_DISABLED` while TV keeps working. Admin kind registry
  `module-kiosk/ui/kiosk-kinds` gets navigator config fields/parser from
  `module-navigator/ui/kiosk-kind` in Iris router. `apps/kiosk` is a thin
  TanStack route/mount shell over module-owned TV and navigator screens via
  `KioskRuntimeProvider`/runtime prop, preserving `/`, `/tv`, `/navigator`
  (route tree regenerated by build; no `iris-runtime` in kiosk runtime paths).
- **Boundary/validation:** baseline **29/29 entries, 0 stale** (removed the
  navigator classes→timetable private import and `navigator-3d` wildcard);
  notification-labels remains the only shim; `nav-kiosk-ownership` is resolved
  as implemented; full `bun run verify` + `bun run test` pass (13 e2e).
- **Remaining gaps:** shared kiosk layout falls back to enrollment when
  navigator is disabled (graceful rejection; dedicated disabled message later);
  admin kind picker still shows navigator when disabled but server rejects with
  `MODULE_DISABLED`; `navigatorAdminOverviewRoute` path `/navigator/` preserves
  trailing slash; navigator timetable classroom-reference guard uses direct SQL
  until timetable is packaged.

## Notifications extraction

Landed after the navigator/kiosk pass:

- **`@filcdev/module-notifications`** is the 10th module package (`id:
notifications`, `required: false`, `dependsOn: ['school']`, `routeKeys:
['notifications']`). It owns `./contract` (from `@filcdev/api`), `./schemas`
  (wire; `colorSchemeSchema` declared locally with a parity test against
  module-theme so no theme dependency), handlers, `./public` (engine/types/
  preferences/audience/queue/providers/cleanup/locale/strings/unsubscribe/
  preview registry/init/jobs), `./schema` (`notification`, `fcmToken`), `./env`
  (moved from app), explicit `./ui/*` entries and `./locales` (notifications,
  unsubscribe, devNotifications, navbar.notifications, notification preference
  keys). Iris pages moved to module code routes: `/settings/notifications`
  under `PrivateLayoutRoute`, `/admin/dev/notifications` under
  `AdminLayoutRoute`, `/unsubscribe` under `PublicLayoutRoute`; bell/dialogs/
  settings pane/reducer/hooks/labels moved, app shell imports module UI,
  sidebar uses `notificationsDevNavItem`, `settings-dialog-store` moved to
  `@filcdev/iris-runtime/components/settings-dialog-store`.
  `handleUnsubscribe` lives in module `./public`; app index keeps
  `/api/notifications/unsubscribe` dispatch/gating/audit. Old app notifications
  module and `apps/chronos/src/utils/notifications` are deleted; no
  OpenAPI/migration change.
- **Engine decoupling:** `initializeNotificationEngine(modules)` takes the app
  registry; dispatch gates notifications + owning handler module;
  `notificationsJobs` composes as runtime `Module` id `notifications`; preview
  registry `registerNotificationPreview`/`resolveNotificationPreview` lives in
  `./public`; news registers `announcement`/`system_message`/`blog_post` in
  `news/_previews.ts` and timetable registers `substitution`/`teacher`/
  `moved_lesson` in `timetable/_previews.ts` (wired in
  `modules/extensions.ts`). Missing provider is `VALIDATION`; disabled
  owner/notifications is `MODULE_DISABLED` (UI maps to
  `devNotifications.moduleDisabled`). Timetable audience helpers moved into
  `timetable/utils` (`lesson-audience`, `substitution-teacher`,
  `teacher-audience`). App-local manifests now: news dependsOn `['kiosk',
'notifications', 'school']`, timetable `['notifications', 'school']`,
  doorlock `['notifications']`; `notifications` depends only on `school`.
- **Boundary/validation:** baseline **21/21 entries, 0 stale** (navigator shim
  removed, notification-labels moved into module; `module-shims.json` is empty);
  full `bun run verify` + `bun run test` pass (13 e2e).
- **Remaining gaps:** `userPreferences` cross-domain columns still open;
  notifications depends on `school` for teacher-role email defaults (disabling
  school blocks enabling notifications); manual browser pass not separately done
  beyond build/e2e.

## News extraction

Landed after the notifications pass:

- **`@filcdev/module-news`** is the 11th module package (`id: news`,
  `required: false`, `dependsOn: ['kiosk', 'notifications', 'school']`,
  `routeKeys: ['news']`). It owns `./contract` and `./schemas` from
  `@filcdev/api`, handlers, `./public` (`newsNotifications` +
  `registerNewsNotificationPreviews`), `./schema` (`announcement`,
  `systemMessage`, `blogPost`, `announcementCohortMtm`,
  `announcementKioskMtm`, `systemMessageCohortMtm`; FKs to school/kiosk),
  `./env` (news notification delay fragment moved from app), explicit UI
  entries (`route`, `nav`, `hooks`, `announcements-dialog`,
  `news-item-dialog`, `news-panel`, `system-message-dialog`,
  `system-message-banner`) and `./locales` (`news`, `announcements`,
  `systemMessages`, `systemMessagesBanner` moved from Iris with parity tests).
  Iris code routes: `/admin/news/announcements`, `/admin/news/system-messages`
  (Admin layout) and public `/news`; old app news module/UI/routes deleted, app
  shell consumes module nav/UI, routeTree regenerated. `modules/index.ts`
  composes `newsNotifications`; `modules/extensions.ts` registers previews.
- **Kiosk-feed ownership resolved:** `kioskContract.news` list/image procedures
  moved to `newsContract.kioskFeed`; HTTP paths `/kiosk/news` and
  `/kiosk/news/{id}/image`, operationIds, tags, schemas and auth preserved; RPC
  path changes `orpc.kiosk.news.*` → `orpc.news.kioskFeed.*` (module-kiosk TV
  hook and consumers updated); kiosk manifest remains `dependsOn: []`; explicit
  fresh-news checks remain. OpenAPI regenerated (codegen diff also carried prior
  branch drift and reordered `/kiosk/news` blocks); no schema/migration change
  (`db:generate` no changes).
- **Shared infra moved:** `@filcdev/kernel/storage` generic S3 client/env
  (`storageEnvFragment` registered from `env-config`; `announcementImageKey`
  local to news); `@filcdev/kernel/values` (`diffActivity`, `valuesEqual` +
  test; avatar/users/timetable/doorlock imports updated); Iris runtime
  `filter-combobox`, `delete-confirm-dialog`, `row-actions`, `table-toolbar`,
  `cohort` and broad i18n hook (news UI uses runtime orpc types for app-local/
  other module endpoints).
- **Boundary/validation:** baseline **18/18 entries, 0 stale** (3
  `@filcdev/api/domains/news` entries removed; `module-shims.json` empty); full
  `bun run verify` + `bun run test` pass (13 e2e).
- **Notes/gaps:** `SystemMessagesDialog` moved to module UI and was later
  deleted as dead code in final cleanup; `userPreferences` cross-domain columns
  still open; notifications depends on `school` for teacher-role email defaults;
  manual browser pass not separately done beyond build/e2e.

## Doorlock extraction

Landed after the news pass:

- **`@filcdev/module-doorlock`** is the 12th module package (`id: doorlock`,
  `required: false`, `dependsOn: ['notifications']`, `routeKeys:
['doorlock']`). It owns `./contract` (from api, single error map), handlers
  on a module-local base, `./public` socket surface (`DOORLOCK_SOCKET_PATH`,
  `DeviceSocketData`, `DoorlockSocketPublisher`, `registerDoorlockSocketServer`,
  `doorlockSocketHandlers`, `upgradeDoorlockSocket`) + `doorlockNotifications`
  - `doorlockJobs`, `./schema` (5 doorlock tables moved unchanged from app),
    `./schemas` (all doorlock wire schemas merged from api domains), explicit UI
    entries (hooks/nav/route; pages/dialogs/charts/form schemas/PDF+CSV export/
    module-local StatCard) and `./locales` (`doorlock`, `doorlockCards`,
    `doorlockDevices`, `doorlockDashboard`, `doorlockLogs`, `admin.doorlock`).
- **WebSocket:** `device-socket` no longer imports `@/index`; app index
  dispatches `GET /api/doorlock/ws` to `upgradeDoorlockSocket`, passes
  `doorlockSocketHandlers` to `Bun.serve` and calls
  `registerDoorlockSocketServer(server)`; preserved 403 disabled, 401 token
  auth, request-id correlation, audit and ignored messages while disabled;
  `apps/chronos/src/utils/security.ts` imports `DeviceSocketData` type-only from
  module public. `doorlockNotifications`/`doorlockJobs` compose as the doorlock
  runtime `Module`; notifications engine/gating owning module id `doorlock`
  unchanged.
- **Iris UI:** code routes `/admin/doorlock` (dashboard path `/doorlock/`),
  `/admin/doorlock/devices`, `/cards`, `/admin/doorlock/logs` and self `/cards`
  under authenticated layout; sidebar uses `doorlockAdminNav`; navbar `/cards`
  works via code route; locales merged. Old app doorlock module/`_module`/
  `_notifications` and old app UI/routes deleted; routeTree regenerated. Iris
  runtime shared components use broad i18n hook to avoid `@filcdev/module-notifications/public` key
  narrowing for package UI.
- **Shared/baseline/validation:** CSV helpers/tests moved to
  `@filcdev/kernel/csv` (doorlock + timetable export imports updated). No
  OpenAPI/migration/shim change; baseline **14/14 entries, 0 stale** (4
  `module-api-aggregator` entries removed); full `bun run verify` + `bun run
test` pass (17 tasks, 13 e2e; doorlock tests 15, chronos isolated 71, iris 51,
  kernel 45).
- **Remaining gaps:** no manual browser pass beyond build/e2e;
  `user-card-list.tsx` moved as module UI and was later deleted in final
  cleanup, and domain wildcards were later replaced with explicit exports.

## Timetable extraction

Landed last, after the doorlock pass:

- **`@filcdev/module-timetable`** is the 13th and final feature module package
  (`id: timetable`, `required: false`, `dependsOn: ['notifications', 'school']`,
  `routeKeys: ['timetable']`). It owns `./contract` (from api), handlers on a
  module-local base, `./public` (`timetableJobs`, `timetableNotifications`,
  `registerTimetableNotificationPreviews`, `registerTimetablePreferences`,
  `timetableImportStore`, all timetable tables + `timetableSchema`,
  `findClassroomTimetableReference`, `getActiveTimetableId`,
  `getTimetableIdForDate`, `cleanupOrphanedCohorts`), `./schema` (14
  timetable-owned tables unchanged), `./schemas` (all former api timetable
  domains + `cohortSelectSchema`; local `classroomRowSchema` removes the
  timetable→navigator schema dependency), `./env` (timetable notification delay
  fragment), explicit UI entries (`hooks`, `nav`, `route`, `group-picker` plus
  all timetable components/admin dialogs/export/import/form schemas/PDF/
  secondary views/public timetable/substitutions views, `use-timetable-view`,
  `useServerNow`, pinch zoom/helpers) and `./locales` (`timetable`,
  `substitution`, `movedLesson`, `teachers`, `export`, `schedule`,
  `substitutions`, `PageTitles.timetable`/`substitutions`, `admin.timetable`
  with a parity test).
- **Iris UI/routes:** admin code routes `/admin/timetable/manage`,
  `/admin/timetable/substitutions`, `/admin/timetable/moved-lessons`,
  `/admin/timetable/teachers` and `/admin/timetable/import` redirect under
  `AdminLayoutRoute`; public code routes `/` and `/subs` under
  `PublicLayoutRoute`; Iris sidebar/navbar/settings/welcome consume module
  nav/hooks/group-picker. Old app timetable module/UI/routes deleted, routeTree
  regenerated; `apps/iris/src/global.css` adds `@source
'../../../packages/modules/timetable/src/ui'` for subject-color/chip
  utilities.
- **Shared moves and dependency closure:** `timetable-import-store` +
  `teacher-email` moved into the module; app `utils/collections.ts` deleted
  (`toDateOnlyString`/`distinctIds` in package utils); notification/audience/
  preview helpers in the package; seed/reset/dashboard/navigator/scripts import
  via module public/schema. `navigator` now `dependsOn: ['school', 'kiosk',
'timetable']`; its classroom guard calls `findClassroomTimetableReference`
  (closing the direct SQL gap) and navigator UI uses the broad
  iris-runtime/i18n hook.
- **OpenAPI/schema/boundary/validation:** OpenAPI regenerated (large diff
  mostly prior branch drift; paths/tags/operationIds preserved; `openapi:check`
  passes with known `deleteNewsAnnouncementsByIdImage` divergence);
  `db:generate` reports no schema changes. Boundary baseline **14 → 6 → 0/0
  entries, 0 stale after final cleanup** (see the Final cleanup section below;
  final cleanup moved avatar runtime constants to `@filcdev/kernel/auth/avatar`, made
  `@filcdev/api` domain and `@filcdev/ui` component/hook/lib+CSS exports
  explicit, and removed dead `SystemMessagesDialog`/`user-card-list.tsx`). No
  no app-local feature modules remain (Wave 4). Tests:
  package timetable 46 pass/9 files; full `bun run verify` + `bun run test` pass
  (18 tasks incl. 13 e2e; chronos isolated 71, iris 18, notifications 93,
  navigator 6).
- **Known gaps:** OpenAPI divergence `deleteNewsAnnouncementsByIdImage`; no
  manual browser pass beyond build/e2e; `userPreferences` cross-domain columns
  still open; navigator/kiosk gaps (enrollment fallback, disabled navigator
  still shown in picker, `/navigator/` trailing slash).

## Final cleanup

Folded into the final docs refresh after timetable extraction:

- **Sidebar module-state fix + cohort→school merge:** module nav metadata
  declares `moduleId`; sidebar/navbar filter module-owned entries through the
  shared module-state query (`useModules`/`useModuleNavFilter`, `staleTime: 0`,
  optimistic cache update + invalidation on `modules.update`, admin-layout
  loader prefetch). `modules.list` requires authentication only;
  `modules.update` stays `modules:manage`. Cohort contract/router/schema moved
  into `@filcdev/module-school` (`routeKeys: ['cohort']`), cohort presentation
  keys removed from Iris locales, school locale/icon cover school + cohort
  management; 17 module ids remain (17 packages; `health` owns both `health` and `ping`). E2E
  `admin-panel` toggles `bug-report` and asserts the sidebar entry disappears
  and reappears without reload. No cohort admin UI route existed in the branch.
- **Boundary baseline 0/0, 0 stale:** the last six entries were fixed with no
  scanner exceptions. `core-admin/users/avatar.ts` no longer imports
  `@filcdev/kernel/auth/avatar`; avatar runtime constants (`AVATAR_EXTENSIONS`,
  `MAX_AVATAR_BYTES`, `AVATAR_URL_PREFIX`, `avatarUrl`) moved to the new
  `@filcdev/kernel/auth/avatar` export, and core-admin/users/avatar.ts,
  `apps/chronos/src/utils/avatars.ts` and Iris `profile-pane.tsx` were updated;
  `@filcdev/module-users/schemas` keeps the user wire schemas. `@filcdev/api`
  replaced `./domains/*` and `./domains/*/*` wildcards with explicit exports for
  existing domains (`admin-api-keys`, `dashboard`, `modules`, `roles`, `users`).
  `@filcdev/ui` replaced `./components/*`, `./hooks/*` and `./lib/*` wildcards
  with explicit exports for every file plus the three CSS exports. Boundary
  tests now assert wildcard vs explicit workspace exports and include a
  real-repo coverage test that `@filcdev/api` domain exports and `@filcdev/ui`
  component/hook/lib exports are explicit and complete.
- **Dead code removed:** `packages/modules/news/src/ui/system-messages-dialog.tsx`
  (plus its `ui/index` export and `./ui/system-messages-dialog` package export),
  `packages/modules/doorlock/src/ui/user-card-list.tsx` (stat-card + shared
  types remain used), and the empty
  `packages/modules/notifications/src/ui/__tests__` directory.
  `module-shims.json` remains `{"shims": []}`. `apps/chronos/src/modules` now
  contains only `core-admin/*` plus shared app infrastructure (`manifests`,
  `runtime`, `index`, `module`, `schemas`, `extensions`, `auth-hooks`,
  `preferences`, boundary scanner/tests), with no empty or stale feature
  directories.
- **Remaining known gaps:** OpenAPI divergence
  `deleteNewsAnnouncementsByIdImage`; no manual browser pass beyond build/e2e;
  `userPreferences` cross-domain column ownership still open; navigator/kiosk
  gaps (enrollment fallback when navigator disabled, disabled navigator still
  shown in admin kind picker, `/navigator/` trailing slash).

## Wave 3: Iris core-admin colocation and guardrails

- **Iris colocation:** app-local core-admin UI moved under
  `module package `./ui/`` — `modules/` (`module-flags.ts`,
  `module-presentation.ts`, `use-modules.ts`, `modules-page.tsx`, tests),
  `activity-log/` (`use-activity-log.ts`, `activity-log-page.tsx`),
  `api-keys/` (`use-admin-api-keys.ts`, `api-keys-table.tsx`,
  `api-keys-page.tsx`), `users/` (`use-admin-users.ts`, `user-dialog.tsx`,
  `users-table.tsx`, `users-page.tsx`), `roles/` (`use-roles.ts`,
  `role-dialog.tsx`, `roles-table.tsx`, `roles-page.tsx`), `dashboard/`
  (`dashboard.tsx`), `shared/` (`stat-card.tsx`, `admin-types.ts` with shared
  `BaseDialogProps` and admin-only `PaginationProps`). Admin file routes under
  `routes/_private/admin/*` are thin wrappers exporting only `Route`, with the
  same route paths/loaders. `module-presentation.test.ts` root path was fixed
  for the deeper location. App shell (`components/admin/sidebar.tsx`,
  `components/navbar.tsx`, `components/settings/*`, `settings-dialog.tsx`,
  `not-found.tsx`, `site-theme-notice.tsx`, `components/util/cookie-popup.tsx`)
  and self-service `components/api-keys/*` + `hooks/api-keys.ts` stayed in
  place; existing `components/settings/api-keys-pane.tsx` remains a thin pane
  wrapper.
- **Shims removed:** `components/admin/table-header-row.tsx`,
  `components/util/relative-time.tsx` and `components/confirm-provider.tsx`
  were deleted; all callers now import `@filcdev/iris-runtime/components/*`
  directly (root shell `ConfirmProvider`/`useConfirm`, admin API-key table,
  self-service API-key card, etc.).
- **Guardrails:** `apps/chronos/scripts/boundary-scanner.ts` adds
  `pass-through-reexport` (pure `export ... from ...` files under
  `apps/{iris,kiosk,chronos}/src` fail unless listed in the empty
  `module-shims.json`; package barrels out of scope) and `stray-utils`
  (`apps/chronos/src/utils` forbidden; `apps/iris/src/utils` and
  `apps/kiosk/src/utils` constrained to the explicit `APP_UTILS_ALLOWLIST` of
  genuine app utilities). `boundaries.ts` wires both into `modules:check`;
  `boundaries.test.ts` covers bad/good fixtures, the registry override and the
  clean real repository. Baseline stays 0/0, 0 stale; shim registry empty.
- **Docs:** `AGENTS.md`, `docs/architecture.md`, `docs/module-authoring.md`,
  this findings/plan/research set and the `iris-data-flow`/`iris-dialog-form`
  skills now document the `legacy core-admin area` layout, direct
  `@filcdev/iris-runtime` imports and the two new guardrail rules.
- **Validation:** `bun fmt`, `modules:check` (0/0, 0 stale), `bun --cwd
apps/iris test` (21 pass), full `bun run verify` and `bun run test` (17 tasks,
  15 e2e) passed; browser screenshots captured at `/tmp/opencode/admin-modules.png`,
  `/tmp/opencode/admin-users.png` and `/tmp/opencode/settings-profile.png`
  (module card grid/filter/toggle, admin users table, settings dialog all
  render; cookie popup overlaps the lower-right corner as before).

- **Wave 4 (landed):** all former core-admin modules are golden packages (`roles`, `users`, `api-keys`, `dashboard`, `modules` with `@filcdev/module-modules` keeping id/route key `modules`); all admin UI/locales/routes are module-owned; `@filcdev/api` only composes contracts/clients; auth folded into `@filcdev/kernel/auth*`; notification/mail i18n folded into `@filcdev/module-notifications`; scanner rejects app-local modules; verify + full tests pass (15 e2e).
