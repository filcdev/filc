![Repo Banner](./docs/assets/repo-banner.jpg)

---

<p align="center" style="padding-top: 10px">
  <img alt="CI" src="https://img.shields.io/github/actions/workflow/status/filcdev/filc/check.yml?style=for-the-badge&label=CI&labelColor=09090b&color=15ba81&logo=githubactions&logoColor=white">
<img alt="API" src="https://img.shields.io/website?url=https%3A%2F%2Ffilc.hu%2Fapi%2Fping&style=for-the-badge&label=API&labelColor=09090b&logo=uptimekuma&logoColor=white">
<img alt="License" src="https://img.shields.io/badge/License-AGPL--3.0-009869?style=for-the-badge&labelColor=09090b&color=71717b&logo=opensourceinitiative&logoColor=white">
</p>

<p align="center">
  <img alt="Bun" src="https://img.shields.io/npm/v/bun?style=for-the-badge&label=Bun&labelColor=09090b&color=a51d61&logo=bun&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/npm/v/typescript?style=for-the-badge&label=TypeScript&labelColor=09090b&color=3178c6&logo=typescript&logoColor=white">
  <img alt="React" src="https://img.shields.io/npm/v/react?style=for-the-badge&label=React&labelColor=09090b&color=4496a9&logo=react&logoColor=white">
</p>

## Repository layout

This is a Bun + Turborepo monorepo.

| Path                    | Description                                                                                                                                                                                                                                                                                 |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/chronos`          | oRPC + Drizzle backend: implements the shared API contract, auth (better-auth), scheduled jobs, database migrations and OpenAPI document                                                                                                                                                    |
| `apps/iris`             | React 19 + TanStack Start frontend (Vite build): Router / Query / Form, plus the kiosk web UI at `/kiosk` (`/kiosk/`, `/kiosk/tv`, `/kiosk/navigator`)                                                                                                                                      |
| `apps/e2e`              | Playwright end-to-end tests                                                                                                                                                                                                                                                                 |
| `packages/api`          | Shared API aggregator (`@filcdev/api`): composes module contracts into `appContract` and provides `createApiClient`                                                                                                                                                                         |
| `packages/kernel`       | Runtime core (`@filcdev/kernel`): contract primitives (error map, permissions, `filcRoute`, `listResponse`), env, logger, DB/core tables (core `user_preferences` + `user_module_preferences`), module-scoped preference registry, auth, RBAC/guards, audit port, hooks, storage/values/CSV |
| `packages/modules/*`    | 17 feature module packages (`@filcdev/module-*`): `activity-log`, `api-keys`, `bug-report`, `dashboard`, `doorlock`, `health`, `kiosk`, `modules`, `navigator`, `news`, `notifications`, `roles`, `school`, `theme`, `timetable`, `users`, `wifi`                                           |
| `packages/iris-runtime` | Shared Iris runtime (`@filcdev/iris-runtime`): configured oRPC, permission/i18n/locale helpers, route mounting and shared UI components                                                                                                                                                     |
| `packages/ui`           | Shared design system (`@filcdev/ui`): shadcn-style primitives, theme tokens, seasonal skins and `SiteThemeArt`                                                                                                                                                                              |
| `packages/tsconfig`     | Shared TypeScript config presets (`@filcdev/tsconfig`)                                                                                                                                                                                                                                      |

The kiosk disk image (`../kiosk`) and the FreeRADIUS deployment (`../radius`) live in separate sibling repositories outside this monorepo. Each module package owns its contract, handlers, manifest, schema/wire schemas, UI code routes/nav/presentation and locale fragment; `bun run modules:sync` generates the central Chronos/API composition and Iris frontend registry, `bun run modules:check` fails when they are stale, and `bun --cwd apps/chronos run scaffold:module -- <id>` creates a golden package skeleton. See [docs/module-authoring.md](docs/module-authoring.md) for the package anatomy and checklist.

## Quickstart

```bash
bun install   # Bun 1.5.0+, package.json -> packageManager
bun run dev   # starts chronos and iris via Turborepo
```

New here? Start with [CONTRIBUTING.md](CONTRIBUTING.md) - setup, environment configuration, and the contribution workflow. Architecture notes live in [docs/architecture.md](docs/architecture.md), and code conventions (also read by AI agents) live in [AGENTS.md](AGENTS.md). Archived modularization history is indexed in [docs/history/README.md](docs/history/README.md).
