# Modularization plan and module authoring checklists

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

This plan is based on a read-only review of the current working tree:
`AGENTS.md`, `docs/modularization-findings.md`, root configs, `packages/kernel`
(including `src/contracts`), `packages/api`, `packages/modules/*`, `packages/iris-runtime`,
`apps/chronos`, `apps/iris`, `apps/kiosk` and the other packages. It is a
planning document; it does not change code, contracts, migrations or generated
files.

Two children were working in the same working tree while this was written:

- audit logging v2 (`packages/kernel/src/audit.ts`, `activity-log`, Chronos
  callers now importing `@filcdev/kernel/audit`);
- Iris UI split (`packages/iris-runtime`, bug-report UI migration).

Their uncommitted work is visible in the tree. Some items below are therefore
marked **in progress**; the plan treats the agreed target shape, not a frozen
snapshot, as authoritative.

> **Status / resolved decisions:** this is the historical planning document;
> current guidance lives in [AGENTS.md](../../AGENTS.md#modules-and-boundaries) and
> [module-authoring.md](../module-authoring.md). Wave 2 layout: grouped
> core-admin lives in `packages/modules/<id>/`, app
> infrastructure in `apps/chronos/src/registry/`, Chronos auth/avatar helpers
> in `apps/chronos/src/features/auth/`, and the boundary checker in
> `apps/chronos/scripts/`; `apps/chronos/src/{modules,utils}` no longer exist
> (references below are historical). Module presentation metadata is
> now uniform: every package's `./locales` fragment carries
> `modules.<id>.{name,description}` (core-admin metadata in Iris locales), icons
> live in Iris `packages/modules/modules/src/ui/module-presentation.ts`, and `/admin/modules` renders a
> searchable/filterable responsive card grid with icon, pretty name, subtle id,
> description, status badges, dependency chips, blocker/error feedback and
> summary stats. Wave 3: app-local core-admin Iris UI is colocated under
> `module package `./ui/`` (`activity-log`, `api-keys`,
`dashboard`, `modules`, `roles`, `users`, `shared`) with thin
`routes/_private/admin/*` file routes exporting only `Route`;
shared runtime imports go directly to `@filcdev/iris-runtime/*` (no
pass-through re-export shims under `apps/`), and `modules:check` enforces
`pass-through-reexport` + `stray-utils` (`apps/chronos/src/utils` forbidden,
Iris/Kiosk `src/utils` explicit allowlist) with fixtures in
`apps/chronos/scripts/boundaries.test.ts`; baseline stays 0/0 and
`module-shims.json` empty. Decisions adopted since this plan
was written are marked **Resolved** inline below: no dependency cascade with
`CONFLICT` dependency/dependent errors, required locks and `MODULE_DISABLED`;
kernel env fragments; grouped small-admin exception (`roles`, `users`,
`api-keys`, `dashboard`, `module-admin` stay app-local/core admin
with manifests/route keys; `cohort` merged into `@filcdev/module-school` as
its `cohort` route key); one global migration stream; boundary
ratchet/baseline + shim registry + scaffold; kernel auth hooks and preference
field registry; single `oc.errors` wrapping; `@filcdev/api` as
aggregator/client; multi-instance read-through module-state cache; bug-report
UI code-route pilot; audit coverage of `/api/auth/*` and CLI scripts.
Landed ownership/FKs: `@filcdev/module-school` (`id: school`,
`required: false`, `dependsOn: []`, `routeKeys: ['cohort']`) owns `building`,
`classroom`, `classroomType`, `cohort`, `cohortGroup`, `teacher` via
`./schema` and `./public` (tables + services + `findMissing*` helpers), plus
the cohort list contract/router/wire schema (`./contract`, `./router`,
`./schemas`) and `./locales` presentation (student/party data module merged
with its cohort route; no standalone core-admin cohort module). Timetable
keeps timetables/lessons/substitutions/moved-lessons and reads school data
via school's public services. Consumers dependOn school; runtime school
tables import from `./public`, schema FK imports from `./schema`. Cross-module FKs are direction-aware: dependent →
declared `dependsOn` lower layer allowed; upward/sibling/cyclic/unknown
rejected; kernel tables always allowed; scanner permits lower-layer
`./schema` imports when directly declared in `dependsOn`. Kiosk/news cycle is
resolved: kiosk news-feed handlers moved to `news/kiosk-feed.ts` (still under
the `kiosk` route key, rejects when `news` is disabled); `news` dependsOn
`['kiosk', 'school']`, `kiosk` dependsOn `[]`, `announcement_kiosk_mtm` FK
preserved. Teacher auth hook moved into school, gated on school, registered
via app auth hooks. Migration `0035` only drops `cohort.timetable_id →
timetable` FK (column remains). Wifi extraction landed end-to-end:
`@filcdev/module-wifi` owns `./contract` (from api), `./schemas` (all wifi
domains in one file), handlers on module-local base + `requireWifiEnabled`
middleware (503 semantics preserved except status), `./public`
(`registerWifiAuthHooks`, `wifiJobs`, `wifiUser`, `canonicalizeMac`,
`cleanUpWifiAuthLogs`, `syncSpeedProfiles`), `./schema` (six tables), `./env`
(moved from app env.ts; used by `env-config` + `modules/runtime.ts`), `./ui`
(admin `/admin/wifi`, `/users`, `/nas`, `/speed-profiles` + self `/wifi` as
module code routes via `wifiAdminRoutes`/`wifiSelfRoute`; nav `wifiAdminNav` +
`wifiSelfNavItem`; hooks/dialogs/chart/filters/forms/pages), and `./locales`
(top-level wifi namespaces; `admin.wifi` + `welcome.wifi*` remain in Iris).
`wifiJobs` composes as the wifi runtime `Module` in `modules/index.ts`; the
wifi auth hook moved to the module, gated on fresh wifi state, registered via
app auth hooks; old app wifi module/middleware deleted. Full verify + test
pass (13 e2e), no migration/OpenAPI/baseline diff (31 entries). Iris runtime
gained `components/navbar-slot`, `confirm-provider`, `relative-time` and
`table-header-row` (app paths re-export for existing callers).
**Navigator consolidation + kiosk split landed (`nav-kiosk-ownership`
resolved/implemented):** `@filcdev/module-navigator` (`id: navigator`,
`required: false`, `dependsOn: ['school', 'kiosk']`, `routeKeys:
['navigator']`) is one golden package owning navigator wire schemas, 3D
viewer/editor/kiosk-view under `./ui/viewer` (`bunfig.toml `[lint.overrides]`` browser override now
> `packages/modules/navigator/src/ui/viewer/**`), server schema/tables
> (`navigatorCorridor/Lift/Stair/Translation`, FKs to school) and handlers,
> contract from `@filcdev/api`, Iris admin UI (9 `/admin/navigator/*` code
> routes, nav, hooks/components), locales, and kiosk navigator config/screen/
> hooks/components/petrik-news; former `packages/navigator-schemas` and
> `packages/navigator-3d` are deleted. The `navigator` route key now owns
> `petrikNews` while the HTTP/OpenAPI path `/kiosk/petrik-news`, operationId
> and tag are unchanged (OpenAPI regenerated; no schema/migration change).
> `@filcdev/module-kiosk` keeps the kiosk table/protocol/heartbeat/base config
> and TV/PetrikTV screen/UI/shell/hooks/kinds (`./ui/kiosk-screen`, `kiosk-shell`,
> `kiosk-runtime`, `kiosk-hooks`, `kiosk-kinds`, `kiosk-kind-tv`) with no
> navigator dependency; server `registerKioskKind` in module-kiosk `./public`
> (TV built-in, navigator registers via app `extensions.ts` with `moduleId:
navigator`, so disabled navigator rejects navigator config/create/heartbeat
> with `MODULE_DISABLED` while TV keeps working; admin kind registry
> `module-kiosk/ui/kiosk-kinds` gets navigator fields/parser from
> `module-navigator/ui/kiosk-kind` in Iris router). `apps/kiosk` is a thin
> TanStack route/mount shell over module-owned TV and navigator screens
> (`KioskRuntimeProvider`/runtime prop; preserves `/`, `/tv`, `/navigator`; no
> `iris-runtime` in kiosk runtime paths). **Notifications extraction landed**:
> `@filcdev/module-notifications` is the tenth package (`id: notifications`,
> `required: false`, `dependsOn: ['school']`, `routeKeys: ['notifications']`)
> owning contract/schemas (wire; local `colorSchemeSchema` with parity test vs
> module-theme), handlers, `./public` (engine/types/preferences/audience/queue/
> providers/cleanup/locale/strings/unsubscribe/preview registry/init/jobs),
> schema (`notification`, `fcmToken`), env fragment moved from app, explicit
> `./ui/*` entries and `./locales` (notifications/unsubscribe/devNotifications/
> navbar.notifications/preference keys). Iris pages are module code routes:
> `/settings/notifications` under `PrivateLayoutRoute`, `/admin/dev/
notifications` under `AdminLayoutRoute`, `/unsubscribe` under
> `PublicLayoutRoute`; bell/dialogs/settings pane/reducer/hooks/labels moved,
> sidebar uses `notificationsDevNavItem`, `settings-dialog-store` moved to
> `@filcdev/iris-runtime/components/settings-dialog-store`; `handleUnsubscribe`
> is module `./public` while app index keeps `/api/notifications/unsubscribe`
> dispatch/gating/audit. Engine decoupling: `initializeNotificationEngine
(modules)` takes app registry; dispatch gates notifications + owning handler
> module; `notificationsJobs` composes as runtime `Module` id `notifications`;
> preview registry in `./public` with `news/_previews.ts` and
> `timetable/_previews.ts` wired in `modules/extensions.ts`; missing provider
> `VALIDATION`, disabled owner/notifications `MODULE_DISABLED` (UI maps
> `devNotifications.moduleDisabled`). Timetable audience helpers moved to
> `timetable/utils` (`lesson-audience`, `substitution-teacher`,
> `teacher-audience`). App-local manifests: news dependsOn `['kiosk',
'notifications', 'school']`, timetable `['notifications', 'school']`,
> doorlock `['notifications']`. Old app notifications module and
> `apps/chronos/src/utils/notifications` deleted. **News extraction landed**
> as `@filcdev/module-news` (11th package, `id: news`, `required: false`,
> `dependsOn: ['kiosk', 'notifications', 'school']`, `routeKeys: ['news']`):
> owns contract/schemas from api, handlers, `./public` (`newsNotifications` +
> `registerNewsNotificationPreviews`), six-table schema (FKs school/kiosk),
> env delay fragment, explicit UI entries and code routes
> `/admin/news/announcements`, `/admin/news/system-messages`, public `/news`,
> and locales (news/announcements/systemMessages/systemMessagesBanner with
> parity tests). Old app news module/UI/routes deleted, app shell consumes
> module nav/UI, routeTree regenerated; modules/index composes
> `newsNotifications`, extensions registers previews. Kiosk-feed ownership
> resolved: `kioskContract.news` list/image moved to `newsContract.kioskFeed`
> with HTTP paths `/kiosk/news`, `/kiosk/news/{id}/image`, operationIds, tags,
> schemas and auth preserved; RPC path becomes `orpc.news.kioskFeed.*`
> (kiosk TV hook/consumers updated); kiosk manifest stays `dependsOn: []`;
> explicit fresh-news checks remain. OpenAPI regenerated (also carried prior
> branch drift and reordered `/kiosk/news` blocks); no schema/migration change.
> Shared infra: `@filcdev/kernel/storage` (S3 client/env, `storageEnvFragment`
> from `env-config`, `announcementImageKey` local to news),
> `@filcdev/kernel/values` (`diffActivity`, `valuesEqual` + test), Iris runtime
> `filter-combobox`, `delete-confirm-dialog`, `row-actions`, `table-toolbar`,
> `cohort`, broad i18n hook. **Doorlock extraction landed** as
> `@filcdev/module-doorlock` (12th package, `id: doorlock`, `required: false`,
> `dependsOn: ['notifications']`, `routeKeys: ['doorlock']`) owning contract
> (from api, single error map), module-local handlers, `./public` socket
> surface (`DOORLOCK_SOCKET_PATH`, `DeviceSocketData`,
> `DoorlockSocketPublisher`, `registerDoorlockSocketServer`,
> `doorlockSocketHandlers`, `upgradeDoorlockSocket`) + `doorlockNotifications`
>
> - `doorlockJobs`, `./schema` (5 doorlock tables unchanged), `./schemas`
>   (merged doorlock wire schemas), explicit UI entries (hooks/nav/route; pages/
>   dialogs/charts/form schemas/PDF+CSV export/module-local StatCard) and
>   `./locales` (`doorlock`, `doorlockCards`, `doorlockDevices`,
>   `doorlockDashboard`, `doorlockLogs`, `admin.doorlock`). WebSocket:
>   `device-socket` no longer imports `@/index`; app index dispatches
>   `GET /api/doorlock/ws` to `upgradeDoorlockSocket`, passes
>   `doorlockSocketHandlers` to `Bun.serve`, calls
>   `registerDoorlockSocketServer(server)`; preserved 403 disabled, 401 token
>   auth, request-id correlation, audit and ignored messages while disabled;
>   `security.ts` imports `DeviceSocketData` type-only from module public.
>   `doorlockNotifications`/`doorlockJobs` compose as doorlock runtime `Module`;
>   notifications owning module id `doorlock` unchanged. Iris code routes:
>   `/admin/doorlock` (dashboard `/doorlock/`), `/admin/doorlock/devices`,
>   `/cards`, `/admin/doorlock/logs` + self `/cards`; sidebar `doorlockAdminNav`;
>   navbar `/cards` works via code route; locales merged. Old app doorlock module/
>   `_module`/`_notifications` and old app UI/routes deleted; routeTree
>   regenerated. Shared CSV helpers/tests moved to `@filcdev/kernel/csv`
>   (doorlock + timetable export imports updated); Iris runtime shared components
>   use broad i18n hook to avoid `@filcdev/module-notifications/public` key narrowing for package UI.
>   No OpenAPI/migration/shim change. Baseline is **14/14 entries, 0 stale, no
>   `cross-module-fk` entries** (down from 18 after doorlock extraction removed 4
>   `module-api-aggregator` entries; `module-shims.json` is empty). Remaining
>   gaps: `userPreferences` cross-domain columns still open; notifications
>   dependsOn `school` for teacher-role email defaults (disabling school blocks
>   enabling notifications); manual browser pass not separately done beyond
>   build/e2e; `SystemMessagesDialog` moved to module UI and was later deleted in
>   final cleanup; unused `user-card-list.tsx` was later deleted too; domain
>   wildcards were later replaced with explicit exports; shared kiosk layout falls
>   back to enrollment when navigator is disabled (graceful rejection; dedicated
>   disabled message later), admin kind picker still shows navigator when disabled
>   but server rejects with `MODULE_DISABLED`, `navigatorAdminOverviewRoute`
>   `/navigator/` preserves trailing slash, navigator timetable
>   classroom-reference guard uses direct SQL until timetable is packaged.
>   **Timetable extraction completed (last feature module):**
>   `@filcdev/module-timetable` is the 13th package (`id: timetable`, `required:
false`, `dependsOn: ['notifications', 'school']`, `routeKeys:
['timetable']`) owning contract/handlers on a module-local base, `./public`
>   (`timetableJobs`, `timetableNotifications`,
>   `registerTimetableNotificationPreviews`, `registerTimetablePreferences`,
>   `timetableImportStore`, all timetable tables + `timetableSchema`,
>   `findClassroomTimetableReference`, `getActiveTimetableId`,
>   `getTimetableIdForDate`, `cleanupOrphanedCohorts`), `./schema` (14 tables
>   unchanged), `./schemas` (all former api timetable domains +
>   `cohortSelectSchema`; local `classroomRowSchema` removes timetable→navigator
>   schema dep), `./env` delay fragment, explicit UI entries (`hooks`, `nav`,
>   `route`, `group-picker`, components/admin dialogs/export/import/form schemas/
>   PDF/secondary/public/substitutions views, `use-timetable-view`,
>   `useServerNow`, pinch zoom/helpers), admin code routes
>   `/admin/timetable/{manage,substitutions,moved-lessons,teachers}` + `/import`
>   redirect under Admin layout and public `/` + `/subs` under Public layout, and
>   locales (`timetable`, `substitution`, `movedLesson`, `teachers`, `export`,
>   `schedule`, `substitutions`, `PageTitles.timetable`/`substitutions`,
>   `admin.timetable` with parity test). Old app timetable module/UI/routes
>   deleted, routeTree regenerated; Iris sidebar/navbar/settings/welcome consume
>   module nav/hooks/group-picker; `global.css` adds `@source
'../../../packages/modules/timetable/src/ui'` for subject-color/chip
>   utilities. Shared moves: `timetable-import-store` + `teacher-email` into
>   module; app `utils/collections.ts` deleted (`toDateOnlyString`/`distinctIds`
>   in package utils); seed/reset/dashboard/navigator/scripts import via module
>   public/schema; navigator dependsOn `['school', 'kiosk', 'timetable']` and its
>   classroom guard calls `findClassroomTimetableReference` (direct SQL gap
>   closed). OpenAPI regenerated (large diff mostly prior branch drift;
>   paths/tags/operationIds preserved; `openapi:check` passes with known
>   `deleteNewsAnnouncementsByIdImage` divergence); `db:generate` no schema
>   changes. Baseline **14 → 6 → 0/0 entries, 0 stale after final cleanup**.
>   Tests: package 46 pass/9 files; full verify + test pass (18 tasks incl. 13
>   e2e; chronos isolated 71, iris 18, notifications 93, navigator 6). No
>   app-local feature modules remain except grouped core-admin
>   (`roles`/`users`/`api-keys`/`dashboard`/`module-admin`).
>   **Final cleanup folded in:** boundary baseline is **0/0 entries, 0 stale**
>   with no scanner exceptions. `@filcdev/kernel/auth/avatar` now exports
>   `AVATAR_EXTENSIONS`, `MAX_AVATAR_BYTES`, `AVATAR_URL_PREFIX` and `avatarUrl`
>   (used by core-admin/users/avatar, Chronos avatars and Iris profile-pane;
>   `packages/api/src/domains/users.ts` keeps wire schemas only); `@filcdev/api`
>   replaced its domain wildcards with explicit exports for existing domains
>   (`admin-api-keys`, `dashboard`, `modules`, `roles`, `users`); `@filcdev/ui`
>   replaced its component/hook/lib wildcards with explicit exports for every
>   file plus the three CSS exports. Boundary tests assert wildcard vs explicit
>   workspace exports and include a real-repo coverage test that `@filcdev/api`
>   domain exports and `@filcdev/ui` component/hook/lib exports are explicit and
>   complete. Dead code removed: news `system-messages-dialog.tsx` (plus UI/index
>   and package exports), doorlock `user-card-list.tsx`, and the empty
>   notifications UI test directory. `module-shims.json` remains
>   `{"shims": []}`; `apps/chronos/src/modules` now holds only core-admin groups
>   plus shared app infrastructure (`manifests`/`runtime`/`index`/`module`/
>   `schemas`/`extensions`/`auth-hooks`/`preferences`/boundary scanner+tests),
>   with no empty/stale feature directories.
>   Kiosk extraction had landed earlier as `@filcdev/module-kiosk` (schema/
>   contract/schemas/handlers/`validateKioskIds`+table/env/locales/admin UI
>   `/admin/kiosks`); no migration/OpenAPI changes. Shared Iris `Lazy`,
>   `PermissionGuard`, `QueryBoundary`, `PageHeader`, `EntityTable`,
>   navbar-slot/confirm-provider/relative-time/table-header-row are available from
>   `@filcdev/iris-runtime` exports.
>   Core-admin grouping is landed: `roles`, `users`, `api-keys`,
>   `dashboard`, `module-admin` live under
>   `apps/chronos/src/modules/core-admin/<id>/` (each keeps `_manifest.ts`,
>   `_router.ts`, handlers; contracts/wire schemas stay in `packages/api`);
>   manifests.ts lists them and the scanner discovers nested manifests
>   recursively (tested). The Iris module flags UI is landed as app-local
>   core-admin composition: `/admin/modules` file route
>   (`routes/_private/admin/modules.tsx`,
>   `packages/modules/modules/src/ui/{modules-page,use-modules,module-flags}.ts(x)`, permission `modules:manage`, sidebar
>   `admin.modules`, locale `featureFlags` + `admin.modules` en/hu), showing
>   state/dependencies/dependents/blocker reasons and toggling `modules.update`;
>   it is **not** a module-owned code route. routeTree was regenerated (stale
>   bug-report/theme file routes removed, modules added). Full `bun run verify` +
>   `bun run test` passed (11 tasks incl. 13 e2e; latest wifi landing passes full
>   verify + test with 13 e2e). Module `./locales` fragments landed for
>   `bug-report`, `theme`, `kiosk`, `wifi`, `navigator`, `notifications`, `news`
>   and `doorlock` (`src/locales/{en,hu}.json` + `index.ts`, merged via
>   `mergeModuleLocales` from `@filcdev/iris-runtime/locales`); other modules
>   still use Iris locale trees (`admin.wifi` + `welcome.wifi*` remain in Iris).
>   Still open: `userPreferences` cross-domain columns, per-module migrations/
>   boot isolation, per-module docs, the OpenAPI
>   `deleteNewsAnnouncementsByIdImage` divergence, no manual browser pass beyond
>   build/e2e, and the listed navigator/kiosk follow-ups. `@filcdev/module-
timetable` has landed as the thirteenth and last feature package (package
>   tests 46 pass/9 files; full verify + test pass with 18 tasks incl. 13 e2e;
>   chronos isolated 71, iris 18, notifications 93, navigator 6); the final
>   cleanup brought the boundary baseline to 0/0.

---

## 1. Module inventory

There are 17 top-level API modules in `apps/chronos/src/router.ts`. Four are
already packages under `packages/modules` and thirteen remain in
`apps/chronos/src/modules`.

### 1.1 Already packages

| Module         | Package                        | State / exports                                                                                                                                                   | Tables / schema                    | Jobs / notifications                                        | UI / locales                                                              |
| -------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------- |
| `health`       | `@filcdev/module-health`       | `./contract`, `./manifest`, `./router`; `required: true`; owns `health` and `ping` route keys (readiness + ping/time/uptime; uses kernel env/time-zone and dayjs) | none                               | none                                                        | Iris `hooks/use-server-now.ts` uses `orpc.ping.time`                      |
| `bug-report`   | `@filcdev/module-bug-report`   | `./contract`, `./manifest`, `./router`, `./schema`, `./schemas`; `required: false`; first UI consumer imports `createBugReportSchema` from `./schemas`            | `bug_report` table, FK `user.id`   | none; mutations covered by global audit middleware          | dialogs/routes/hooks/locales still in Iris; UI child is moving this first |
| `activity-log` | `@filcdev/module-activity-log` | `.` (`recordActivity`), `./contract`, `./manifest`, `./middleware` (`auditLog`), `./router`, `./schema`, `./schemas`; `required: true`                            | `activity_log` table, FK `user.id` | none; owns global audit middleware; audit v2 is in progress | `packages/modules/activity-log/*` route, locale `activityLog`             |

> **Current snapshot note:** `@filcdev/module-school` also owns the `cohort`
> route key, its contract/router/wire schema in `./contract`, `./router`,
> `./schemas`, and its presentation metadata in `./locales`; the standalone
> core-admin cohort module is gone. `modules.list` requires authentication only
> so the shared shell navigation can gate module-owned entries (sidebar/navbar
> filter via module nav `moduleId` + module-state query cache invalidation).
>
> The four package manifests currently carry only `id` and `required`; jobs,
> notifications and the app-level `Module` type still live in
> `apps/chronos/src/modules/module.ts` and `_module.ts`.

**Resolved/snapshot update:** the nine packages (`activity-log`, `bug-report`,
`health` (now also owning `ping`), `kiosk`, `navigator`, `school`, `theme`, `wifi`) now follow
the golden anatomy (`./contract`, `./manifest`, `./router`, `./public`;
optional `./schema`, `./schemas`, `./env`, `./ui`, `./locales`). `school` owns
`routeKeys: ['cohort']`, exporting `./schema` + `./public`
tables/services/`findMissing*` helpers plus its cohort `./contract`,
`./router`, `./schemas` and `./locales` presentation. `kiosk` owns the `kiosk`
table/protocol/heartbeat/base config, contract/schemas moved from
`@filcdev/api`, handlers, `./public` (`validateKioskIds` + table +
`registerKioskKind` extension point), env fragment, `./locales`, TV/PetrikTV
screen/UI/shell/kinds exports, and admin UI. `navigator` owns navigator wire
schemas, server tables/handlers/contract, 3D viewer/editor/kiosk-view under
`./ui/viewer` (former `navigator-schemas`/`navigator-3d` deleted), Iris admin
UI, locales and kiosk navigator config/screen; `petrikNews` lives under the
`navigator` route key with HTTP path `/kiosk/petrik-news` unchanged. `wifi` owns
all wifi contracts/schemas, handlers, six tables, `./env`, `./public` (auth
hook/jobs/services), `./locales` and full admin/self `./ui` code routes.
Manifests carry exactly `{ id, required, dependsOn, routeKeys }`; runtime
`jobs`/`notifications` stay in the app-level `Module` wrapper (`_module.ts`).
`bug-report`, `theme`, `kiosk`, `wifi` and `navigator` own their UI under
`@filcdev/module-<id>/ui/*` (admin pages/self pages as code routes,
dialogs/hooks, nav metadata) mounted via `@filcdev/iris-runtime/routes`;
`bug-report`, `theme`, `kiosk`, `wifi` and `navigator` also export `./locales`
(`src/locales/{en,hu}.json` + `index.ts`) merged into Iris i18n via
`mergeModuleLocales` from `@filcdev/iris-runtime/locales`, while other modules
still use Iris locale trees (`admin.wifi` + `welcome.wifi*` remain in Iris).
`@filcdev/module-navigator` absorbs the former navigator-schemas and
navigator-3d packages (both deleted); `@filcdev/module-kiosk` exports kiosk
kind/screen/shell/runtime/hooks and `registerKioskKind` composes navigator's
kind in app `extensions.ts`/Iris router. `apps/kiosk` is a thin TanStack
route/mount shell over module-owned TV and navigator screens. Shared Iris
components/hooks `Lazy`, `PermissionGuard`, `QueryBoundary`, `PageHeader`,
`EntityTable`, navbar-slot, confirm-provider, relative-time and
table-header-row now live in `@filcdev/iris-runtime/components/*` (Iris app
paths re-export for existing callers). `activity-log` no
longer exports `.`/`./middleware`; consumers use `./public` (`auditLog`) and
`@filcdev/kernel/audit` (`recordActivity`). Core-admin modules are grouped
under `apps/chronos/src/modules/core-admin/<id>/` with their manifests/router/
handlers kept app-local and contracts/wire schemas still in `packages/api`; the
Iris `/admin/modules` flags page is an app-local core-admin Iris file route
(not a module-owned code route).

### 1.2 Remaining modules in `apps/chronos/src/modules`

The “UI” column lists route paths relative to `apps/iris/src/routes`, hooks in
`apps/iris/src/hooks`, components in `apps/iris/src/components`, and top-level
locale keys in `apps/iris/public/locales/<en|hu>/translation.json`.

#### `api-keys` (admin API key view)

- **Files**: `modules/api-keys/index.ts`, `_router.ts` (2 files).
- **Tables / schema**: none of its own. Reads/updates better-auth's `apikey`
  table from `@filcdev/kernel/database/schema/api-keys` and joins kernel `user`.
- **Cross-module / shared imports**: kernel api-key/authentication schema,
  `kernel/db`, `kernel/http`, `rpc/permissions`, app `@/middleware/auth`,
  `@/orpc`. Self-service API key endpoints are better-auth's
  `/api/auth/api-key/*` and live in `@filcdev/kernel/auth/client`, not this module.
- **Auth / permissions**: `requireAuthorization(permissions.usersManage)` on
  list/update/delete; contract marks all three `auth: true`.
- **Jobs / notifications**: none.
- **UI / locales**: route `/_private/admin/api-keys`; hooks
  `admin-api-keys.ts` and `api-keys.ts` (self-service via `authClient`);
  components `admin/api-keys-table.tsx`, `api-keys/*`,
  `settings/api-keys-pane.tsx`; locales `adminApiKeys`, `apiKeys`; settings
  dialog nav entry and admin sidebar entry.
- **Relative difficulty**: low. No schema, small handler surface; main coupling
  is kernel RBAC/user tables and activity-log/audit ownership.

#### `cohort` (read-only cohort list) — merged into school

> **Resolved:** this standalone app-local module was removed; its contract,
> wire schema and handler now live in `@filcdev/module-school` under
> `routeKeys: ['cohort']`, preserving `/cohort`, `getCohort`, tag `Cohort` and
> the permission-free read. The school module already owned the `cohort` table.

- **Files (historical)**: `modules/cohort/index.ts`, `_router.ts` (2 files).
- **Tables / schema**: none; reads school's `cohort` table.
- **Cross-module / shared imports**: `@/modules/timetable/schema`, kernel db,
  app `@/orpc`.
- **Auth / permissions**: none in contract or handler (public/current behavior;
  no `auth: true`, no guard).
- **Jobs / notifications**: none.
- **UI / locales**: no route/component of its own; hook consumers include
  `admin-users.ts` (`useCohorts`), `news.ts`, `moved-lessons.ts`,
  `timetables-admin.ts`; locale `cohort`; cohort selector UI.
- **Relative difficulty**: low in code size, but cannot become a package until
  timetable schema is a public package surface (or cohort moves to a shared
  campus/directory package). No own schema.

#### `dashboard` (admin statistics)

- **Files**: `modules/dashboard/index.ts`, `_router.ts` (2 files).
- **Tables / schema**: none; aggregates kernel `user`, `role`, and timetable
  `cohort`, `movedLesson`, `substitution`; calls timetable
  `getActiveTimetableId`.
- **Cross-module / shared imports**: kernel authentication/authorization
  schema, kernel db, timetable schema and `utils/active`, app `@/utils/date`.
- **Auth / permissions**: none in contract or handler (no `auth: true`, no
  guard; current behavior).
- **Jobs / notifications**: none.
- **UI / locales**: admin index is rendered by `/_private/admin` layout with
  `orpc.dashboard.stats` prefetch; component `admin/dashboard.tsx` (chart
  island loaded by `Lazy`), `admin/stat-card.tsx`; locale `dashboard`,
  `adminDashboard`, `admin.overview`; no dedicated hook file.
- **Relative difficulty**: low-medium. Read-only and small, but depends on
  kernel plus timetable tables/public active helper; extraction follows
  timetable schema/public helpers.

#### `doorlock`

> **Resolved:** extracted to `@filcdev/module-doorlock` (`id: doorlock`,
> `required: false`, `dependsOn: ['notifications']`, `routeKeys: ['doorlock']`):
> contract from api (single error map), module-local handlers, `./public`
> socket surface (`DOORLOCK_SOCKET_PATH`, `DeviceSocketData`,
> `DoorlockSocketPublisher`, `registerDoorlockSocketServer`,
> `doorlockSocketHandlers`, `upgradeDoorlockSocket`) + `doorlockNotifications`
>
> - `doorlockJobs`, `./schema` (5 doorlock tables moved unchanged), `./schemas`
>   (all doorlock wire schemas merged from api domains), explicit UI entries
>   (hooks/nav/route; pages/dialogs/charts/form schemas/PDF+CSV export/module-
>   local StatCard) and `./locales` (`doorlock`, `doorlockCards`,
>   `doorlockDevices`, `doorlockDashboard`, `doorlockLogs`, `admin.doorlock`).
>   WebSocket: `device-socket` no longer imports `@/index`; app index dispatches
>   `GET /api/doorlock/ws` to `upgradeDoorlockSocket`, passes
>   `doorlockSocketHandlers` to `Bun.serve`, calls
>   `registerDoorlockSocketServer(server)`; preserved 403 disabled, 401 token
>   auth, request-id correlation, audit and ignored messages while disabled;
>   `security.ts` imports `DeviceSocketData` type-only from module public.
>   `doorlockNotifications`/`doorlockJobs` compose as doorlock runtime `Module`;
>   notifications owning module id `doorlock` unchanged. Iris code routes:
>   `/admin/doorlock` (dashboard `/doorlock/`), `/admin/doorlock/devices`,
>   `/cards`, `/admin/doorlock/logs` + self `/cards`; sidebar `doorlockAdminNav`;
>   navbar `/cards` works via code route; locales merged. Old app doorlock
>   module/`_module`/`_notifications` and old app UI/routes deleted; routeTree
>   regenerated. Shared CSV helpers/tests moved to `@filcdev/kernel/csv`
>   (doorlock + timetable export imports updated); Iris runtime shared components
>   use broad i18n hook. No OpenAPI/migration/shim change; baseline 14/14, 0
>   stale; full verify + test pass (17 tasks, 13 e2e). Remaining gaps: no manual
>   browser pass beyond build/e2e; `user-card-list.tsx` was later deleted in
>   final cleanup and domain wildcards were replaced with explicit exports. Notes
>   below are historical.

- **Files**: 15 files: `schema.ts`, `_router.ts`, `_module.ts`,
  `_notifications.ts`, `cards.ts`, `devices.ts`, `export.ts`, `logs.ts`,
  `ota.ts`, `self.ts`, `stats.ts`, `device-socket.ts`, `utils/*`.
- **Tables / schema**: `device`, `card` (FK `user.id`), `cardDevice`,
  `deviceHealth`, `auditLog` (FK `user.id`, `card`, `device`); internal FKs
  within the module.
- **Cross-module / shared imports**: `@filcdev/module-activity-log` (being
  migrated to `@filcdev/kernel/audit`), `@filcdev/api/domains/doorlock/*`,
  notification engine dispatch (`@/utils/notifications/engine`), app
  `@/utils/values` (diff), `@/utils/csv`, app `@/middleware/auth`, app `@/orpc`.
  `device-socket.ts` imports `server` from `@/index`, uses app `security` types
  and implements the non-oRPC WebSocket at `GET /api/doorlock/ws`.
- **Auth / permissions**: `requireAuthentication` on self cards;
  `requireAuthorization` with `doorlockCardsRead/Write`,
  `doorlockDevicesRead/Write`, `doorlockLogsRead`, `doorlockStatsRead`,
  `doorlockDevicesWrite` (OTA); device socket authenticates with
  `X-Aegis-Device-Token`. Contract marks all except device socket `auth: true`.
- **Jobs / notifications**: monthly job `clean-up-old-card-audit-logs`;
  notification `doorlock_card_used` (preference `doorlockCardUsed`, delay 0,
  dispatched immediately from device socket).
- **UI / locales**: routes `/_private/admin/doorlock/{index,devices,cards,logs}`
  and `/_private/cards`; hook `doorlock-admin.ts`; components `doorlock/*`
  (card/device dialogs, stats charts, OTA dialog, logs PDF/export, user card
  list); locales `doorlock`, `doorlockCards`, `doorlockDevices`,
  `doorlockDashboard`, `doorlockLogs`, `export`; admin sidebar entries.
- **Relative difficulty**: high. Hardware WebSocket surface outside oRPC,
  app `server` coupling, audit/log/notification integration, PDF/chart UI,
  many permissions and files.

#### `kiosk`

> **Resolved:** extracted to `@filcdev/module-kiosk` (`id: kiosk`,
> `required: false`, `dependsOn: []`, `routeKeys: ['kiosk']`) with `./schema`
> (`kiosk` table), `./contract`, `./schemas` (moved from `@filcdev/api`),
> `./router`/handlers, `./public` (`validateKioskIds` + table), `./env`, `./ui`
> (admin code route `/admin/kiosks` + nav/hooks/dialog) and `./locales`. News
> keeps kiosk-feed handlers in `news/kiosk-feed.ts` under the `kiosk` route key
> and depends on module-kiosk schema/public; `announcement_kiosk_mtm` FK
> preserved. No migration; OpenAPI and `db:generate` unchanged. Notes below are
> historical.

- **Files**: 11 files: `schema.ts`, `_router.ts`, `index.ts`, `departures.ts`,
  `heartbeat.ts`, `news.ts`, `news-image.ts`, `petrik-news.ts`, `weather.ts`,
  `utils/*`.
- **Tables / schema**: `kiosk` table.
- **Cross-module / shared imports**: news schema
  (`announcement`, `announcementKioskMtm`) and news
  `utils/announcements`; `@filcdev/api/domains/kiosk/config`, kernel, app
  `@/utils/postgres`, app `@/utils/storage/s3`, `@/middleware/auth`,
  `@/orpc`; external `fast-xml-parser`, DNS/fetch calls for feeds, weather and
  departures.
- **Auth / permissions**: admin CRUD `requireAuthorization(permissions.kiosksManage)`
  with `auth: true`; public/unauthenticated procedures: `heartbeat`,
  `departures`, `weather`, `petrikNews`, `news.list`, `news.image` (no
  `auth: true`, no guards).
- **Jobs / notifications**: none.
- **UI / locales**: Iris admin route `/_private/admin/kiosks`; hook
  `kiosks.ts`; components `admin/kiosk-dialog.tsx`, shared
  `admin/navigator/entity-table.tsx`; locales `kiosk`; admin sidebar entry.
  The separate `apps/kiosk` app consumes `kiosk.*`, navigator and timetable
  endpoints/domains directly.
- **Relative difficulty**: medium-high. Mixed public/admin auth, upstream HTTP
  caching, kiosk app consumer, and a bidirectional relationship with news
  (kiosk reads news schema/utils; news schema references kiosk).

#### `navigator`

> **Resolved:** consolidated into one golden package `@filcdev/module-navigator`
> (`id: navigator`, `required: false`, `dependsOn: ['school', 'kiosk']`,
> `routeKeys: ['navigator']`): navigator wire schemas (former
> `navigator-schemas`), 3D viewer/editor/kiosk-view under `./ui/viewer` (former
> `navigator-3d`; both old packages deleted, `bunfig.toml `[lint.overrides]`` override updated to
> `packages/modules/navigator/src/ui/viewer/**`), server tables
> (`navigatorCorridor/Lift/Stair/Translation`, FKs to school) and handlers,
> contract from `@filcdev/api`, Iris 9 `/admin/navigator/*` code routes + nav/
> hooks/components, locales, and kiosk navigator config/screen/hooks/components/
> petrik-news. `navigator` route key owns `petrikNews` with unchanged HTTP/
> OpenAPI path `/kiosk/petrik-news`, operationId and tag (OpenAPI regenerated;
> no schema/migration change). Kiosk split: module-kiosk keeps kiosk table/
> protocol/heartbeat/base config + TV/PetrikTV screen/UI/shell/hooks/kinds and
> `registerKioskKind`; navigator registers its kind with `moduleId: navigator`
> (disabled navigator rejects navigator config/create/heartbeat with
> `MODULE_DISABLED` while TV works), admin kind registry gets navigator fields
> from `module-navigator/ui/kiosk-kind` in Iris router; `apps/kiosk` is a thin
> TanStack route/mount shell over module-owned screens (`KioskRuntimeProvider`,
> preserving `/`, `/tv`, `/navigator`; no `iris-runtime` in kiosk runtime
> paths). `nav-kiosk-ownership` resolved as implemented; baseline 29/29, 0 stale.
> Gaps: kiosk layout falls back to enrollment when navigator disabled (graceful
> rejection; dedicated message later), admin kind picker still shows navigator
> when disabled (server rejects `MODULE_DISABLED`), `/navigator/` overview path
> preserves trailing slash, navigator timetable classroom-reference guard uses
> direct SQL until timetable is packaged. Notes below are historical.

- **Files**: 14 files: `schema.ts`, `_router.ts`, CRUD handlers for
  buildings/classrooms/classroom types/corridors/lifts/stairs, `graph.ts`,
  `transfer.ts`, `translations.ts`, `utils/*`.
- **Tables / schema**: `navigatorCorridor`, `navigatorLift`,
  `navigatorStair` (all FK `timetable.building.id`), `navigatorTranslation`.
  Rooms/buildings/classroom types are timetable tables.
- **Cross-module / shared imports**: timetable schema `building`, `classroom`,
  `classroomType`; `@filcdev/api/domains/navigator/*`; kernel,
  `@/utils/postgres`, `@/utils/zod`, `@/middleware/auth`, `@/orpc`.
  `apps/chronos` also has `database/scripts/import-navigator.ts` using these
  tables.
- **Auth / permissions**: `requireAuthorization(permissions.navigatorManage)`
  on all admin procedures; contracts mark them `auth: true` (graph/import/
  export included); no public procedure in this module.
- **Jobs / notifications**: none.
- **UI / locales**: 9 admin routes
  `/_private/admin/navigator/{index,buildings,classroom-types,classrooms,corridors,lifts,stairs,translations,preview}`;
  hook `navigator.ts`; components `admin/navigator/*`, plus
  `@filcdev/navigator-3d` editor/preview; locales `navigator`; admin sidebar
  entries. Kiosk app uses navigator endpoints and `@filcdev/navigator-3d`.
- **Relative difficulty**: medium-high. Cross-module timetable schema and FK
  to `building` are the structural blocker; large admin UI surface and 3D
  editor consumer, but server logic is mostly CRUD.

#### `news`

> **Resolved:** extracted to `@filcdev/module-news` (`id: news`, `required:
false`, `dependsOn: ['kiosk', 'notifications', 'school']`, `routeKeys:
['news']`): contract/schemas from api, handlers, `./public` (`newsNotifications`
>
> - `registerNewsNotificationPreviews`), schema (`announcement`, `systemMessage`,
>   `blogPost`, `announcementCohortMtm`, `announcementKioskMtm`,
>   `systemMessageCohortMtm`; FKs school/kiosk), env delay fragment, explicit UI
>   entries and code routes `/admin/news/announcements`,
>   `/admin/news/system-messages`, public `/news`, locales (news/announcements/
>   systemMessages/systemMessagesBanner with parity tests). Old app news module/
>   UI/routes deleted, app shell consumes module nav/UI, routeTree regenerated;
>   modules/index composes `newsNotifications`, extensions registers previews.
>   Kiosk-feed ownership resolved: `kioskContract.news` list/image moved to
>   `newsContract.kioskFeed` with HTTP paths `/kiosk/news`,
>   `/kiosk/news/{id}/image`, operationIds, tags, schemas and auth preserved; RPC
>   path becomes `orpc.news.kioskFeed.*` (kiosk TV hook/consumers updated); kiosk
>   manifest stays `dependsOn: []`; explicit fresh-news checks remain. OpenAPI
>   regenerated (also carried prior branch drift and reordered `/kiosk/news`
>   blocks); no schema/migration change (`db:generate` no changes). Shared infra
>   moved to kernel (`/storage`, `/values`) and Iris runtime (`filter-combobox`,
>   `delete-confirm-dialog`, `row-actions`, `table-toolbar`, `cohort`, broad i18n
>   hook). Baseline 18/18, 0 stale; full verify + test pass (13 e2e). Notes below
>   are historical.

- **Files**: 12 files: `schema.ts`, `_router.ts`, `_module.ts`,
  `_notifications.ts`, `announcements.ts`, `blogs.ts`, `system-messages.ts`,
  `utils/*`.
- **Tables / schema**: `announcement`, `systemMessage`, `blogPost` (all FK
  `user.id`), `announcementCohortMtm` (FK `timetable.cohort.id`),
  `announcementKioskMtm` (FK `kiosk.kiosk.id`),
  `systemMessageCohortMtm` (FK `timetable.cohort.id`).
- **Cross-module / shared imports**: timetable cohort schema, kiosk schema,
  notification engine and types (`@/utils/notifications/*`), activity-log/audit
  port, `@filcdev/api/domains/news/*`, `@filcdev/module-notifications/public`, app
  `@/utils/storage/s3`, `@/utils/values`, `@/middleware/auth`, `@/orpc`.
- **Auth / permissions**: public read procedures on announcements/blogs (no
  `auth: true`); mutations gated by `announcementsCreate`, `newsBlogsManage`,
  `systemMessagesManage`; contracts mark admin endpoints `auth: true`.
- **Jobs / notifications**: 3 notification handlers owned here:
  `announcement`, `system_message`, `blog_post` (preferences
  `announcement`/`systemMessage`/`blogPost`; delays from env; system message
  always delivered by policy). No jobs.
- **UI / locales**: routes `/_private/admin/news/announcements`,
  `/_private/admin/news/system-messages`, `/_public/news`; hooks `news.ts`
  (announcements/system messages; `dev-notifications` also reads blog list);
  components `admin/announcements-dialog.tsx`, `admin/news-item-dialog.tsx`,
  `admin/system-messages-dialog.tsx`, `news-panel.tsx`,
  `system-message-banner.tsx`; locales `news`, `announcements`,
  `systemMessages`, `systemMessagesBanner`; admin sidebar entries and public
  navbar entry.
- **Relative difficulty**: high. Cross-module FKs to timetable and kiosk,
  bidirectional use with kiosk, notification handlers and engine, S3 images,
  public + admin UI.

#### `notifications` (inbox, preferences, delivery engine surface)

> **Resolved:** extracted to `@filcdev/module-notifications` (`id:
notifications`, `required: false`, `dependsOn: ['school']`, `routeKeys:
['notifications']`) with `./contract` (from api), `./schemas` (wire; local
> `colorSchemeSchema` parity-tested against module-theme), handlers, `./public`
> (engine/types/preferences/audience/queue/providers/cleanup/locale/strings/
> unsubscribe/preview registry/init/jobs), `./schema` (`notification`,
> `fcmToken`), `./env` (moved from app), explicit `./ui/*` entries and
> `./locales`. Iris pages are module code routes: `/settings/notifications`
> under `PrivateLayoutRoute`, `/admin/dev/notifications` under
> `AdminLayoutRoute`, `/unsubscribe` under `PublicLayoutRoute`; bell/dialogs/
> settings pane/reducer/hooks/labels moved; sidebar uses
> `notificationsDevNavItem`; `settings-dialog-store` moved to iris-runtime;
> `handleUnsubscribe` in module `./public` while app index keeps
> `/api/notifications/unsubscribe` dispatch/gating/audit. Engine decoupling:
> `initializeNotificationEngine(modules)` takes app registry; dispatch gates
> notifications + owning handler module; `notificationsJobs` composes as
> runtime `Module` id `notifications`; preview registry
> `registerNotificationPreview`/`resolveNotificationPreview` in `./public` with
> news (`announcement`, `system_message`, `blog_post`) and timetable
> (`substitution`, `teacher`, `moved_lesson`) `_previews.ts` wired in
> `modules/extensions.ts`; missing provider `VALIDATION`, disabled owner/
> notifications `MODULE_DISABLED` (UI maps `devNotifications.moduleDisabled`).
> Timetable audience helpers moved to `timetable/utils` (`lesson-audience`,
> `substitution-teacher`, `teacher-audience`); app-local manifests: news
> dependsOn `['kiosk','notifications','school']`, timetable
> `['notifications','school']`, doorlock `['notifications']`. Old app
> notifications module and `apps/chronos/src/utils/notifications` deleted; no
> OpenAPI/migration change. Notes below are historical.

- **Files**: `modules/notifications/{schema.ts,_router.ts,_module.ts,
notifications.ts,unsubscribe-html.ts}` plus tests; shared notification
  runtime lives in `apps/chronos/src/utils/notifications/*` (engine, queue,
  providers/fcm, providers/smtp, types, cleanup, locale, channel-defaults,
  substitution-teacher, teacher-audience, strings).
- **Tables / schema**: `userPreferences` (FK `user.id`, also stores theme,
  color scheme, timetable view/class colors/group display and site-theme
  acknowledgement fields), `notification` (FK `user.id`), `fcmToken` (FK
  `user.id`).
- **Cross-module / shared imports**: news schema/builders
  (`_notifications`, `utils/shared`), timetable schema/builders and payload
  loaders (`lessonCohortMTM`, `_notifications`, moved/substitution payload
  helpers), kernel authentication schema/db/env/time-zone, app
  `@/utils/notifications/*`, `@filcdev/api/domains/notifications` and
  `.../theme`, `@filcdev/module-notifications/public`, `@/middleware/auth`, `@/orpc`.
  `apps/chronos/src/utils/authentication.ts` imports `userPreferences` for the
  user-create hook. Engine imports timetable `lessonCohortMTM` for lesson
  audiences.
- **Auth / permissions**: authenticated endpoints only (`requireAuthentication`
  on inbox/settings/FCM; test endpoints gated by env); contracts mark `auth:
true`. No permission constant; unsubscribe HTML page is public, outside oRPC
  and dispatched from `apps/chronos/src/index.ts`.
- **Jobs / notifications**: daily job `clean-up-old-notifications`; the module
  owns the notification tables and registration engine but the concrete
  notification types live in `news`, `timetable` and `doorlock`.
- **UI / locales**: routes `/_private/settings/notifications`,
  `/_public/unsubscribe`, `/_private/admin/dev/notifications`; hooks
  `notifications.ts`, `dev-notifications.ts`; components `notification-bell.tsx`,
  `notification-history-dialog.tsx`, `notification-viewer-dialog.tsx`,
  `settings/notifications-pane.tsx`,
  `settings/notification-preferences-reducer.ts` (+ test), `utils/notification-labels.ts`;
  locales `notifications`, `preferences` (notifications/settings parts),
  `unsubscribe`, `devNotifications`, `navbar.notifications`; settings dialog
  nav entry; root route reads notification settings for theme/skin; public
  navbar notification bell.
- **Relative difficulty**: very high. Central dependency hub (news, timetable,
  doorlock, auth hook), shared runtime in app utils, cross-domain columns in
  `userPreferences`, special non-RPC HTML surface, and broad UI surface.

#### `roles`

- **Files**: `modules/roles/index.ts`, `_router.ts` (2 files).
- **Tables / schema**: none; uses kernel `role` table and `rbac` service.
- **Cross-module / shared imports**: kernel `authorization`, `http`; audit
  port (in progress); `rpc/permissions`; app `@/utils/postgres`; app
  `@/middleware/auth`, `@/orpc`.
- **Auth / permissions**: `rolesRead` for list/permissions, `rolesManage` for
  create/update/delete; contracts mark all `auth: true`.
- **Jobs / notifications**: none.
- **UI / locales**: route `/_private/admin/roles`; components
  `admin/roles-table.tsx`, `admin/role-dialog.tsx`; hooks via
  `admin-users.ts` (`useRoles`, `usePermissions`, role mutations); locale
  `roles`; admin sidebar entry.
- **Relative difficulty**: low-medium. Small handler and UI surface, but it
  mutates the kernel-owned RBAC table and exposes kernel RBAC state; either
  extract as a thin module package over a kernel RBAC public API or classify
  it as kernel/core administration (see open decisions).

#### `theme` (site seasonal theme + schedule)

> **Resolved:** extracted to `@filcdev/module-theme` (`./contract`,
> `./manifest`, `./router`, `./public`, `./schema`, `./schemas`, `./ui` +
> explicit `./ui/*` entries). The admin page is a module code route
> (`@filcdev/module-theme/ui/route`) mounted by `mountModuleRoutes`, and the
> sidebar consumes `@filcdev/module-theme/ui/nav`; hooks/catalog/schedule
> components are module UI. Module `./locales` fragments are extracted
> (`src/locales/{en,hu}.json` + `index.ts`, merged with `mergeModuleLocales`).
> The notes below are historical.

- **Files**: `modules/theme/{schema.ts,_router.ts,index.ts,utils/schedule.ts,utils/schedule.test.ts}`
  (5 files).
- **Tables / schema**: `siteTheme`, `siteThemeSchedule` (both FK `user.id`
  for updatedBy).
- **Cross-module / shared imports**: `@filcdev/api/domains/theme`, kernel
  auth schema/db/env/time-zone, `@filcdev/kernel/audit` (in progress),
  `@filcdev/module-activity-log` (older callers), `rpc/permissions`, app
  `@/middleware/auth`, `@/orpc`. UI reads notification settings for the
  visitor's skin opt-out; backend does not query notification tables.
- **Auth / permissions**: `get` is public; admin update and schedule CRUD use
  `requireAuthorization(permissions.siteThemeManage)`; contract marks admin
  endpoints `auth: true`.
- **Jobs / notifications**: none.
- **UI / locales**: route `/_private/admin/theme`; hooks `site-theme.ts`,
  `use-theme-sync.ts`, root route useSiteTheme; components
  `admin/theme-catalog.ts`, `admin/theme-schedule-dialog.tsx`,
  `admin/theme-schedule-panel.tsx`, `site-theme-notice.tsx`; locales
  `siteTheme`; admin sidebar entry; `@filcdev/ui` skin tokens/site-theme-art.
- **Relative difficulty**: low-medium. Small, self-contained schema/API; main
  blockers are the `@filcdev/api/domains/theme` dependency, module template and
  keeping `siteThemeEnabled` preference ownership coherent with notifications.

#### `timetable`

> **Resolved:** extracted to `@filcdev/module-timetable` (`id: timetable`,
> `required: false`, `dependsOn: ['notifications', 'school']`, `routeKeys:
['timetable']`): contract/handlers on a module-local base, `./public`
> (`timetableJobs`, `timetableNotifications`,
> `registerTimetableNotificationPreviews`, `registerTimetablePreferences`,
> `timetableImportStore`, all timetable tables + `timetableSchema`,
> `findClassroomTimetableReference`, `getActiveTimetableId`,
> `getTimetableIdForDate`, `cleanupOrphanedCohorts`), `./schema` (14 tables
> unchanged), `./schemas` (all former api timetable domains +
> `cohortSelectSchema`; local `classroomRowSchema` removes timetable→navigator
> schema dep), `./env` delay fragment, explicit UI entries (`hooks`, `nav`,
> `route`, `group-picker` plus components/admin dialogs/export/import/form
> schemas/PDF/secondary/public/substitutions views, `use-timetable-view`,
> `useServerNow`, pinch zoom/helpers), admin code routes
> `/admin/timetable/{manage,substitutions,moved-lessons,teachers}` + `/import`
> redirect under `AdminLayoutRoute` and public `/` + `/subs` under
> `PublicLayoutRoute`, and locales (`timetable`, `substitution`, `movedLesson`,
> `teachers`, `export`, `schedule`, `substitutions`,
> `PageTitles.timetable`/`substitutions`, `admin.timetable` with parity test).
> Old app timetable module/UI/routes deleted, routeTree regenerated; Iris
> sidebar/navbar/settings/welcome consume module nav/hooks/group-picker;
> `global.css` adds `@source '../../../packages/modules/timetable/src/ui'` for
> subject-color/chip utilities. Shared moves: `timetable-import-store` +
> `teacher-email` into module; app `utils/collections.ts` deleted
> (`toDateOnlyString`/`distinctIds` in package utils); seed/reset/dashboard/
> navigator/scripts import via module public/schema; navigator dependsOn
> `['school', 'kiosk', 'timetable']` and its classroom guard calls
> `findClassroomTimetableReference`. OpenAPI regenerated (large diff mostly
> prior branch drift; paths/tags/operationIds preserved; `openapi:check` passes
> with known `deleteNewsAnnouncementsByIdImage` divergence); `db:generate` no
> schema changes. Baseline 14 → 6 → 0/0 entries, 0 stale after final cleanup
> (`@filcdev/kernel/auth/avatar`, explicit `@filcdev/api` domain exports and explicit
> `@filcdev/ui` component/hook/lib+CSS exports; dead `SystemMessagesDialog` and
> `user-card-list.tsx` removed). Tests: package 46 pass/9 files; full verify +
> test pass (18 tasks incl. 13 e2e; chronos isolated 71, iris 18, notifications
> 93, navigator 6). Notes below are historical.

- **Files**: 23 files: `schema.ts`, `_router.ts`,
  `_curriculum-router.ts`, `_module.ts`, `_notifications.ts`, `index.ts`,
  `import.ts`, `export.ts`, `cohort.ts`, `groups.ts`, `lesson.ts`,
  `moved-lesson.ts`, `period.ts`, `room.ts`, `substitution.ts`, `teacher.ts`,
  `utils/{active,cleanup,enrich-lessons,moved-lesson-notifications,
remap-substitutions,substitution-notifications,weekday}.ts`.
- **Tables / schema**: `timetable`, `period`, `dayDefinition`,
  `weekDefinition`, `termDefinition`, `subject`, `teacher` (FK `user.id`),
  `building`, `classroomType`, `classroom` (FK building/classroomType),
  `cohort` (FK teacher/timetable), `cohortGroup` (`group` table, FK
  cohort/teacher), `userGroup` (FK group/user), `lesson`,
  `cohortTimetableMtm`, `lessonCohortMTM`, `substitution` (FK teacher),
  `substitutionLessonMTM`, `movedLesson` (FK classroom/subject/day/period),
  `movedLessonLessonMTM`. **Decided ownership:** the school module owns
  `building`, `classroom`, `classroomType`, `cohort`, `cohortGroup` and
  `teacher`; timetable keeps timetables/lessons/substitutions/moved-lessons
  and reads school data through the school module's public services.
- **Cross-module / shared imports**: `@filcdev/module-timetable/*`,
  `@filcdev/api/domains/timetable/*`, `@filcdev/module-notifications/public`, `@filcdev/module-notifications/public`,
  notification engine/types/substitution-teacher/teacher-audience, app
  `@/database/timetable-import-store` (imports timetable schema and kernel
  user), `@/utils/{date,csv,values,collections,teacher-email}`, audit port,
  kernel auth schema/db/env/time-zone/http, app `@/middleware/auth`,
  `@/orpc`. `authentication.ts` imports `teacher` for session linking;
  dashboard/cohort/news/notifications/kiosk use timetable tables/helpers.
- **Auth / permissions**: public read procedures for timetable lessons/rooms/
  teachers/cohorts/groups (no `auth: true` on those); admin/import/mutations
  gated by `importTimetable`, `teacherManage`, `substitutionCreate/Update/Delete`,
  `movedLessonCreate/Update/Delete`; contracts mark mutations `auth: true`.
- **Jobs / notifications**: daily job `clean-up-orphaned-cohorts`; 5
  notification handlers: `substitution`, `substitution_teacher`,
  `moved_lesson`, `moved_lesson_teacher`, `cohort_reselection_required`
  (delays from env; last one immediate/addressed user and not preference-gated).
- **UI / locales**: routes `/_private/admin/timetable/{manage,substitutions,moved-lessons,teachers,import(redirect)}`,
  public `/` timetable and `/_public/subs`; hooks `timetable-public.ts`,
  `timetables-admin.ts`, `timetable-teachers.ts`, `timetable-groups.ts`,
  `substitutions.ts`, `moved-lessons.ts`, `use-timetable-view.ts`; components
  `components/timetable/*` including PDF, secondary view, grid, filters,
  dialogs; admin dialogs `substitution-dialog`, `moved-lesson-dialog`,
  `teacher-dialog`, `timetable-edit-dialog`, `timetable-import-dialog`,
  `moved-lesson-export`, `substitution-export`; locales `timetable`,
  `substitution`, `movedLesson`, `teachers`, `export`, `schedule`,
  `substitutions`, `PageTitles`, `preferences`/settings groups, etc.;
  `@filcdev/api/domains/timetable/*`; `apps/kiosk` also uses timetable domains
  and endpoints. `database/scripts/seed.ts` and `import-navigator.ts` reference
  timetable schema/active helper.
- **Relative difficulty**: very high. Biggest schema and UI surface, many
  permissions/jobs/notifications, import/export pipeline, shared campus tables,
  auth/notification/kiosk/dashboard/news dependencies.

#### `users`

- **Files**: `modules/users/{index.ts,avatar.ts,_router.ts}` (3 files).
- **Tables / schema**: none; operates on kernel `user` table.
- **Cross-module / shared imports**: kernel authentication schema,
  `kernel/authorization` (`getUserPermissionsBulk`), audit port,
  `@filcdev/api/domains/users`, app `@/utils/avatars`,
  `@/utils/storage/s3`, `@/utils/values`, `@/middleware/auth`, `@/orpc`.
  `apps/chronos/src/utils/authentication.ts` uses avatar helpers for user
  create/update hooks.
- **Auth / permissions**: `usersRead` for list, `usersManage` for update;
  `requireAuthentication` for own avatar upload/delete; `avatar.get` is
  deliberately public (no `auth: true`; the file name is the SHA-256 of the
  bytes and avatars appear on public pages).
- **Jobs / notifications**: none.
- **UI / locales**: route `/_private/admin/users`; hooks `admin-users.ts`
  (`useUsers`, `useUpdateUser`, cohorts/roles helpers) and `profile.ts`
  (avatar upload/remove); components `admin/users-table.tsx`,
  `admin/user-dialog.tsx`, `settings/profile-pane.tsx`,
  `settings/avatar-cropper.tsx`; locales `users`, `profile`, `account`,
  `preferences` profile-related; admin sidebar/settings dialog entries; avatar
  images served through API.
- **Relative difficulty**: medium. Small backend surface but touches core
  identity table, auth hooks/avatars/S3, admin and settings UI; easy to overlap
  with the Iris UI child.

#### `wifi`

> **Resolved:** extracted end-to-end to `@filcdev/module-wifi` (`id: wifi`,
> `required: false`, `dependsOn: []`, `routeKeys: ['wifi']`): `./contract`,
> `./schemas` (all wifi domains in one file), handlers on module-local base +
> `requireWifiEnabled` middleware (503 semantics preserved except status),
> `./public` (`registerWifiAuthHooks`, `wifiJobs`, `wifiUser`, `canonicalizeMac`,
> `cleanUpWifiAuthLogs`, `syncSpeedProfiles`), `./schema` (six tables), `./env`
> (moved from app env.ts; used by `env-config` + `modules/runtime.ts`), `./ui`
> (admin `/admin/wifi`, `/users`, `/nas`, `/speed-profiles` + self `/wifi` as
> module code routes via `wifiAdminRoutes`/`wifiSelfRoute`; nav `wifiAdminNav` +
> `wifiSelfNavItem`; hooks/dialogs/chart/filters/forms/pages), `./locales`
> (top-level wifi namespaces moved; `admin.wifi` + `welcome.wifi*` remain in
> Iris). `wifiJobs` composes as the wifi runtime `Module`; auth hook moved to
> module, gated on fresh wifi state, registered via app auth hooks; old app
> wifi module/middleware deleted. No migration/OpenAPI/baseline diff (31
> entries). Notes below are historical.

- **Files**: 18 files: `schema.ts`, `_router.ts`, `_module.ts`, `admin.ts`,
  `radius.ts`, `self.ts`, `stats.ts`, `status.ts`, `utils/{cleanup,
constants,controller,encryptor,mac,radius,speed-profile,sync,unifi-api,
unifi-controller}.ts`.
- **Tables / schema**: `wifiUser` (FK `user.id` createdBy/userId),
  `wifiDevice` (FK wifiUser), `wifiNas`, `wifiAuthLog` (FK wifiUser),
  `wifiRoleSpeedProfile` (FK wifiSpeedProfile), `wifiSpeedProfile`.
- **Cross-module / shared imports**: kernel auth schema/db/env/http,
  `@filcdev/api/client/permissions`, `@sentry/bun` (cleanup), `node:crypto/fs/path/process`,
  app `@/middleware/auth`, app `@/middleware/wifi` (`requireWifiEnabled` built
  on app `base` + env), app `@/orpc`. `apps/chronos/src/utils/authentication.ts`
  imports `wifiUser` for session linking; Iris UI reads `/wifi/status` for
  visibility.
- **Auth / permissions**: `wifiRead` on list/stats, `wifiWrite` on admin
  mutations, `requireWifiEnabled` on all except status (and public RADIUS
  authorize endpoint); self endpoints require authentication; contracts mark
  them `auth: true` except `wifi.status` (and radius? contract shows radius
  authorize has no `auth: true` in grep; the handler checks shared secret and
  `requireWifiEnabled`, not session).
- **Jobs / notifications**: jobs registered only when `env.wifiEnabled`:
  monthly `clean-up-wifi-auth-logs`, hourly `sync-wifi-speed-profiles`. No
  notification handlers.
- **UI / locales**: routes `/_private/admin/wifi/{index,users,nas,speed-profiles}`,
  `/_private/wifi`; hooks `wifi.ts`, `wifi-admin.ts`; components `wifi/*`
  (row actions, auth chart, dialogs, filters/state); locales `wifi`,
  `wifiAdminDashboard`, `wifiAdminUsers`, `wifiAdminNas`,
  `wifiAdminProfiles`; admin sidebar wifi section is conditionally shown from
  `/wifi/status`, public navbar wifi entry same; settings? no. `apps/kiosk`
  does not use wifi; Iris self page.
- **Relative difficulty**: high. External UniFi controller/RADIUS/encryption,
  conditional env/jobs/middleware, auth hook coupling, six tables, permissions,
  admin + self UI and charts.

### 1.3 State summary

- 17 package modules: `health` (owns both `health` and `ping` readiness/diagnostics routes), `bug-report`, `activity-log`, `theme`,
  `api-keys`, `dashboard`, `modules`, `roles`, `users`, `doorlock`, `kiosk`,
  `navigator`, `news`, `notifications`, `school`, `timetable`, `wifi`;
  `kiosk`, `navigator`, `news`, `notifications`, `wifi`, `doorlock`, `timetable`,
  `school` (`routeKeys: ['cohort']`, owns school tables + cohort route).
- No app-local feature modules remain. Wave 4 moved the former core-admin
  modules into `@filcdev/module-roles`, `users`, `api-keys`, `dashboard` and
  `modules` (package directory `modules`; manifest id/route key `modules`);
  contracts/wire schemas live in each package, `@filcdev/api` is only
  `./contract` + `./client`, the removed auth package lives in `@filcdev/kernel/auth*`,
  and the removed copy-i18n package lives in `@filcdev/module-notifications/src/i18n`. Navigator consolidation,
  kiosk-feed ownership and timetable classroom-reference guard closure are
  implemented (`nav-kiosk-ownership` resolved).
- Final cleanup: boundary baseline is **0/0 entries, 0 stale** (fixed
  core-admin/users/avatar via `@filcdev/kernel/auth/avatar`, explicit `@filcdev/api`
  domain exports and explicit `@filcdev/ui` component/hook/lib+CSS exports; no
  scanner exceptions); boundary tests cover real-repo export completeness.
  Dead `SystemMessagesDialog`, `user-card-list.tsx` and the empty notifications
  UI test directory are gone; `apps/chronos/src/modules` contains only
  `core-admin/*` plus shared app infrastructure (manifests/runtime/index/module/
  schemas/extensions/auth-hooks/preferences/boundary scanner+tests).
- Relative extraction difficulty (one view): **low** `api-keys`
  (`cohort` merged into school); **low-medium** `dashboard`, `roles`, `theme`;
  **medium** `users`;
  **medium-high** `kiosk`, `navigator`; **high** `doorlock`, `news`, `wifi`;
  **very high** `notifications`, `timetable`. All feature modules have moved;
  core-admin views remain intentionally app-local.

---

## 2. Dependency and ordering plan

### 2.1 Shared blockers to resolve first

#### A. `@filcdev/api` contract/domain composition and double error wrapping

Current state:

- `packages/api/src/contract/index.ts` imports module contracts from
  `@filcdev/module-*/contract` and app contracts from `./*.ts`, then wraps the
  whole router in `oc.errors(apiErrors)`.
- Each moved module contract also does `oc.errors(apiErrors).router(...)`
  because `implement(fragmentContract)` needs its own error map to type-check
  against the app base router.
- Wire schemas for remaining core-admin modules live in
  `packages/api/src/domains/<domain>.ts`; consumers import them via explicit
  module `./schemas` exports (`admin-api-keys`, `dashboard`,
  `modules`, `roles`, `users`). Module packages never import `@filcdev/api`.
- `packages/api/package.json` exposes explicit domain exports (no wildcard) and
  composes module packages. `@filcdev/ui` likewise exposes every component/
  hook/lib file and the three CSS files explicitly.

Required decisions/work:

1. Move each module's wire schemas/domains into that module package's
   `./schemas`/`./domains` export (or a new non-composing domain package) before
   extracting modules that use them:
   - `doorlock`: `domains/doorlock/*` used by handlers and Iris.
   - `kiosk`: `domains/kiosk/*` used by Iris and kiosk app.
   - `news`: `domains/news/*` used by handlers.
   - `notifications`: `domains/notifications` + `domains/theme` color-scheme
     schema; `notifications` also needs `NotificationPreferences` type shared
     with Iris.
   - `theme`: `domains/theme` used by Iris and notifications.
   - `timetable`: `domains/timetable/*` used by handlers, Iris and kiosk app.
   - `users`: `domains/users` used by handler and Iris.
   - `navigator`: `domains/navigator/*` used by Iris and kiosk app.
   - `api-keys`/`roles`/`dashboard` (`cohort` moved to school): their domains are in the same
     category and should follow the same rule when extracted.
2. Decide `@filcdev/api`'s final role: keep it as the deliberate
   composition/client package (`./client`, `./contract`, explicit exports only)
   **or** move composition into a dedicated `@filcdev/contract` package and let
   `@filcdev/api` re-export the client/contract for apps. Either way:
   - tighten wildcard `./*` exports once all contracts/domains move;
   - apps may import module `./schemas`/`./ui` directly (Iris already imports
     `@filcdev/module-activity-log/schemas` and `@filcdev/module-bug-report/schemas`),
     but module packages must **not** import `@filcdev/api` at runtime as a
     dependency of a composed contract.
3. Clean up double error wrapping after all contracts move: module contracts
   keep `oc.errors(apiErrors)` (or a shared helper in `@filcdev/kernel/contracts`), and the
   root composition should stop adding a second identical error map. During the
   transition keep both, as today, so `base.router` and handlers type-check.
   Have `openapi:check` and contract tests guard the result (the OpenAPI shape
   must not change).

Priority: **must-have before the next module with domain schemas** (theme,
kiosk, navigator, news, notifications, timetable, users, doorlock, wifi).
Risk: medium; mechanical moves but touches generated OpenAPI and many imports.

**Resolved:** `@filcdev/api` is the deliberate aggregator/client package
(composition into `appContract` + typed client); each contract installs
`oc.errors(apiErrors)` once and `appContract` only mounts with `oc.router`,
so double wrapping is gone. Modules never depend on `@filcdev/api`; apps may
import module `./ui`, `./schemas` and `./locales` directly (enforced by the
boundary ratchet, modules' server exports are never imported by frontends).
Unused `./*` and `./contract/*` wildcards were removed; final cleanup replaced
the last domain wildcards with explicit `./domains/<domain>` exports, and
`@filcdev/ui` explicit exports cover every component/hook/lib file plus the
three CSS exports.

#### B. Kernel/app authentication config imports module tables

`apps/chronos/src/utils/authentication.ts` still imports:

- `teacher` from timetable schema for session-create linking;
- `wifiUser` from wifi schema for session-create linking;
- `userPreferences` from notifications schema for the user-create hook.

It cannot move into `@filcdev/kernel` as-is without kernel importing module
tables. This is a blocker for extracting `timetable`, `wifi` and
`notifications`, and it conflicts with the “no kernel → module imports” rule.

Recommended target:

- Kernel/auth package exposes a small registration surface (e.g. auth lifecycle
  hooks keyed by event: `session.create.after`, `user.create.after`,
  `user.create.before`, `user.update.before`) with typed user/session input and
  no knowledge of module tables.
- Each module's runtime setup (`./module`/`./setup`) registers its own hook when
  the module is enabled: timetable links teacher; wifi claims legacy wifi
  account; notifications creates/reads user preferences (or preferences move
  to a shared/core package, see open decisions).
- `apps/chronos/src/_types/auth.ts` and `@filcdev/kernel/auth` remain the type
  contract; the server auth options call the registry.
- Until that registry exists, modules that only need `requireAuthentication` /
  `requireAuthorization` can be extracted, but these three modules stay app-level
  or carry a documented temporary exception.

Priority: **must-have before extracting timetable/wifi/notifications**.
Risk: medium-high; auth hooks have subtle behavior (teacher name matching,
legacy wifi claim, inline avatar handling) and need integration testing.

**Resolved:** `@filcdev/kernel/auth-hooks` registers lifecycle hooks
(`session.create.after`, `user.create.after`, `user.create.before`,
`user.update.before`, isolated/logged failures) and
`@filcdev/kernel/preferences` + `preferences-store` own the `user_preferences`
table/store and a registered-field definition registry. Chronos wires module
hooks in `apps/chronos/src/modules/auth-hooks.ts` (timetable, wifi, avatar,
admin-role and preference-row creation) and preference fields in
`apps/chronos/src/modules/preferences.ts` (language, notifications, theme,
timetable), composed by `registerModuleExtensions()` before auth serves
requests. `utils/authentication.ts` no longer imports module tables. Note:
`user_preferences` still contains cross-domain columns; ownership is a separate
pending item (see C.5).

#### C. Cross-module schema/FKs, shared tables and cycles

Current schema edges that violate “no cross-module FKs / only public imports”:

| From module / file                                       | To module / table                                                     | Edge                                                                                                 | Consequence                                                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `navigator/schema.ts`                                    | `timetable/schema.ts`                                                 | FKs `navigator_corridor/lift/stair.building_id -> building.id`                                       | navigator cannot own its schema independently; timetable schema is both owner and dependency         |
| `navigator` handlers/utils                               | timetable schema                                                      | reads/joins `building`, `classroom`, `classroomType`                                                 | runtime dependency on timetable internals                                                            |
| `news/schema.ts`                                         | `kiosk/schema.ts`                                                     | `announcement_kiosk_mtm.kiosk_id -> kiosk.id`                                                        | news → kiosk schema dependency                                                                       |
| `news` handlers/utils                                    | `kiosk`                                                               | `validateKioskIds` reads kiosk table; kiosk `news.ts`/`news-image.ts` read news schema/utils         | bidirectional runtime dependency; manifests would form a dependency cycle                            |
| `news/schema.ts`                                         | `timetable/schema.ts`                                                 | `announcement_cohort_mtm.cohort_id` and `system_message_cohort_mtm.cohort_id -> cohort.id`           | news depends on timetable schema/FK                                                                  |
| `notifications` engine (`utils/notifications/engine.ts`) | `timetable/schema.ts`                                                 | queries `lessonCohortMTM` for lesson audience                                                        | extraction of notification core requires breaking this import or timetable public API                |
| `notifications` route (`notifications.ts`)               | `news` / `timetable`                                                  | imports schemas, notification builders, payload loaders                                              | notifications module depends on news+timetable packages; their handlers import notification dispatch |
| `authentication.ts`                                      | `timetable.teacher`, `wifi.wifiUser`, `notifications.userPreferences` | app auth hooks                                                                                       | kernel/app → module coupling (blocker B)                                                             |
| `cohort` (now in school) / `dashboard`                   | `timetable.schema` and `timetable/utils/active`                       | read timetable tables / helper                                                                       | depend on timetable package/public helpers                                                           |
| `theme` / `notifications` `userPreferences`              | shared preferences row                                                | notifications table stores `theme`, `colorScheme`, `siteTheme*`, timetable view/colors/group display | cross-domain data ownership in one table; auth hook creates the row                                  |

Recommended decisions/approach:

1. **School module ownership (landed):** `@filcdev/module-school` owns school
   structure and people — `building`, `classroom`, `classroomType`, `cohort`,
   `cohortGroup` and `teacher` — via `./schema` + `./public`, and the `cohort`
   route key via `./contract`/`./router`/`./schemas` (`routeKeys: ['cohort']`).
   `timetable` keeps
   timetables/lessons/substitutions/moved-lessons and reads school data through
   school's public services; navigator and other consumers depend on school
   (runtime tables from `./public`, schema FK imports from `./schema`).
2. **Kiosk/news cycle (resolved):** kiosk news-feed handlers moved to
   `apps/chronos/src/modules/news/kiosk-feed.ts` (still mounted under the
   `kiosk` route key, explicitly rejecting requests when `news` is disabled).
   `news` now `dependsOn: ['kiosk', 'school']`, `kiosk` `dependsOn: []`, and
   the `announcement_kiosk_mtm` FK is preserved.
3. **Cross-module FK policy (enforced, direction-aware):** allowed only
   directed from a dependent module to a module it declares in `dependsOn`
   (lower layer); upward/sibling/cyclic/unknown targets are rejected; kernel
   tables are always allowed. Scanner permits lower-layer `./schema` imports
   when directly declared in `dependsOn`. Since school extraction, migration
   `0035` only drops `cohort.timetable_id → timetable` FK (column remains);
   kiosk extraction left schema/OpenAPI unchanged, and baseline is now **31
   entries, 0 stale, no `cross-module-fk` items** (was 88 after school and 84
   before kiosk extraction removed stale kiosk/navigator-3d debt; `./env` is a
   standard optional export). `@filcdev/module-navigator` now consolidates the
   former navigator-schemas and navigator-3d packages (both deleted) together
   with server/Iris/kiosk navigator UI; `@filcdev/module-kiosk` keeps TV and the
   `registerKioskKind` extension point, while `apps/kiosk` is a thin route/mount
   shell over module-owned TV and navigator screens.
4. **Notification runtime**: extract shared notification types/engine/queue/
   providers/registry into a package (or kernel-adjacent shared package) with
   no direct import of any module schema; audience resolvers that need
   `lessonCohortMTM`/teacher data call a public timetable/teacher audience
   service (or move audience loaders into timetable module public exports).
   Then modules can depend on notification core, and the `notifications` inbox
   module can depend on `news`/`timetable` public notification metadata without
   a cycle.
5. **Preferences ownership**: decide whether `userPreferences` stays in
   `notifications` (then theme/timetable read via notifications public API) or
   moves to a shared `preferences`/`users` package. Its columns currently serve
   notifications, theme, color scheme, timetable view/colors/group display and
   site-theme acknowledgement.

Priority: **must-have design decisions before modules with tables/notifications
are extracted**; schema migrations are medium-high risk and must be coordinated
with `drizzle.config.ts` / journal.

**Resolved decisions (updated):**

- **School module landed (now also owns cohort):** `@filcdev/module-school`
  (`id: school`, `required: false`, `dependsOn: []`,
  `routeKeys: ['cohort']`) owns school structure and people — `building`, `classroom`, `classroomType`, `cohort`, `cohortGroup`
  and `teacher` — via `./schema` and `./public` (tables + services +
  `findMissing*` helpers). `timetable` keeps timetables/lessons/substitutions/
  moved-lessons and reads school data through school's public services. The
  teacher auth hook moved into school, gated on school, registered via Chronos
  app auth hooks.
- **Cross-module FK direction:** enforced by the direction-aware scanner
  (dependent → declared `dependsOn` lower layer allowed; upward/sibling/cyclic/
  unknown rejected; kernel tables always allowed). Migration `0035` drops only
  `cohort.timetable_id → timetable` FK (column remains). Baseline **0/0
  entries, 0 stale**, no `cross-module-fk` entries (down from 14 after timetable
  extraction and 6 after final cleanup; `@filcdev/kernel/auth/avatar` holds avatar
  runtime constants, `@filcdev/api` domains and `@filcdev/ui` components/hooks/
  lib+CSS are explicit exports, and boundary tests assert real-repo export
  coverage).
- **Kiosk module landed + kiosk/news resolved:** `@filcdev/module-kiosk`
  (`id: kiosk`, `required: false`, `dependsOn: []`, `routeKeys: ['kiosk']`) owns
  the `kiosk` table, contract/schemas from `@filcdev/api`, handlers, `./public`
  (`validateKioskIds` + table), env fragment, `./locales`, `./ui` (admin code
  route `/admin/kiosks` + nav/hooks/dialog). `@filcdev/module-navigator`
  consolidates schemas/3D/server/Iris admin/kiosk navigator UI (former
  `navigator-schemas`/`navigator-3d` deleted); module-kiosk keeps TV + kind
  extension registry, `apps/kiosk` is a thin shell; `nav-kiosk-ownership`
  resolved; baseline 0/0, 0 stale; `module-shims.json` is empty. Notifications
  extraction landed as `@filcdev/module-notifications` (10th package) with
  engine/preview decoupling, moved UI code routes/pages and locales, moved
  timetable audience helpers, updated app-local dependsOn (news/timetable/
  doorlock), no OpenAPI/migration change. News extraction landed as
  `@filcdev/module-news` (11th package) owning news tables/contract/handlers/
  public (`newsNotifications` + preview registration)/env delays/UI code routes
  (`/admin/news/announcements`, `/admin/news/system-messages`, public `/news`)
  and locales; `kioskFeed` owns former kiosk.news procedures with unchanged
  `/kiosk/news` HTTP paths/operationIds/tags/schemas/auth (RPC path
  `orpc.news.kioskFeed.*`, kiosk manifest stays `dependsOn: []`); OpenAPI
  regenerated (also carried prior branch drift/reordered `/kiosk/news` blocks);
  no schema/migration change (`db:generate` no changes). Shared kernel
  storage/values and Iris runtime helper moves (filter-combobox,
  delete-confirm-dialog, row-actions, table-toolbar, cohort, broad i18n hook);
  `SystemMessagesDialog` (later removed as dead code in final cleanup). Doorlock extraction
  landed as `@filcdev/module-doorlock` (12th package: contract/handlers/socket
  public surface + notifications/jobs/5-table schema/merged wire schemas/UI
  code routes `/admin/doorlock`, `/devices`, `/cards`, `/logs` + self `/cards`
  and locales; `device-socket` no longer imports app index; app dispatches WS/
  registers socket server preserving 403/401/request-id/audit/ignored-when-
  disabled; shared CSV moved to `@filcdev/kernel/csv`; no OpenAPI/migration/
  shim change; baseline 14/14; full verify + test pass with 17 tasks). Timetable
  extraction completed as `@filcdev/module-timetable` (13th and last feature
  package; see its resolved inventory note above): OpenAPI regenerated with
  paths/tags/operationIds preserved and known `deleteNewsAnnouncementsByIdImage`
  divergence, no schema/migration change, baseline 14 → 6 → 0/0 after final
  cleanup, package tests 46 pass/9 files, full verify + test pass with 18 tasks
  incl. 13 e2e; no app-local modules remain. Final cleanup moved
  avatar runtime constants to `@filcdev/kernel/auth/avatar`, made `@filcdev/api`
  domain and `@filcdev/ui` component/hook/lib exports explicit, added
  real-repo export coverage tests, and deleted dead `SystemMessagesDialog`,
  `user-card-list.tsx` and the empty notifications UI test directory. Shared
  Iris `Lazy`, `PermissionGuard`, `QueryBoundary`, `PageHeader`, `EntityTable`,
  settings-dialog-store (plus navbar-slot etc.) live in
  `@filcdev/iris-runtime/components/*`.
- One global migration stream is the adopted policy (per-module journals
  deferred). `userPreferences` now lives in kernel with field-definition
  extension points, though its cross-domain column ownership is still open.

**Still pending:** `userPreferences` cross-domain column ownership, per-module
docs, the OpenAPI `deleteNewsAnnouncementsByIdImage` divergence, and no manual
browser pass beyond build/e2e. Notification core/engine, storage/values and
avatar runtime constants are moved; all feature modules are packaged, only
no app-local modules remain, and final cleanup resolved the last
baseline debt (0/0, 0 stale) and removed dead code. The old
`news/utils/kiosks.ts` private-import follow-up is obsolete.

#### D. Shared runtime helpers still in `apps/chronos/src/utils`

To keep module packages free of app aliases (`@/…`) and avoid copying code,
move or expose these before extracting modules that use them:

- `utils/notifications/*` — central runtime for news, timetable, doorlock and
  notifications; see C.4. **must-have blocker** for those modules.
- `utils/storage/s3.ts` — used by news, kiosk, users; move to a shared storage
  package or kernel (env S3 config lives in kernel env today). **must-have** for
  news/kiosk/users.
- `utils/avatars.ts` — used by users and app authentication; depends on S3 and
  `@filcdev/api/domains/users` (domains must move first). **must-have** for
  users/auth neat extraction.
- `utils/date.ts` (`toDateOnlyString`) — uses kernel env/time-zone; used by
  dashboard/timetable. Small; move to kernel/time-zone or shared helper.
  **must-have** for dashboard/timetable.
- `utils/values.ts` (`diffActivity`) — used by doorlock/news/timetable/users
  audit logging; move to kernel audit or a shared module-safe package.
- `utils/csv.ts` — used by doorlock/timetable exports; move to a shared
  package or each module if duplication is avoided.
- `utils/postgres.ts` (`someErrorCause`, `isUniqueViolation`) — used by
  kiosk/navigator/roles; move to kernel/database helpers.
- `utils/collections.ts` (`distinctIds`) — timetable/notifications; small
  shared helper.
- `utils/teacher-email.ts` — timetable import/auth; coordinate with auth hooks
  or timetable public helper.
- app middleware/base: module handlers currently use `base` from `@/orpc`
  (bound to the full `appContract`); each extracted handler must switch to
  `implement(moduleContract).$context<ChronosContext>()` like the moved modules.
  `middleware/wifi.ts` is built on app `base`; module-local guards should be
  built on the module contract implementer or a kernel guard factory.
  `middleware/rate-limit.ts` stays app-level global.

Priority: **must-have per first consumer**; moving small helpers to kernel is
low risk and best done in Wave 0.

#### E. Drizzle migration layout and runtime schema composition

Current observed state:

- `apps/chronos/drizzle.config.ts` globs
  `packages/kernel/src/database/schema/*.ts`,
  `packages/modules/*/src/server/schema.ts`, and
  `apps/chronos/src/modules/*/schema.ts`.
- `packages/kernel/src/db.ts` constructs `db` with `coreSchema` only
  (`apiKeySchema`, `authenticationSchema`, `authorizationSchema`) and
  re-exports `prepareDb`; `apps/chronos/src/database/index.ts` simply re-exports
  `prepareDb`.
- `apps/chronos/src/modules/schemas.ts` merges only the remaining app module
  schemas; moved package module tables (`activity_log`, `bug_report`) are not in
  the runtime Drizzle schema map. Normal `db.select/join` works; relational
  `db.query.*` would not see package/module tables until registered.
- Migrations are one global journal at
  `apps/chronos/src/database/migrations` (SQL files `0000`..`0032`; `bug_report`
  in `0012`, `activity_log` in `0026`). Never hand-edit generated SQL.

Required work:

1. Make runtime schema composition include every enabled/compiled module's
   `./schema` (exported as named schema map) without creating cycles. Keep
   schema maps leaf-only (no notification handlers/db imports). `prepareDb`
   should accept the migrations folder/registry as needed.
2. Keep the single global migration stream while tables still have
   cross-module FKs/shared ownership; generate migrations from the full schema
   glob and verify no unintended diff. Per-module migrations are a later
   addition (see §4) and need the module registry/state design first.
3. Update `AGENTS.md`/architecture text and drizzle config ownership together;
   add a verify check that every module package `./schema` is discovered and
   does not import runtime handlers.

Priority: **must-have immediately before adding a table to a module package**
(schema map composition), moderate risk; migration split is optional later.

**Resolved/current state:** the single global migration stream is adopted, and
`drizzle.config.ts` globs kernel, `packages/modules/*/src/server/schema.ts` and
app-local module schemas. `apps/chronos/src/modules/schemas.ts` collects the
runtime module schema map and is verified by the boundary check; `db` is still
built from kernel `coreSchema` only, so passing the module schema map into the
Drizzle instance remains pending for relational `db.query.*`. Schema files are
leaf-only except lower-layer `./schema` imports directly declared in
`dependsOn`; the FK check is direction-aware (dependent → declared lower-layer
`dependsOn` allowed; upward/sibling/cyclic/unknown rejected; kernel tables
always allowed). `@filcdev/module-school` has landed owning `building`,
`classroom`, `classroomType`, `cohort`, `cohortGroup`, `teacher` via
`./schema` + `./public`; migration `0035` drops only the
`cohort.timetable_id → timetable` FK while keeping the column; timetable reads
school data via public services. Per-module migrations/failed-boot isolation
are deferred.

#### F. Runtime module registry, state and UI gaps

- Module manifests currently have only `id`/`required`; app `Module` type has
  `jobs`/`notifications`; `apps/chronos/src/modules/index.ts` lists only five
  app modules; `router.ts` and `packages/api/src/contract/index.ts` import
  modules explicitly; there is no `dependsOn`, route/contract key, runtime
  state, feature flag or dependency enforcement.
- `apps/iris` has no module UI packages yet; `packages/iris-runtime` exists in
  the working tree (created by the UI child) with `configureIrisRuntime`,
  `getIrisRuntime`, `createIrisApiClient`, `prefetch`, permissions,
  date-locale, use-sortable and shared components. The bug-report UI move is in
  progress. No thin-route/code-route convention is finalized.

Priority: design/schema in Wave 0, implement before enabling runtime toggles or
splitting UI.

**Resolved:** manifests carry `{ id, required, dependsOn, routeKeys }` and are
listed in `apps/chronos/src/modules/manifests.ts`; runtime `jobs`/`notifications`
merge through `modules/index.ts`; `module_state` persistence + gated surfaces
(`moduleGate`, cron, notification dispatch, WS, unsubscribe HTML) implement
`MODULE_DISABLED` with no dependency cascade, required locks and
deployment-unavailable forcing; the state cache is multi-instance read-through
with a short TTL and local toggles apply after commit. The `modules` admin API
(`module-admin`, required) exists. `packages/iris-runtime` matured and the
convention is settled as **code-based module routes** (`IrisModuleRouteFactory`
mounted with `mountModuleRoutes` in `apps/iris/src/router.tsx`); bug-report,
`theme`, `kiosk`, `wifi` and `navigator` are the implemented UI pilots. The Iris
`/admin/modules` flags page is landed as app-local core-admin composition (file
route, not a module-owned code route). Module `./locales` fragments landed for
`bug-report`, `theme`, `kiosk`, `wifi` and `navigator` (merged via
`mergeModuleLocales`); other modules still use Iris locale trees. Shared Iris
`Lazy`, `PermissionGuard`, `QueryBoundary`, `PageHeader`, `EntityTable`,
navbar-slot, confirm-provider, relative-time and table-header-row are exported
from `@filcdev/iris-runtime`. Remaining: extraction of other modules'
UI/locales.

### 2.2 Recommended extraction order

Ordering is dependency-first, risk-second:

**Wave 0 — Foundation and blockers**

1. Finish and validate the kernel audit port (audit child) and make it the only
   audit dependency for modules; keep `activity-log` as sink/router/middleware
   implementation. Update docs/tests in coordination with that child.
2. Move shared helpers needed by multiple modules to kernel/shared packages
   (`date`, `values`, `postgres`, `csv`, `collections`, storage/S3; prepare
   avatars after domains move).
3. Move wire domains for the first targets into module `./schemas` (or decide a
   shared domain package) and establish the module package template + explicit
   exports (no `@filcdev/api` dependency in module packages).
4. Add the boundary/manifest validation script and wire it into root
   `bun run verify` (see §3/§4), so each extraction is guarded.
5. Make the module registry/manifest shape (id, required, dependsOn, route,
   jobs, notifications) and decide the runtime schema composition; fix runtime
   schema registration and verify `drizzle.config.ts`.
6. Record decisions for shared campus/kiosk/preferences ownership, notification
   core package, auth hook registration and `@filcdev/api` composition.

**Wave 1 — Easy leaf extractions (after Wave 0 domain/audit/helper moves)**

1. `theme` — **Done:** extracted to `@filcdev/module-theme` with schema,
   contract, handlers, wire schemas, admin UI code route and nav metadata.
2. `api-keys` — small no-schema admin module; needs kernel user/api-key schema
   and permission/audit conventions. Good pilot for non-schema module package.
3. `roles` — small no-schema module over kernel RBAC; depends on decision
   whether roles remains a module package vs kernel administration.
4. `users` — medium; move `avatars`/S3/domains/users first; touches auth hooks
   only indirectly (app auth can consume public module helpers or move hook).
5. `cohort` (merged into school) / `dashboard` — wait for timetable schema/public helpers package
   (see Wave 2) or extract their read logic against a public timetable service;
   by themselves they are tiny.

**Wave 2 — School/timetable foundation, then dependents**

1. **Schema-first school + timetable packages:** **school landed**
   (`@filcdev/module-school`, `routeKeys: ['cohort']`, owns `building`,
   `classroom`, `classroomType`, `cohort`, `cohortGroup`, `teacher` via
   `./schema` + `./public` plus the cohort contract/router/schemas) with
   migration `0035` dropping only `cohort.timetable_id →
timetable` FK (column remains). Remaining: extract timetable's schema
   (timetables/lessons/substitutions/moved-lessons) with public schema/helpers
   (`active`, weekday helpers) without moving all handlers yet; timetable reads
   school data via school's public services, and any cross-module FK must point
   from dependent to declared `dependsOn` lower layer (direction-aware scanner
   already enforced).
2. `cohort` and `dashboard` become straightforward packages against school/
   timetable public surfaces.
3. `navigator` — package CRUD/graph/transfer/translations against school/timetable
   public surface; UI extraction can follow the code-route conventions.
4. Notification core split (types/engine/queue/providers/audience helpers) so
   `news`, `timetable`, `doorlock` no longer import app `utils/notifications`;
   then extract notification handlers with their owning modules.

**Wave 3 — Notification hub and medium dependencies**

1. `notifications` module package (inbox/preferences/FCM/settings/unsubscribe
   surface + module jobs); resolve `userPreferences` ownership and auth
   user-create hook first. `news`/`timetable` may need to be packages or public
   builders available for the settings/test routes and builders.
2. `kiosk` and `news` in the same slice because of their current
   bidirectional dependency; decide shared kiosk registry or split kiosk feed
   functions. Both have medium UI complexity and public endpoints.
3. `wifi` — **Done:** extracted end-to-end to `@filcdev/module-wifi` with
   contract/schemas/handlers/six-table schema/env/public (auth hook/jobs/
   services)/locales and full admin+self UI code routes; `CHRONOS_WIFI_ENABLED`
   remains the deployment kill switch over module state.

**Wave 4 — High-risk/large modules**

1. `doorlock` — resolve app `server`/WebSocket integration (module needs a
   socket registration hook or kernel transport service), audit v2 non-RPC
   coverage and notification core; then package schema/handlers/device socket
   and UI.
2. `timetable` full handlers/import/export/notifications/UI — largest surface,
   depends on timetable schema/campus, notification core, auth hook, cron
   registry, UI runtime; extract incrementally (schema/public first, then
   handlers by subdomain, then UI).
3. `notifications`/`news`/`doorlock` UI and locale moves continue alongside
   their backend packages under the Iris runtime conventions.

**Wave 5 — Iris UI extraction (parallel with backend waves where possible)**

- UI child first finishes `@filcdev/iris-runtime` and bug-report UI, then
  module UI subpaths can follow the same module order. UI extraction must not
  block backend extraction; the UI package imports module `./schemas`/`./ui`
  and `iris-runtime`, not app aliases.

---

## 3. Module authoring checklist

Use this checklist for every new `packages/modules/<id>` package.

### 3.1 Package scaffold and exports

> **Superseded checklist:** the current practical recipe is
> [module-authoring.md](../module-authoring.md). The historical table below has
> resolved entries marked inline.

- Directory `packages/modules/<id>`, package name `@filcdev/module-<id>`,
  `private: true`, `type: "module"`, extends `@filcdev/tsconfig/node.json`
  (UI subpath needs a React/Vite-capable tsconfig or separate package if JSX
  compilation differs).
- Explicit subpath exports only; no `./*` wildcard. Required/expected exports:

| Export                           | Responsibility                                                                   | Rules                                                                                                                                                                                                                                                          |
| -------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `./contract`                     | oRPC contract fragment for the module                                            | Uses `@filcdev/kernel/contracts/*` primitives (`filcRoute`, `listResponse`, `apiErrors`), imports own `./schemas`; no app imports. **Resolved:** install `oc.errors(apiErrors).router(...)` once here; `appContract` only mounts contracts.                    |
| `./manifest`                     | Static module metadata                                                           | **Resolved:** exactly `{ id, required, dependsOn, routeKeys }`; runtime `jobs`/`notifications` stay in the app `Module` wrapper (`_module.ts`). Manifest is pure/importable without db/notification cycles; schema stays separate and leaf.                    |
| `./router`                       | Plain object literal mirroring contract nesting                                  | Handlers built from `implement(moduleContract).$context<ChronosContext>()`; never `base.router`; no app `@/orpc`; mounts only module procedures.                                                                                                               |
| `./public`                       | Stable cross-module service API                                                  | Only intentional exports used by other modules (e.g. query/authority helpers, `recordActivity` style services, auth hook registrations). Other modules import only this subpath, never private files or raw schemas unless schema is explicitly public/shared. |
| `./schema`                       | Drizzle table map for module-owned tables                                        | Leaf imports only kernel/helpers/shared schema; export named schema map; merged into runtime schema composition; no notifications/jobs imports.                                                                                                                |
| `./schemas` (and/or `./domains`) | Wire zod schemas/types shared by contract, handlers and UI                       | Moved from `@filcdev/api/src/domains/<domain>`; hand-written; no Drizzle imports.                                                                                                                                                                              |
| `./ui`                           | Iris module UI contribution                                                      | React components/hooks/route metadata/locales (or separate `@filcdev/module-<id>-ui` if server package should stay React-free); imports `@filcdev/iris-runtime` and `@filcdev/ui`, not app aliases; see §4.                                                    |
| `./middleware`                   | Only if the module contributes a named middleware (e.g. activity-log `auditLog`) | **Resolved:** removed from `activity-log`; it exports `auditLog` from `./public`, and no module exports `./middleware`.                                                                                                                                        |
| `./locales`                      | Optional per-module en/hu fragments                                              | If not bundled under `./ui`; keys merge into Iris i18n (see §4).                                                                                                                                                                                               |

- Package dependencies: `@filcdev/kernel` (`./contracts/*`), `zod`,
  `@orpc/contract/server`, `drizzle-orm` (only if tables/handlers need it),
  and other modules only via declared `dependsOn` public exports. Do **not** add
  `@filcdev/api` as a dependency of a module package. Keep tests/dev deps local.
- Tests: module-local tests (`bun test`), especially pure helpers, audience
  logic, contract/schema invariants; unit tests mock package specifiers
  (`@filcdev/kernel/db`, `@filcdev/kernel/env`), not app aliases.
- Docs: add `docs/modules/<id>.md` (or package README) listing id/required/
  dependsOn, tables, procedures/permissions, jobs, notifications, non-RPC
  surfaces, UI routes/nav/locales, and migration notes.

### 3.2 Manifest fields and semantics

**Resolved:** `ModuleManifest` lives in `@filcdev/kernel/module` and fields
are exactly `id`, `required`, `dependsOn`, `routeKeys` (validation rejects any
extra/missing field); runtime `jobs`/`notifications` are in
`apps/chronos/src/modules/module.ts`'s `Module` wrapper, not manifest fields.
The historical field sketch below is kept for context.

Define one shared `ModuleManifest` type in a shared package (kernel or a small
`@filcdev/modules` metadata package) with at least:

| Field           | Meaning                                                                                                                                                                                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `id`            | Stable module identifier (`health`, `timetable`, …); also logger category and module-state key. Cannot change without state migration.                                                                                                                                   |
| `required`      | Required modules cannot be disabled or omitted from contract/router boot; optional modules can be disabled only when dependencies allow.                                                                                                                                 |
| `dependsOn`     | Module ids this module requires at runtime/schema/UI; must be a DAG, no unknown ids, no self/cycles; validated at build/verify and boot. Declare every cross-package dependency, including schema/public service dependencies.                                           |
| `route`         | Contract/router mount key (and/or route prefix/metadata needed by registry composition); keeps contract key and `appContract`/router literal aligned.                                                                                                                    |
| `jobs`          | Scheduled job contributions (`name`, `cron`, `callback`/loader) registered only when the module is enabled and dependencies satisfied. Jobs must not force schema imports into the manifest if that creates a cycle; use a runtime setup export/lazy callback if needed. |
| `notifications` | Notification handler contributions owned by the module (type, build/getAudience/getDelay/preferenceKey), registered only when enabled. Notification type union/audience types live in the shared notification core.                                                      |

Additional conventions:

- Keep `manifest.ts` free of `db`/engine side effects so the registry generator
  and dependency checker can import it safely. If job/notification callbacks
  pull runtime modules, move the runtime registration into `./setup` (or
  `./module`) and keep manifest descriptors/lazy entries cycle-free; document
  the choice for whichever `ModuleManifest` shape is adopted.
- `route`/contract key must match `packages/api/src/contract/index.ts` and
  `apps/chronos/src/router.ts` until those are registry-generated; a checker
  fails if they drift or duplicate.
- Module-owned env vars belong with the module (or are explicitly listed in
  its docs); do not add new module-specific env to kernel `env.ts` without
  noting the module dependency.

### 3.3 Boundary rules (enforced by script in verify)

1. **No private imports**: imports into another workspace must use its
   `package.json` exports; no `@filcdev/module-x/src/...`, no relative paths
   crossing package roots, no `@/` aliases inside packages.
2. **No app imports from packages**: packages never import `apps/*`; apps use
   packages/contracts/public exports.
3. **No kernel → module imports**: `packages/kernel` may not depend on
   `@filcdev/module-*` or app code. Kernel contains only shared identity/RBAC,
   db/env/http/logger/time/guards/context/audit port and core helpers.
4. **No module → `@filcdev/api` imports**: module packages depend on
   `@filcdev/kernel` (`./contracts/*`), module public packages and their own
   `./schemas`; composition packages may depend on module contracts.
5. **No undeclared cross-module dependency**: module A may import module B only
   through B's `./public`/explicit shared exports and only if `dependsOn`
   includes B; dependency graph is acyclic.
6. **No cross-module FKs**: `./schema` tables must not declare
   `.references()` to another module's table; shared entities (campus, kiosk
   registry, preferences) belong in a shared owner. Module schema imports should
   be limited to kernel/helpers/shared schema; check this in the boundary script.
7. **No app-global middleware/base in modules**: module router uses its own
   `implement(contract).$context<ChronosContext>()`; app-wide middleware
   (`rateLimit`, `auditLog`) is composed in the app/registry, not imported from
   app aliases by modules.
8. **No duplicate/conflicting exports**: no wildcard exports on new packages;
   package `exports` must include the standard subpaths (or explicitly justify
   absent ones); no `@filcdev/api` wildcard imports in new code.
9. **Tests and generated files**: tests use package specifiers; generated files
   (OpenAPI, migrations SQL, routeTree) are regenerated, never hand-edited.

Add a root script (e.g. `bun run modules:check` / `scripts/check-modules.ts`)
and run it in `bun run verify`:

- validate all `packages/modules/*/package.json` names/exports and that each
  `./manifest` declares a valid DAG (`required`, `dependsOn`, `route`);
- scan imports for forbidden specifiers (`@/`, `apps/`, private module paths,
  kernel→module, module→api, cross-module FK/private schema);
- validate module package dependency graph against `dependsOn`;
- optionally generate/check `module registry` output (see §4) so
  contract/router/schema lists cannot silently drift.

### 3.4 Contract, error and permission conventions

- One procedure per endpoint; `method`, `path`, `operationId`, `tags`,
  `successStatus`, `auth` come from `filcRoute`; operation metadata/path is
  client-visible and not free to rename. No custom OpenAPI extensions.
- `.input` is one flat object (params + query/body together) matching wire
  names; `.output` is mandatory. Response shapes: list `{ items, total }` via
  `listResponse`, single entity unwrapped, delete `{ id }` or `{ ok: true }`
  with 200 (no 204); timestamps `z.date()`, dates `z.string()`, ids
  `z.uuid()` when columns are uuid, `z.string()` for text ids.
- Error codes/status/messages only in `@filcdev/kernel/contracts/errors` (`apiErrors`); throw
  through `@filcdev/kernel/http` helpers (`notFound`, `conflict`, `badRequest`,
  `forbidden`, `unauthorized`, `badGateway`, `serviceUnavailable`) or handler
  `errors.<CODE>(...)`. Clients branch on `ORPCError.code`/`isDefinedError`.
- Permissions are canonical constants from `@filcdev/kernel/contracts/permissions`; never
  inline literals in guards or UI. If a module needs new permissions, add to
  the shared vocabulary and plan the roles data migration note because
  permissions are stored in `roles` and gated by `requireAuthorization`.
- Guards: `requireAuthentication` / `requireAuthorization(permission)` from
  `@filcdev/kernel/guards`; module-specific guards (e.g. wifi enabled) should
  use module/kernel helpers, not app `base`.
- Logging: module logger `getLogger(['chronos', '<id>', ...])`; structured
  properties only, include `context.requestId`; no silent catches; log errors
  and `captureException` when a failure reaches users/alerts.
- Contract migrations: after any contract change run
  `bun run openapi:generate` in `apps/chronos` and keep
  `bun run openapi:check` green; never edit `openapi/chronos-openapi.json` by
  hand.

### 3.5 Audit logging rule for mutations

- Every successful oRPC `POST`/`PUT`/`PATCH`/`DELETE` is covered by the global
  audit middleware (`@filcdev/module-activity-log/middleware` -> kernel audit
  port), which writes a generic row when the handler did not record explicitly.
- Domain mutations should call the kernel audit port (`recordActivity` /
  `recordAuditEvent` from `@filcdev/kernel/audit` in the current v2 work, or the
  documented kernel audit export once finalized) for richer
  `action`/`entityType`/before-after metadata. Explicit recordings mark the
  request state so the middleware does not duplicate; branches without a record
  still get the automatic fallback.
- Never record raw request/response bodies, tokens, secrets, file payloads or
  passwords; metadata must be minimal and JSON-safe.
- Mutations outside oRPC (cron jobs, doorlock WebSocket, unsubscribe HTML,
  scripts) bypass the middleware: use the kernel audit port with an explicit
  `withAuditContext`/actor type (`system`, `device`, `service`) and request/
  correlation id; include `requestId` when present. Audit v2 outcome support
  (`success`/`failure`/`denied`) should be used where denied/failed attempts
  must appear; coordinate with the audit child.
- Activity-log persistence is owned by the activity-log module (it registers the
  audit sink); other modules must not import activity-log for recording or write
  `activity_log` directly.

---

## 4. Best-practice additions during the reorg

Marked **Must-have** (needed for a safe, enforceable module system) or
**Optional** (valuable, can follow the first extraction waves).

### 4.1 Kernel audit port — **Must-have** (**Resolved**)

> **Resolved:** implemented in `@filcdev/kernel/audit` (`recordActivity`,
> `recordAuditEvent`, `withAuditContext`, `withAuditCommit`, sink registration,
> metadata sanitization) with `activity-log` as persistence/wire/query only.
> Automatic middleware covers oRPC mutations; cron, doorlock WS, unsubscribe
> HTML, `/api/auth/*` (adapter) and CLI scripts (seed/reset/import-navigator)
> are audited. Remaining caveats: pre-session auth uses anonymous `service`
> actor, CLI audit lacks automated integration tests, no outbox/retry/retention,
> future tx callers must use `withAuditCommit`.

- Current working tree adds `packages/kernel/src/audit.ts` and exports
  `./audit`: `AuditEvent`/`AuditContext`/`AuditOutcome`/`AuditActorType`,
  `registerAuditSink`, `withAuditContext`, `auditContextFromRequest`,
  `recordAuditEvent`, compatible `recordActivity`; activity-log adapts its
  schema/record/middleware/router around it; Chronos mutation callers import
  `@filcdev/kernel/audit`.
- Finish/validate with the audit child: ensure tests and `bun run verify` cover
  kernel sink registration, middleware auto-fallback, non-RPC (cron/WS/HTML)
  context propagation and outcome/denied behavior; update
  `packages/modules/activity-log` public exports/tests as needed; document the
  single import path in `AGENTS.md`/module checklist.
- Risk: medium (audit is cross-cutting and writes every mutation); coordinate
  before any module extraction relies on the old activity-log import.
- Order: Wave 0, concurrently with helper moves.

### 4.2 Runtime feature flags / module state with dependency semantics — **Must-have** (**Resolved**)

> **Resolved:** implemented as `module_state` + kernel module runtime + admin
> `modules.list`/`modules.update` API. Policy choices: no dependency cascade
> (enabling fails `CONFLICT` listing every disabled dependency; disabling is
> refused while enabled dependents exist), required modules locked on,
> deployment kill switch (`CHRONOS_WIFI_ENABLED=false`) forces wifi unavailable
> and non-togglable, disabled modules answer `MODULE_DISABLED` (403,
> `{ moduleId }`), and non-oRPC surfaces gate on fresh state. State cache is
> DB read-through per replica with a TTL, refreshed before gated checks;
> local toggles apply after commit. The Iris `/admin/modules` flags UI is
> landed as an app-local core-admin file route (`routes/_private/admin/modules.tsx`,
> `packages/modules/modules/src/ui/*`, permission `modules:manage`)
> showing state/dependencies/dependents/blocker reasons and toggling
> `modules.update`; it is not a module-owned code route.

- Extend the manifest/registry with runtime state: a persistent module-state
  table/record (or env/config overlay) keyed by manifest `id`, defaulting from
  `required`; `dependsOn` enforced transitively.
- Rules:
  - unknown/cyclic dependencies fail verification and boot;
  - `required` modules cannot be disabled; disabling a module that another
    enabled module depends on is rejected or cascades per documented policy;
  - disabled optional module: its jobs/notifications are not registered; its
    API procedures return a consistent disabled error (recommend a shared
    error code/status in `apiErrors`, e.g. module-disabled/service-unavailable,
    which is a contract/OpenAPI change to decide); its UI nav/routes are hidden
    or gated;
  - state changes are audited and observable; read endpoint/status for apps and
    kiosk; cache/invalidation strategy documented; existing `env.wifiEnabled`
    becomes a default/seed rather than a separate ad-hoc switch;
  - migrations/table availability for disabled modules depend on the migration
    policy in §4.4.
- Risk: medium-high because it touches contract exposure (static `appContract`
  cannot drop procedures without client type/runtime mismatch), boot order,
  DB state and UI. Decide error code and disable semantics before enabling
  toggles in production.
- Order: manifest/registry in Wave 0; state store/enforcement before optional
  module rollout (especially wifi/news/kiosk/doorlock).

### 4.3 Generated/validated module registry and boundary check in verify — **Must-have** (**Resolved**)

> **Resolved:** `bun --cwd apps/chronos run modules:check` runs in root `verify`,
> validating manifests/route-key coverage and an import/schema/package scanner
> against `apps/chronos/scripts/module-boundary-baseline.json` (ratchet: new
> violations fail, baselined debt prints a scoreboard, stale keys warn). It also
> enforces the shim registry (`module-shims.json`: every temporary re-export
> needs path/owner/removalCondition; new legacy-path uses fail immediately) and
> checks module package anatomy/exports, frontend import limits, leaf-only
> schemas and direction-aware cross-module FKs (dependent → declared `dependsOn`
> lower layer allowed; upward/sibling/cyclic/unknown rejected; kernel tables
> always allowed; lower-layer `./schema` imports permitted when directly
> declared in `dependsOn`; `./env` is an accepted optional module export).
> Baseline is **0/0 entries with 0 stale and no `cross-module-fk` items**
> (down from 14 after timetable extraction and 6 after final cleanup;
> `@filcdev/kernel/auth/avatar` holds avatar runtime constants, `@filcdev/api` domains
> and `@filcdev/ui` components/hooks/lib+CSS are explicit exports, and boundary
> tests assert real-repo export coverage). Registered shims: none
> (`module-shims.json` is empty; notification-labels moved into the
> notifications module). Contract/router literals remain explicit typed
> composition, not generated.

- One registry source from manifests (or generated JSON/TS) feeding: contract
  composition, app router composition, runtime schema map, module setup/jobs/
  notification registration, dependency/state checks and (eventually) UI
  nav/route metadata.
- The router should remain compile-time complete against `appContract`
  (`base.router({...})` or equivalent typed composition) while the registry
  prevents lists from drifting; avoid hand-maintaining five parallel lists
  (`contract/index.ts`, `router.ts`, `modules/index.ts`, `schemas.ts`,
  Drizzle glob, UI sidebar).
- Add `scripts/check-modules.ts` (or package script) and run it in root
  `bun run verify` alongside fmt/lint/typecheck/build/openapi check. Checks
  listed in §3.3, plus manifest `route`/contract key match, duplicate ids,
  export presence, dependency DAG, no wildcard exports on new modules, no
  app-alias imports in packages, and no module schema with FK to another
  module.
- Risk: low-medium (script maintenance and keeping generated artifacts in
  sync); catches the class of issues found in findings items 1–11.
- Order: Wave 0 before first new module merges; extend as registry/UI lands.

### 4.4 Per-module migrations and failure isolation — **Must-have for schema/config correctness; Optional for split migration streams**

> **Decision (resolved):** keep one global Chronos migration stream; defer
> per-module migration folders/journals and failed-boot isolation (aligned with
> research recommendation 2). `./migrations` is not an allowed module package
> export yet. The runtime schema map is collected in `modules/schemas.ts` and
> the Drizzle config globs cover packages; feeding `moduleSchemas` into `db` for
> relational `db.query` remains a small pending wiring task.

- **Must-have now**: runtime schema composition includes all enabled module
  schemas; `drizzle.config.ts` globs package/kernel/module schemas; migration
  generation uses the composed schema; verify catches missing module schema
  registration and unintended journal/SQL edits. Keep the single migration
  stream until cross-module FKs/shared tables are resolved.
- **Optional / later**:
  - per-module migration directories/journals with ordered application by
    manifest dependency and deterministic naming (e.g. `<id>/0001_...`), or
    module-tagged entries in a shared runner that records applied migrations
    per module;
  - optional module failure isolation at boot: required module failure aborts
    boot with clear logs; optional module failure logs/audits, marks module
    `failed`/unavailable, cascades to dependents, and does not register its
    jobs/handlers; if its schema was not migrated, routes answer disabled;
  - migration test/reset scripts account for module order and disabled state.
- Risk: medium-high; per-module split with cross-module FKs or shared tables is
  risky and requires migration history/backfill. Prefer resolving ownership
  first. Order: runtime schema fix in Wave 0; split/failure isolation after
  module state + campus/kiosk/preferences decisions (Wave 2+).

### 4.5 Iris runtime + module UI conventions (thin route files vs code routes) — **Must-have convention** (**Resolved: code routes**)

> **Resolved:** the convention is **code-based module routes**, not thin Iris
> file routes. A module exports an `IrisModuleRouteFactory` from `./ui/route`
> (`createRoute`/`lazyRouteComponent` under the passed layout route); Iris
> calls `mountModuleRoutes(AdminLayoutRoute, [...])` from
> `@filcdev/iris-runtime/routes` at module scope before `createRouter`.
> `apps/iris/src/routeTree.gen.ts` still owns app file routes. `bug-report`,
> `theme` and `kiosk` are the implemented pilots
> (`packages/modules/{bug-report,theme,kiosk,wifi}/src/ui/*`: pages, routes,
> hooks, dialog/components, nav metadata), with module UI using
> `getIrisRuntime`/`prefetch` and `useHasPermission` from
> `@filcdev/iris-runtime`, plus shared `Lazy`, `PermissionGuard`,
> `QueryBoundary`, `PageHeader`, `EntityTable`, navbar-slot,
> confirm-provider, relative-time and table-header-row from
> `@filcdev/iris-runtime/components/*`. App-local core-admin pages (e.g.
> `/admin/modules`) remain normal Iris file routes, not module-owned code
> routes. Locale trees live in Iris for other modules; `bug-report`, `theme`,
> `kiosk` and `wifi` export `./locales` (`src/locales/{en,hu}.json` +
> `index.ts`) merged through `mergeModuleLocales` from
> `@filcdev/iris-runtime/locales` (`admin.wifi` + `welcome.wifi*` remain in
> Iris).

Current state: `packages/iris-runtime` is being created by the UI child with
`./orpc` (`createIrisApiClient`, `configureIrisRuntime`, `getIrisRuntime`,
`prefetch`, `apiBaseUrl`), `./request`, `./permissions`, `./use-sortable`,
`./date-locale`, `./components/date-range-picker`, `./components/sort-icon`.
Iris still owns routes/routeTree.gen, app i18n resources, static sidebar/nav/
settings panes and the remaining module UI.

Recommended convention:

- **Thin route files in Iris** (recommended over code routes): keep TanStack
  Start file routes in `apps/iris/src/routes/**` as thin wrappers that import a
  module's `./ui` page component/hooks/route metadata. The thin file keeps
  `createFileRoute`, canonical property order (`params`/`validateSearch` →
  `loaderDeps` → `context`/`beforeLoad` → `loader` → `head`), prefetch through
  `iris-runtime`'s `prefetch` using `orpc`, and `PermissionGuard`; module UI
  exports the page content, hooks, form/dialog components and optional route
  descriptor (`path`, `permission`, loader prefetch function). Only `Route` is
  exported from route files (Fast Refresh rule); shared schemas live beside data
  or in module `./schemas`.
- **Why not code routes initially**: `routeTree.gen.ts` is generated from the
  filesystem, route types (`FileRoutesByTo`) and SSR data-only inheritance are
  app-level, and dynamically registering routes loses generated type safety and
  complicates TanStack Start conventions. Revisit code routes only if a plugin
  can generate typed routeTree contributions; treat as an open decision.
- **Module UI package rules**: import `@filcdev/iris-runtime` (not `@/utils/orpc`
  or app aliases); call `getIrisRuntime` inside hooks/functions, not at module
  top-level; use `@filcdev/ui` primitives and app-agnostic composition; keep
  heavy islands behind `Lazy` (charts, PDF, 3D, dialogs); follow existing
  TanStack Form/dialog/query invalidation conventions; module UI must not
  import server code, Drizzle or kernel/schema runtime.
- **API client ownership**: app configures `configureIrisRuntime({ api, orpc })`
  once (today via `apps/iris/src/utils/orpc.ts` / `@filcdev/iris-runtime`);
  module UI uses the configured runtime and `orpc.<module>...` keys. Verify
  module UI bundles do not introduce a second client.
- **Tests**: move colocated UI helper tests with module UI; keep Iris tests for
  app shell only. Verify in a browser for visual changes (per project memory:
  verify UI in browser, not just tests).
- Risk: medium; UI child owns initial runtime API/bug-report migration. Lock
  the runtime shape and one module pilot before mass migration.

### 4.6 Locales and navigation ownership — **Must-have** (partially adopted)

> **Status:** nav metadata is now a plain module export consumed by the Iris
> shell (`bug-report` exports `./ui/nav` with icon/permission/titleKey/url and
> a lazily imported `./ui/bug-report-dialog`; `theme` exports `./ui/nav` and
> `./ui/route`, with its admin page and schedule components in `./ui`). Full
> registry-driven navigation is not adopted yet. Per-module locale fragments
> (`./locales`) landed for `bug-report`, `theme`, `kiosk` and `wifi`
> (`src/locales/{en,hu}.json` + `index.ts`, merged into Iris i18n with
> `mergeModuleLocales` from `@filcdev/iris-runtime/locales`); other modules
> still use `apps/iris/public/locales/<en|hu>` and must update both languages
> (`admin.wifi` + `welcome.wifi*` remain in Iris).

- Per-module UI packages own their en/hu locale fragments (e.g.
  `./locales/en.json`, `./locales/hu.json` or exported objects) with keys
  matching existing key namespaces during migration (e.g. `siteTheme`, `roles`,
  `doorlock*`, `navigator`, `wifi*`, `bugReport`, `activityLog`, `preferences`
  where owned). Iris runtime merges fragments into i18n resources at build/init;
  shared app keys stay in Iris. Do not hand-copy module strings into both apps.
  Ensure both languages stay complete; add a check/test for missing keys.
- Module UI manifest/registry declares navigation contributions: category id/
  order, item id/path/label key/icon key, permission(s), visibility condition
  (module state/status). Iris sidebar, public navbar and settings dialog render
  from the registry instead of hardcoded arrays; replace static
  `ADMIN_UI_PERMISSIONS` with the union derived from registered UI modules and
  permissions (or explicit shared permission list where a page is outside
  modules).
- Special visibility cases (wifi admin section and public navbar entry derived
  from `/wifi/status`; dev notifications section in development) become module
  state/route visibility conditions, not ad-hoc hooks in the app shell.
- Icons: either module UI exports a component for its icon (keeps lucide imports
  with the module) or the app maps an icon key; do not make manifest metadata
  import React if manifest must stay server-importable—prefer an app-side icon
  map/registry for static metadata.
- Risk: medium; key migration can break screens if fragments/namespaces drift;
  do it with the UI child and verify both languages.
- Order: with `@filcdev/iris-runtime` and bug-report pilot, before mass UI
  extraction.

### 4.7 Observability context propagation — **Must-have** (mostly adopted)

> **Status:** kernel audit v2 carries request id/source/outcome/actor type;
> cron jobs run under system audit context and record `cron_job` run rows;
> doorlock WebSocket audits handshake/card events as `device`; unsubscribe HTML
> audits with request id/IP/user agent; `/api/auth/*` mutations go through the
> auth audit adapter. Module loggers use `getLogger(['chronos', id, ...])` and
> include `context.requestId`; app configures LogTape once.

- Keep `context.requestId` in every Chronos handler/module log line (structured
  property, never interpolated) and in error-boundary logs; module logs use
  `getLogger(['chronos', id, ...])`.
- Extend audit context with `requestId`, `source`, actor type and outcome as in
  kernel audit v2; automatic middleware, explicit `recordActivity`, audit sink
  and logs must agree on the correlation id.
- Non-oRPC surfaces outside the adapter interceptor need explicit context:
  - `GET /api/auth/*` (better-auth) and `/api/notifications/unsubscribe` HTML
    mint/echo `x-request-id`; log it with attributes (unsubscribe already does;
    auth path should log request failures with request id where possible);
  - doorlock WebSocket: device id + connection/correlation id on logs/events,
    audit events with `actorType: 'device'`, `source: 'doorlock-ws'`;
  - cron jobs: generate a run/correlation id per job invocation, wrap in
    `withAuditContext`/logger properties, propagate to jobs/notifications;
  - notification queue/delivery: carry originating request/job id in
    metadata/logs (without leaking secrets) and include it in failures so
    client reports can be joined to Chronos lines;
  - scripts/imports (`database/scripts/*`) log request/run id and audit source
    when they mutate data.
- Module packages should not configure their own logger sinks; app configures
  LogTape once and modules obtain child categories. Sentry user/context is
  attached per request (`resolveCaller`) and module errors reaching a user
  should `captureException` where appropriate.
- Risk: low-medium; easy to miss in non-RPC paths; include in module checklist
  and review diffs.

### 4.8 AGENTS/docs updates — **Must-have**

> **Resolved in this pass:** `AGENTS.md` documents the modular package
> architecture/rules and links the practical
> [module-authoring.md](../module-authoring.md); stale paths/references were fixed,
> and `docs/architecture.md` was refreshed to the current repo shape/paths.
> **Still missing:** per-module `docs/modules/<id>.md` pages (remaining doc
> debt).

Update with each wave (coordinate with concurrent children so edits do not
conflict):

- `AGENTS.md`: repo shape includes contract primitives in `@filcdev/kernel/contracts/*`, plus `@filcdev/kernel`,
  `@filcdev/module-*`, `@filcdev/iris-runtime`; replace stale references to
  deleted paths (`packages/api/src/errors.ts` -> `packages/kernel/src/contracts/errors.ts`,
  `@filcdev/api/permissions` -> `@filcdev/kernel/contracts/permissions`, app
  `@/utils/http` -> `@filcdev/kernel/http`, old `_module.ts`/app `Module`
  instructions -> manifest/registry rules); add module authoring checklist,
  boundary rules, audit port rule, runtime module state/feature flags, UI thin
  route/locales/nav conventions, `bun run modules:check` in verify, drizzle
  schema composition globs.
- `docs/architecture.md`: refreshed to include `rpc`/`kernel`/`modules/*`/
  `iris-runtime`, module layout/gating/audit, current paths and shared Iris
  components/locales; keep it current as remaining modules extract.
- `docs/modules/<id>.md` per module: manifest, dependencies, tables/migrations,
  API/permissions, jobs/notifications, UI routes/nav/locales, audit/non-RPC
  surfaces, test commands.
- `docs/modularization-findings.md` stays a historical findings log; this plan
  is the forward-looking companion. Record decisions in the relevant docs when
  made (especially ownership, registry, migrations, runtime flags).
- Risk: low; docs drift quickly under concurrent work, so update in the same
  change as each extraction and mention concurrent audit/UI child changes.

---

## 5. Open decisions and risks

Status key: **Resolved** (decision made and implemented), **Pending** (still
open). Historical wording is kept where useful.

1. **Audit v2 completion — Resolved.** Kernel audit port, middleware flow,
   outcome/denial handling, redaction and non-RPC coverage (cron, WS, HTML,
   `/api/auth/*` adapter, CLI scripts) are implemented. Remaining caveats:
   anonymous `service` actor for pre-session auth events, no automated CLI
   audit integration tests, no outbox/retry/retention, and future transactional
   callers must use `withAuditCommit`.
2. **`@filcdev/api` fate — Resolved.** Kept as the deliberate composition/client
   package. Apps may import module `./ui`, `./schemas`, `./locales` directly;
   module server code is never imported by apps. No wildcard exports remain:
   existing domains (`admin-api-keys`, `dashboard`, `modules`, `roles`,
   `users`) are explicit subpaths.
3. **Shared table ownership — School and kiosk/news resolved; preference
   columns pending.** `@filcdev/module-school` (`id: school`, `required: false`,
   `dependsOn: []`, `routeKeys: ['cohort']`) owns school structure and people
   (`building`, `classroom`, `classroomType`, `cohort`, `cohortGroup`,
   `teacher`) via `./schema` + `./public`; timetable keeps timetables/lessons/
   substitutions/moved-lessons and reads school data via public services.
   Consumers import runtime school tables from `./public` and schema FK imports
   from `./schema`. Cross-module FKs are direction-aware (dependent → declared
   `dependsOn` lower layer allowed; upward/sibling/cyclic/unknown rejected;
   kernel tables always allowed). Kiosk/news cycle resolved via
   `news/kiosk-feed.ts` (mounted under `kiosk` route key, rejects when `news`
   disabled), `news` dependsOn `['kiosk', 'school']`, `kiosk` dependsOn `[]`,
   `announcement_kiosk_mtm` FK preserved; kiosk extraction landed as
   `@filcdev/module-kiosk` (schema/contract/schemas/public/env/locales/UI code
   route `/admin/kiosks` + nav) with no migration or OpenAPI/DB changes;
   baseline 21/21, 0 stale, no `cross-module-fk` entries. Wifi extraction landed
   end-to-end as `@filcdev/module-wifi` (contract, one `./schemas` file,
   module-local handlers + `requireWifiEnabled` preserving 503 semantics except
   status, six-table `./schema`, `./env` moved from app env.ts, `./public` auth
   hook/jobs/services, `./locales`, admin+self UI code routes `/admin/wifi`,
   `/users`, `/nas`, `/speed-profiles`, `/wifi` via
   `wifiAdminRoutes`/`wifiSelfRoute` + nav; `wifiJobs` composed as wifi runtime
   `Module`; auth hook gated on fresh wifi state; old app module/middleware
   deleted) with no migration/OpenAPI/baseline diff. Navigator consolidation
   landed: `@filcdev/module-navigator` (`dependsOn: ['school','kiosk']`) owns
   schemas, 3D viewer (`./ui/viewer`), server tables/handlers/contract, 9 Iris
   admin code routes, locales and kiosk navigator config/screen; former
   navigator-schemas/navigator-3d deleted; `petrikNews` moved under `navigator`
   route key with unchanged `/kiosk/petrik-news` path/operationId/tag (OpenAPI
   regenerated; no schema/migration change). Kiosk split: module-kiosk keeps
   kiosk table/protocol/heartbeat/base config + TV/PetrikTV screen/UI/shell/
   hooks/kinds and exports `registerKioskKind`; navigator registers its kind
   with `moduleId: navigator` (disabled rejects config/create/heartbeat with
   `MODULE_DISABLED`, TV keeps working); `apps/kiosk` is a thin TanStack
   route/mount shell over module-owned TV/navigator screens. `nav-kiosk-
ownership` resolved as implemented; baseline 18/18, 0 stale,
   `module-shims.json` empty. Notifications extraction landed as
   `@filcdev/module-notifications` (10th package: contract/schemas/handlers/
   public engine+types+preferences+audience+queue+providers+cleanup+locale+
   strings+unsubscribe+preview registry+init/jobs, schema notification+
   fcmToken, moved env, explicit UI entries/locales; three Iris code routes
   under Private/Admin/Public layouts; app index keeps `/api/notifications/
unsubscribe` dispatch/gating/audit; engine takes app registry; dispatch
   gates notifications + owning handler module; `notificationsJobs` runtime
   Module; previews registered in news/timetable `_previews.ts` wired in
   `extensions.ts`; missing provider `VALIDATION`, disabled owner/notifications
   `MODULE_DISABLED`; timetable audience helpers moved into `timetable/utils`;
   local `colorSchemeSchema` parity test avoids theme dependency; app-local
   manifests news `['kiosk','notifications','school']`, timetable
   `['notifications','school']`, doorlock `['notifications']`; old app
   notifications module/utils deleted; no OpenAPI/migration change). Migration
   `0035` drops only `cohort.timetable_id → timetable` FK (column remains).
   Still pending: `userPreferences` cross-domain column ownership (table is
   kernel-owned with field registration); remaining navigator/kiosk gaps:
   kiosk layout falls back to enrollment when navigator disabled (graceful
   rejection; dedicated message later), admin kind picker still shows navigator
   when disabled but server rejects `MODULE_DISABLED`, `/navigator/` overview
   path preserves trailing slash; notifications dependsOn school for teacher-role
   email defaults (disabling school blocks enabling notifications); manual
   browser pass not separately done beyond build/e2e.
   News extraction landed as `@filcdev/module-news` (11th package: news tables/
   contract/handlers/public `newsNotifications`+preview registration/env
   delays/UI code routes `/admin/news/announcements`, `/admin/news/
system-messages`, public `/news` + locales; `kioskFeed` owns former
   kiosk.news procedures with `/kiosk/news` HTTP paths/operationIds/tags/auth
   preserved and RPC path moved to `orpc.news.kioskFeed.*`; kiosk manifest
   still `dependsOn: []`; OpenAPI regenerated; no schema/migration change;
   kernel storage/values and Iris runtime helper promotions;
   `SystemMessagesDialog`, later deleted in final cleanup). Doorlock
   extraction landed as `@filcdev/module-doorlock` (12th package: contract/
   handlers/socket public surface+notifications/jobs/5-table schema/merged wire
   schemas/UI code routes `/admin/doorlock`, `/devices`, `/logs`, `/cards` +
   self `/cards` and locales; device-socket no longer imports app index; app
   dispatches WS and registers socket server preserving 403/401/request-id/
   audit/ignored-while-disabled; shared CSV moved to `@filcdev/kernel/csv`; no
   OpenAPI/migration/shim change; baseline 14/14; full verify + test pass with
   17 tasks, 13 e2e). Timetable extraction completed as the 13th and last
   feature package (`@filcdev/module-timetable`: contract/handlers/public jobs+
   notifications+previews+preferences+import store+tables/helpers/14-table
   schema/wire schemas with local `classroomRowSchema`/env delay/full UI entries/
   admin+public code routes/locales; shared `timetable-import-store`+
   `teacher-email`/utils helpers moved; navigator dependsOn timetable and guard
   calls `findClassroomTimetableReference`; OpenAPI regenerated preserving
   paths/tags/operationIds with known `deleteNewsAnnouncementsByIdImage`
   divergence; no schema/migration change; baseline 14 → 6 → 0/0 after final
   cleanup; package tests 46 pass/9 files; full verify + test pass with 18
   tasks, 13 e2e; no app-local modules remain). Final cleanup:
   `@filcdev/kernel/auth/avatar` avatar runtime constants, explicit `@filcdev/api`
   domain exports and explicit `@filcdev/ui` component/hook/lib+CSS exports, with
   boundary tests asserting real-repo export coverage; dead
   `SystemMessagesDialog`, `user-card-list.tsx` and empty notifications UI test
   dir removed; `apps/chronos/src/modules` holds only core-admin plus shared app
   infrastructure; `module-shims.json` stays empty. Shared Iris components
   (including navbar-slot/
   confirm-provider/relative-time/table-header-row/settings-dialog-store/
   filter-combobox/delete-confirm-dialog/row-actions/table-toolbar/cohort/i18n)
   available from `@filcdev/iris-runtime`.
4. **Auth hook registration — Resolved.** Kernel `auth-hooks` lifecycle
   registry + `preferences` field registry and `preferences-store`; module hooks
   register in `apps/chronos/src/modules/auth-hooks.ts` and preference fields in
   `preferences.ts`, composed before auth serves requests. App auth no longer
   imports module tables.
5. **Notification core boundary — Resolved.** `@filcdev/module-notifications`
   owns the engine/types/preferences/audience/queue/providers/cleanup/locale/
   strings/unsubscribe/preview registry/init/jobs publicly; `initializeNotificationEngine(modules)`
   takes the app registry, dispatch gates notifications + owning handler module,
   previews register from news/timetable `_previews.ts` wired in
   `modules/extensions.ts`, and timetable audience helpers moved into
   `timetable/utils` (`lesson-audience`, `substitution-teacher`,
   `teacher-audience`). App-local manifests now point at `notifications`
   (news also kiosk+school; timetable school; doorlock notifications).
   Remaining: `userPreferences` cross-domain columns open; notifications
   dependsOn school for teacher-role email defaults.
6. **Module scope — Resolved.** One package per real feature module; small
   kernel-adjacent admin/view modules (`roles`, `users`, `api-keys`,
   `dashboard`, plus `module-admin`) are grouped under
   `apps/chronos/src/modules/core-admin/<id>/` as app-local core-admin
   composition (each keeps `_manifest.ts`/`_router.ts`/handlers; contracts/wire
   schemas stay in `packages/api`). manifests.ts lists them and the scanner
   discovers nested grouped manifests recursively. Checker enforces route-key
   ownership, not one package per key.
7. **Runtime module state — Resolved.** `module_state` table + kernel runtime +
   `modules.list`/`modules.update` API; `MODULE_DISABLED` (403, `{ moduleId }`)
   with static `appContract` kept; no dependency cascade (enabling rejected
   with all disabled dependencies, disabling rejected with enabled dependents);
   required locked; `CHRONOS_WIFI_ENABLED=false` forces wifi unavailable;
   multi-instance read-through TTL cache; gating covers oRPC, cron,
   notifications, WS and unsubscribe. The Iris `/admin/modules` flags UI is
   landed as app-local core-admin composition (Iris file route, permission
   `modules:manage`, blocker reasons, toasts/invalidation); it is not a
   module-owned code route.
8. **Per-module migrations and failure isolation — Resolved (keep single
   stream, defer split).** One global migration stream; no per-module
   migration folders/`./migrations` export; failed-boot isolation deferred.
   Runtime schema map exists in `modules/schemas.ts`; wiring it into `db` for
   relational `db.query` remains pending.
9. **Iris UI runtime and route strategy — Resolved.** Code-based module routes
   via `IrisModuleRouteFactory` + `mountModuleRoutes` (`bug-report`, `theme`,
   `kiosk`, `wifi` pilots); module UI lives in the same package's `./ui`
   explicit exports, uses `@filcdev/iris-runtime` and module `./schemas`; nav
   metadata is plain export consumed by the Iris shell (`bug-report`, `theme`,
   `kiosk`, `wifi`). Module `./locales` fragments landed for `bug-report`,
   `theme`, `kiosk` and `wifi` (`src/locales/{en,hu}.json` + `index.ts`, merged
   via `mergeModuleLocales` from `@filcdev/iris-runtime/locales`); other modules
   still use Iris locale trees. Shared Iris `Lazy`, `PermissionGuard`,
   `QueryBoundary`, `PageHeader`, `EntityTable`, navbar-slot,
   confirm-provider, relative-time and table-header-row are exported from
   `@filcdev/iris-runtime`.
10. **Module env ownership — Resolved.** `defineEnvFragment`/`moduleEnv` +
    `configureEnv([...])` in `apps/chronos/src/env-config.ts`; kiosk, news,
    notifications, timetable, wifi and storage fragments are migrated. Kernel
    core env holds only shared/core vars.
11. **App/external consumers — Resolved.** `apps/kiosk` and external clients
    consume the OpenAPI document; remaining app-local core-admin domains are
    exposed via explicit module `./schemas` exports, with OpenAPI
    operation metadata/models preserved (no custom extensions).
12. **Validation gap — Historical; re-check before merging.** This plan/analysis
    did not run builds/tests; concurrent children were editing the tree. Root
    `bun run verify` (including `modules:check`) and `bun run test` remain the
    acceptance gate; this docs-only pass also ran no builds/tests.

- **Wave 4 (landed):** former core-admin modules moved to `@filcdev/module-roles`, `users`, `api-keys`, `dashboard` and `modules` (directory/package `modules`, id/route key `modules`); all admin UI/layouts/routes/locales moved into packages; `@filcdev/api` reduced to `./contract` + `./client`; the removed auth package folded into `@filcdev/kernel/auth*`; the removed copy-i18n package folded into `@filcdev/module-notifications/src/i18n` + `./public`; scanner rejects app-local modules; baseline 0/0; verify/tests pass (15 e2e).
