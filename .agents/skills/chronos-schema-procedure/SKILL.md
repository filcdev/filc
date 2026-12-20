---
name: chronos-schema-procedure
description: Procedures for editing Chronos Drizzle schema tables, columns, relations, indexes, or generating database migrations. Use when adding or altering tables or columns in module schemas, changing relations, or preparing migrations with the db:* scripts.
---

# Chronos Schema Procedure

- Feature tables live in `packages/modules/<id>/src/server/schema.ts`; only the shared identity/RBAC/module-state/preferences tables stay in `packages/kernel/src/database/schema` (`authentication.ts`, `authorization.ts`, `api-keys.ts`, `module-state.ts`, `preferences.ts`). Never hand-edit generated SQL under `apps/chronos/src/database/migrations`.
- Reuse shared column helpers from `@filcdev/kernel/database/helpers` instead of re-declaring timestamp columns.
- Follow the table style in `packages/modules/doorlock/src/server/schema.ts`: explicit foreign keys, intentional `onDelete` behavior, and indexes or composite keys where the relationship needs them.
- A module's tables are exported as a schema map from its `./schema`; `bun run modules:sync` collects it automatically into the generated `apps/chronos/src/registry/generated-schemas.ts` (`moduleSchemas`) that Drizzle's runtime schema is built from (it stays separate from module manifests so `db` construction can import it without creating an import cycle). Never hand-edit generated registry files; run `bun --cwd apps/chronos run modules:check`.
- After intentional schema changes, generate the migration with the `db:*` scripts in `apps/chronos/package.json`.
- If backend route or frontend form code depends on a changed shape, update those callers in the same change rather than leaving a contract mismatch. Wire-facing response shapes live in the owning module's `./schemas` — update those contracts together with the tables.
