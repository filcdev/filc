import { oc } from '@orpc/contract';

import { moduleContracts } from './generated';

/**
 * The whole Chronos API: one procedure per endpoint, implemented by
 * `apps/chronos/src/router.ts` and consumed by Iris directly and external
 * clients over the generated OpenAPI document.
 *
 * Each contract installs the shared `apiErrors` map exactly once, at its own
 * definition (`oc.errors(apiErrors).router(...)`). This composition only mounts
 * those contracts, so the error map is never applied a second time here.
 * `./generated.ts` is produced by `bun run modules:sync` from the module
 * manifests; never edit it by hand.
 */
export const appContract = oc.router(moduleContracts);

export type AppContract = typeof appContract;
