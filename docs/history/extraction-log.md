# Extraction chronology (condensed)

Chronological summary of the modularization work moved out of `AGENTS.md` and
`docs/module-authoring.md`. Detailed per-wave notes remain in
[modularization-plan.md](modularization-plan.md),
[modularization-findings.md](modularization-findings.md) and
[modularization-research.md](modularization-research.md).

## Waves and landed modules

- **Early feature extractions**: `bug-report`, `health`, `theme`, `kiosk`,
  `timetable`, `notifications`, `wifi`, `news`, `doorlock`, `navigator` and
  `school` moved from app-local code into workspace packages under
  `packages/modules/<id>`. `ping` was folded into `health` (17 module packages
  remain).
- **School/cohort merge**: school gained the `cohort` route key (`./contract`,
  `./router`, `./schemas`) alongside its building/classroom/cohort/teacher
  tables; the standalone core-admin `cohort` module was removed. Migration
  `0035` only drops the `cohort.timetable_id → timetable` FK (the column stays).
- **Kiosk web fold-in**: `apps/kiosk` was removed; the kiosk UI now lives in
  Iris at `/kiosk` (`/kiosk/`, `/kiosk/tv`, `/kiosk/navigator`). The disk image
  moved to the sibling `../kiosk` repository. Kiosk-feed list/image procedures
  moved from `kioskContract.news` to `newsContract.kioskFeed` with HTTP paths,
  operationIds, tags and auth preserved (`orpc.news.kioskFeed.*`).
- **Navigator consolidation**: former `@filcdev/navigator-schemas` and
  `@filcdev/navigator-3d` were folded into `@filcdev/module-navigator`
  (`./ui/viewer` holds the 3D code); `navigator` depends on
  `['school', 'kiosk', 'timetable']`.
- **Core-admin packages**: roles, users, api-keys, dashboard, modules
  (directory/package `modules`, manifest id/route key `modules`, formerly
  `module-admin`) and activity-log became golden packages with their own
  routes/hooks/locales.
- **Wave 2**: `apps/chronos/src/modules` and `apps/chronos/src/utils` were
  removed. Grouped core-admin moved to `packages/modules/<id>/`, app
  infrastructure to `apps/chronos/src/registry/`, the boundary checker and
  tests to `apps/chronos/scripts/`, and transport glue to
  `apps/chronos/src/{security,telemetry,openapi-spec,middleware}`. Date helpers
  moved to `formatDateInTimeZone` + `env.timeZone`; `isUniqueViolation` to
  `@filcdev/kernel/database/postgres`.
- **Wave 4 / auth + i18n fold**: `packages/auth` was folded into
  `@filcdev/kernel/auth*`; `packages/i18n` and `packages/mail` were folded into
  `@filcdev/module-notifications` (`src/i18n`, `src/mail`); `@filcdev/api`
  became contract composition + client only; `StatCard`/`admin-types` moved to
  `@filcdev/iris-runtime`, `module-presentation` to
  `@filcdev/module-modules/ui/module-presentation`.
- **Shared helpers**: generic S3 storage, value helpers and CSV helpers moved to
  `@filcdev/kernel/{storage,values,csv}`; avatar runtime constants moved to
  `@filcdev/kernel/auth/avatar`; `timetable-import-store` and `teacher-email`
  live in timetable; Iris runtime gained filter-combobox,
  delete-confirm-dialog, row-actions, table-toolbar, cohort, broad i18n hook
  and settings-dialog-store.
- **Locales and module UI**: all 17 packages own `src/locales/{en,hu}.json`
  exported as `./locales` with `modules.<id>.{name,description}` metadata; the
  module icon registry lives in `packages/modules/modules/src/ui/module-presentation.ts`.
- **Boundary ratchet**: baseline went from 14 → 6 → **0/0 entries, 0 stale**;
  `module-shims.json` is empty; boundary tests cover explicit exports,
  `pass-through-reexport`, `stray-utils`, app-local module rejection and FK
  direction.
- **Cleanup**: dead `SystemMessagesDialog` and `user-card-list.tsx` were
  removed; `apps/radius` was deleted in favour of the sibling `../radius`
  repository.

## Verification snapshots

- Kiosk/navigator/notifications/wifi/news/doorlock/timetable landings each
  passed `bun run verify` and `bun run test` (13 e2e) on the extraction tree.
- Doorlock landing: 17 tasks, 13 e2e; doorlock 15, chronos isolated 71, iris
  51, kernel 45 tests.
- Timetable landing: 18 tasks including 13 e2e; timetable 46 pass across 9
  files, chronos isolated 71, iris 18, notifications 93, navigator 6.
- `openapi:check` is clean: `deleteNewsAnnouncementsByIdImage` now returns
  `{ id }` (delete-shaped) and the generated document matches the contract.
