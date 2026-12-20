# History archive

Historical working documents from the modularization effort on
`feat/modular-packages`. They record the chronology, earlier states and
research that led to the current layout; they are **not** current guidance.

Any references below to an OpenAPI `deleteNewsAnnouncementsByIdImage`
divergence are historical: that endpoint now returns `{ id }` (delete-shaped)
and `openapi:check` is clean.

Current authoritative references:

- [AGENTS.md](../../AGENTS.md) — code conventions, boundaries, commands and
  module ownership
- [docs/architecture.md](../architecture.md) — repository shape, request flow
  and backend/frontend architecture
- [docs/module-authoring.md](../module-authoring.md) — module package recipe
  and checklist

## Archived documents

- [modularization-plan.md](modularization-plan.md) — original modularization
  plan, waves and checklists. Superseded by `AGENTS.md` and
  `module-authoring.md`.
- [modularization-findings.md](modularization-findings.md) — chronological
  findings log from the early module extractions through Wave 4.
- [modularization-research.md](modularization-research.md) — external research
  on modularization practices (read-only notes from 2026-12-20).
- [extraction-log.md](extraction-log.md) — condensed chronology of landed
  modules, cleanups and verification snapshots (moved out of `AGENTS.md` and
  `module-authoring.md`).

## External local repositories

The kiosk disk image and the FreeRADIUS deployment are maintained as sibling
checkouts outside this monorepo:

- `../kiosk` — kiosk disk image, `build.sh`, `setup.sh`, `skel/`, package and
  repository lists. The kiosk web UI itself is served by Iris at `/kiosk`.
- `../radius` — FreeRADIUS deployment (`docker-compose.yml`, `freeradius/`,
  `certs/`, `.env.example`). `docs/freeradius-setup.md` was removed in favour of
  that standalone repository (see `../radius` for its setup).

Do not edit these sibling checkouts from this repository.

## Legacy migration script

`apps/chronos/scripts/migrate-petrikwifi.ts` is a one-shot CLI importer for a
legacy PetrikWiFi SQLite database into the Chronos wifi tables
(`wifi_user`, `wifi_device`, `wifi_nas`). It keeps its original behaviour and is
not wired to a package script; run it directly with Bun and a configured
database:

```bash
PETRIKWIFI_DB_PATH=/path/to/petrikwifi.sqlite bun --cwd apps/chronos run ./scripts/migrate-petrikwifi.ts
```

It imports users, devices and NAS rows in a single transaction, resolves
existing accounts by email/name, skips duplicate devices/NAS rows with
`onConflictDoNothing`, and requires the normal Chronos database environment
(`CHRONOS_DATABASE_URL`, etc.).
