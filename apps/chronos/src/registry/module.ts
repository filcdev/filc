import type { ModuleManifest } from '@filcdev/kernel/module';
import type { NotificationHandler } from '@filcdev/module-notifications/public';

/**
 * A cron entry a module contributes to the shared baker. Matches the shape
 * `baker.add` takes, narrowed to the three fields a scheduled job needs.
 */
export type ModuleJob = {
  callback: () => Promise<void> | void;
  cron: string;
  name: string;
};

/**
 * A module's static manifest plus the optional runtime behaviour it
 * contributes beyond its router: scheduled work and notification handlers.
 *
 * The router is deliberately *not* here: `src/router.ts` keeps spelling every
 * feature out in a literal so `base.router({...})` fails to compile when a
 * procedure is missing, extra or mistyped. Everything below that has no such
 * static guarantee is declared by the module and collected here, so adding a
 * feature never means editing `registry/cron.ts` or the notification engine by
 * hand.
 *
 * Tables are not declared here either: `src/registry/schemas.ts` holds those,
 * because `src/database/index.ts` constructs `db` at module load and must not
 * pull a module's notification handlers — and through them the engine that
 * queries `db` — into an import cycle.
 */
export type Module = ModuleManifest & {
  /** Scheduled work, registered on the shared cronbake baker at boot. */
  jobs?: readonly ModuleJob[];
  /** Notification handlers, registered on the engine at boot. */
  notifications?: readonly NotificationHandler[];
};
