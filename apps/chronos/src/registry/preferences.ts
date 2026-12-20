import type { ModuleRuntime } from '@filcdev/kernel/module';
import { registerPreferenceModules } from '@filcdev/kernel/preferences';

import { moduleRuntimes } from '@/registry/generated-runtime';

/**
 * Compose every module's module-scoped preference payload registrations from
 * the generated runtime descriptors. Kernel owns the table, core language and
 * helpers; this app-level wiring only loops over the descriptors.
 */
export function registerModulePreferences(): void {
  registerPreferenceModules(
    moduleRuntimes.flatMap((entry) => {
      const runtime: ModuleRuntime = entry.runtime;
      return runtime.preferences ?? [];
    })
  );
}
