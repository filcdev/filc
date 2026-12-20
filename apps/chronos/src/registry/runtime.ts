import { appContract } from '@filcdev/api/contract';
import { moduleState } from '@filcdev/kernel/database/schema/module-state';
import { db } from '@filcdev/kernel/db';
import {
  configureModules,
  listModuleStates,
  MODULE_STATE_REFRESH_TTL_MS,
} from '@filcdev/kernel/module';
import { wifiEnv } from '@filcdev/module-wifi/env';
import { getLogger } from '@logtape/logtape';

import { moduleManifests } from '@/registry/manifests';

const logger = getLogger(['chronos', 'modules']);

/**
 * Modules the deployment itself forbids: `CHRONOS_WIFI_ENABLED=false` remains
 * a hard kill switch and makes wifi unavailable and non-togglable regardless of
 * the persisted `module_state` rows.
 */
const unavailableModuleIds = (): string[] =>
  wifiEnv.wifiEnabled ? [] : ['wifi'];

/**
 * Shared source of truth for module availability. Replicas cache these rows for
 * at most MODULE_STATE_REFRESH_TTL_MS and every gated surface awaits a refresh
 * before checking, so a toggle on one replica propagates to the others within
 * the TTL without a DB round-trip on every call. Local toggles update the cache
 * immediately after the write commits.
 */
const loadStoredModuleState = async (): Promise<Map<string, boolean>> => {
  const rows = await db
    .select({
      enabled: moduleState.enabled,
      moduleId: moduleState.moduleId,
    })
    .from(moduleState);
  return new Map(rows.map((row) => [row.moduleId, row.enabled]));
};

export const initializeModuleRuntime = async (): Promise<void> => {
  const storedEnabled = await loadStoredModuleState();
  const unavailable = unavailableModuleIds();
  configureModules(moduleManifests, {
    expectedRouteKeys: Object.keys(appContract),
    loadStoredState: loadStoredModuleState,
    refreshTtlMs: MODULE_STATE_REFRESH_TTL_MS,
    storedEnabled,
    unavailable,
  });

  const states = listModuleStates();
  const disabled = states
    .filter((state) => !state.enabled)
    .map((state) => state.id);
  logger.info('Module runtime initialized', {
    disabled,
    total: states.length,
    unavailable,
  });
};
