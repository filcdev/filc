# Contributing to Filc

This guide gets you from a fresh clone to a running dev environment, then covers the workflow we expect for contributions.

## Prerequisites

- **Bun 1.5.0+** — the exact version is pinned in [`package.json`](package.json) `packageManager`; if you use [mise](https://mise.jdx.dev), it reads that pin and installs the right version automatically. Use `bun` only — no npm/pnpm/yarn.
- **PostgreSQL** — any local Postgres works. Two options:

  - **Disposable container (recommended)**: the [`pg-dispo`](https://gist.github.com/nemvince/89c8f12e8dd4f4eec8d31aa9a9018a73#file-pg-dispo) script — a single command that starts a Postgres 16+ container with defaults `postgresql://postgres:postgres@localhost:5432/postgres`.

  - **Compose stack**: `docker compose up -d` at the repo root runs Postgres 18 (Alpine) and [Mailpit](https://mailpit.axllent.org) (SMTP capture). Uncomment the SMTP block in [`apps/chronos/.env.example`](apps/chronos/.env.example) to route Chronos email through Mailpit; the web UI is at <http://localhost:8025>. Only use one Postgres source at a time — both bind host port 5432. Production does not use Mailpit: there Chronos sends through Microsoft Graph, documented in [`docs/email-setup.md`](docs/email-setup.md).

1. Clone and install:

   ```bash
   git clone https://github.com/filcdev/filc.git
   cd filc
   bun install
   ```

2. Start Postgres — either `pg-dispo start` or `docker compose up -d` (the latter also starts Mailpit for SMTP capture).

   Announcement images additionally need the dev [Garage](https://garagehq.deuxfleurs.fr) object store, which `pg-dispo` does not replace:

   ```bash
   GARAGE_DEFAULT_ACCESS_KEY=$(openssl rand -hex 16) \
     GARAGE_DEFAULT_SECRET_KEY=$(openssl rand -hex 32) \
     docker compose up -d garage
   ```

   Copy the same two values and the `CHRONOS_S3_*` block into `apps/chronos/.env` (see the next step). A Chronos without them still boots and serves everything except announcement images.

3. Configure environment files:

   ```bash
   cp apps/chronos/.env.example apps/chronos/.env
   cp apps/iris/.env.example apps/iris/.env # optional, sentry only
   ```

   The example files document every variable. Required before the app runs:

   - `CHRONOS_AUTH_SECRET` — generate with `openssl rand -base64 32`
   - `CHRONOS_ADMIN_EMAIL` — the admin bootstrap account
   - `CHRONOS_DATABASE_URL` — point it at your local Postgres
   - Entra (Microsoft) OAuth values — see [docs/entra-setup.md](docs/entra-setup.md)

   If you need the test-notification endpoints, set
   `CHRONOS_ENABLE_TEST_NOTIFICATIONS=true` as well; they are off regardless of
   the mode, because they can write into another user's inbox and send mail to
   any address.

4. **Optional** - Apply migrations:

   > [!tip]
   > Chronos applies migrations on startup, and seeding should not be necessary to log in.

   ```bash
   cd apps/chronos
   bun run db:migrate   # apply Drizzle migrations
   bun run db:seed      # optional: seed data
   cd ../..
   ```

5. Start the dev environment:

   ```bash
   bun dev
   ```

   All apps start via Turborepo. Iris runs through Vite (TanStack Start), which regenerates `apps/iris/src/routeTree.gen.ts` automatically — never edit that file by hand.

   The kiosk page is part of Iris at `/kiosk` (same origin as the API `/api`),
   so a box only needs Iris's origin; no separate kiosk app or CORS entry is
   needed. The kiosk disk image lives in the sibling `../kiosk` repository, and
   the FreeRADIUS deployment lives in the sibling `../radius` repository; both
   are outside this monorepo.

## Daily workflow

- Run everything from the repo root with `bun` only.
- Validation order before opening a PR:

  ```bash
  bun fmt                              # rewrite files with Bun's formatter
  bun lint --fix                       # auto-fixes lint issues
  bun run verify                       # fmt check, lint, modules:check, typecheck, build, OpenAPI check
  bun run test                         # unit and e2e tests (e2e needs Postgres + Playwright)

  # Optional - Check CI passes with https://github.com/nektos/act
  ```

  CI runs the same checks (without auto-fix) on every push and PR.

- **Schema changes**: edit the owning module's `packages/modules/<id>/src/server/schema.ts` (the shared identity/RBAC/module-state/preferences tables stay in `packages/kernel/src/database/schema`), run `bun run modules:sync` so the generated schema map collects its `./schema` export automatically (no manual list edit), then generate and commit the migration:

  ```bash
  bun run modules:sync
  cd apps/chronos
  bun run db:generate
  ```

  **NEVER** hand-edit generated files under `apps/chronos/src/database/migrations`.

  Module preference payloads are declared as `preferences` in the owning module's `src/runtime.ts` (`registerPreferenceModule` definitions) and stored in `user_module_preferences`; adding keys to a module's registered payload needs no migration. The kernel `user_preferences` table holds only core `language`.

- **User-facing text** must be added to both locale files: the owning module's `packages/modules/<id>/src/locales/{en,hu}.json` fragment for module UI (all 17 module packages own one, including required `modules.<id>.{name,description}`), or `apps/iris/public/locales/{en,hu}/translation.json` for app-shell keys. Module registries and Iris UI registries are generated: run `bun run modules:sync` after adding/changing a module or its golden UI descriptors (`./ui/routes`, `./ui/nav`, `./ui/settings`, `./ui/kiosk-kind`, `./ui/presentation`, `./locales`), never hand-edit `generated-*` / `apps/iris/src/generated/*`; scaffold a new package with `bun --cwd apps/chronos run scaffold:module -- <id>` (see [docs/module-authoring.md](docs/module-authoring.md)).
- Run `bun install` after pulling changes that touch dependencies.

## Conventions

[`AGENTS.md`](AGENTS.md) at the repo root is the authoritative source for code conventions: route layout, middleware, API contracts, hooks, forms, query keys. AI coding agents read it automatically; treat it as the reference too. When unsure where something should live, read [docs/module-authoring.md](docs/module-authoring.md) and mirror the structure of an existing module (doorlock, timetable, …) instead of inventing a parallel pattern. Architecture is described in [docs/architecture.md](docs/architecture.md); archived modularization history is in [docs/history/README.md](docs/history/README.md).

## Pull requests

- Open PRs against `main`; keep commits focused per feature.
- Use the PR template — it doubles as the definition of done.
- CI must be green; if a check fails, fix it rather than suppressing it.

## Reporting issues

Use the issue templates for bug reports and feature requests. For security vulnerabilities, follow [SECURITY.md](SECURITY.md) — do not open a public issue.
