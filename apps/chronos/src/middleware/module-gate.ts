import {
  getModuleIdForRouteKey,
  isModuleEnabled,
  refreshModuleState,
} from '@filcdev/kernel/module';

import { base } from '@/orpc';

/**
 * Global module gate: the first RPC path segment is the router key, which the
 * validated registry maps to exactly one module. A disabled module rejects
 * every procedure it owns with MODULE_DISABLED (403, carrying `moduleId`).
 */
export const moduleGate = base.middleware(async ({ errors, next, path }) => {
  await refreshModuleState();
  const routeKey = path[0];
  const moduleId = routeKey ? getModuleIdForRouteKey(routeKey) : null;
  if (moduleId && !isModuleEnabled(moduleId)) {
    throw errors.MODULE_DISABLED({
      data: { moduleId },
      message: `Module "${moduleId}" is disabled`,
    });
  }
  return next();
});
