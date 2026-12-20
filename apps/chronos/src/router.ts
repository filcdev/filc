import '@/database';

import { moduleGate } from '@/middleware/module-gate';
import { rateLimit } from '@/middleware/rate-limit';
import { auditLog, base } from '@/orpc';
import { moduleRouters } from '@/registry/generated-routers';

/**
 * The implemented contract. `base.router` type-checks the generated router
 * map against `appContract`, so a missing, extra or mistyped procedure fails
 * `tsc`.
 *
 * `use(auditLog)` is the initial middleware for every procedure, followed by
 * rate limiting and module gating. The router map is generated from module
 * manifests by `bun run modules:sync`; never edit it by hand.
 */
export const appRouter = base
  .use(auditLog)
  .use(rateLimit)
  .use(moduleGate)
  .router(moduleRouters);
