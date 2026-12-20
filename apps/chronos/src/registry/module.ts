import type { ModuleJob, ModuleManifest } from '@filcdev/kernel/module';
import type { NotificationHandler } from '@filcdev/module-notifications/public';

/**
 * A module's static manifest plus the optional runtime behaviour it
 * contributes beyond its router: scheduled work and notification handlers.
 *
 * The router is deliberately *not* here: `src/router.ts` composes generated
 * module routers through the contract-typed `base.router(...)`, so a missing,
 * extra or mistyped procedure fails `tsc`. Everything below that has no such
 * static guarantee is declared by the module's optional `./runtime` descriptor
 * and collected through the generated runtime registry.
 *
 * Tables are not declared here either: `src/registry/generated-schemas.ts` holds those,
 * because `src/database/index.ts` constructs `db` at module load and must not
 * pull a module's notification handlers — and through them the engine that
 * queries `db` — into an import cycle.
 */
export type Module = ModuleManifest & {
  /** Optional deployment-level availability check from the module runtime. */
  available?: () => boolean;
  /** Scheduled work, registered on the shared cronbake baker at boot. */
  jobs?: readonly ModuleJob[];
  /** Notification handlers, registered on the engine at boot. */
  notifications?: readonly NotificationHandler[];
};
