import { moduleManifests } from '@/registry/generated-modules';
import { moduleRuntimes } from '@/registry/generated-runtime';
import type { Module } from '@/registry/module';

/**
 * The single module registry: every manifest merged with the optional runtime
 * descriptor it declares through `./runtime`.
 *
 * `src/router.ts` consumes generated `moduleRouters` through the
 * contract-typed `base.router(...)`; runtime jobs/notifications come from
 * generated `moduleRuntimes`, and tables live in `src/registry/generated-schemas.ts`.
 */
export const modules: readonly Module[] = moduleManifests.map((manifest) => {
  const entry = moduleRuntimes.find(
    (candidate) => candidate.id === manifest.id
  );
  return entry ? { ...manifest, ...entry.runtime } : { ...manifest };
});
