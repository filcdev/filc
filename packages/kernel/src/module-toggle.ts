import { getLogger } from '@logtape/logtape';
import { sql } from 'drizzle-orm';

import { moduleState } from './database/schema/module-state';
import { db } from './db';
import {
  applyModuleStateSnapshot,
  getModuleState,
  type ModuleStateChange,
  type ModuleStateView,
  planModuleToggle,
} from './module';

const logger = getLogger(['chronos', 'modules']);

// Serializes module toggles across replicas so dependency validation and the
// write see the same committed state. Toggles are rare admin actions.
const MODULE_TOGGLE_LOCK_KEY = 1213151829;

/**
 * Persist and apply one module toggle. Currently lives in kernel so any module
 * package can offer the admin API without reaching into the app registry.
 */
export const toggleModule = async ({
  enabled,
  id,
  updatedBy,
}: {
  enabled: boolean;
  id: string;
  updatedBy: string | null;
}): Promise<{ changes: ModuleStateChange[]; state: ModuleStateView }> => {
  // Lock, load and validate in one transaction: another replica's concurrent
  // toggle either commits before us (and is validated against) or waits for
  // this one.
  const result = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(${MODULE_TOGGLE_LOCK_KEY})`
    );
    const rows = await tx
      .select({
        enabled: moduleState.enabled,
        moduleId: moduleState.moduleId,
      })
      .from(moduleState);
    const storedEnabled = new Map(
      rows.map((row) => [row.moduleId, row.enabled])
    );
    // planModuleToggle throws the user-facing conflict/notFound errors before
    // any database write, so a rejected toggle leaves the transaction empty.
    const plan = planModuleToggle(id, enabled, storedEnabled);

    if (plan.changes.length > 0) {
      const now = new Date();
      for (const change of plan.changes) {
        await tx
          .insert(moduleState)
          .values({
            enabled: change.enabled,
            moduleId: change.moduleId,
            updatedAt: now,
            updatedBy,
          })
          .onConflictDoUpdate({
            set: {
              enabled: change.enabled,
              updatedAt: now,
              updatedBy,
            },
            target: moduleState.moduleId,
          });
        storedEnabled.set(change.moduleId, change.enabled);
      }
    }

    return { plan, storedEnabled };
  });

  // Mirror the committed snapshot so the local cache also picks up any other
  // replica's earlier toggle seen inside the transaction.
  applyModuleStateSnapshot(result.storedEnabled);
  const state = getModuleState(id);
  logger.info('Module state changed', {
    changes: result.plan.changes,
    enabled: state.enabled,
    moduleId: id,
    updatedBy,
  });

  return { changes: result.plan.changes, state };
};
