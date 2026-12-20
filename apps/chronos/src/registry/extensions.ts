import { registerAuthHook } from '@filcdev/kernel/auth-hooks';
import type { ModuleRuntime } from '@filcdev/kernel/module';

import { registerModuleAuthHooks } from '@/registry/auth-hooks';
import { moduleRuntimes } from '@/registry/generated-runtime';
import { moduleHost } from '@/registry/module-host';
import { registerModulePreferences } from '@/registry/preferences';

/** Install every module-owned preference, auth hook and extension once at boot. */
export function registerModuleExtensions(): void {
  registerModulePreferences();
  for (const entry of moduleRuntimes) {
    const runtime: ModuleRuntime = entry.runtime;
    runtime.authHooks?.(registerAuthHook);
  }
  registerModuleAuthHooks();
  for (const entry of moduleRuntimes) {
    const runtime: ModuleRuntime = entry.runtime;
    runtime.serverExtensions?.(moduleHost);
  }
}
