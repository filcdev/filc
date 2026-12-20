import { configureDbSchema } from '@filcdev/kernel/db';

import { moduleSchemas } from '@/registry/generated-schemas';

/**
 * Chronos composition root for the runtime Drizzle schema: merges every
 * module's leaf `./schema` tables with kernel `coreSchema` before any handler
 * queries `db`/`db.query`. Imported first by every app entrypoint and CLI.
 */
configureDbSchema(moduleSchemas);
