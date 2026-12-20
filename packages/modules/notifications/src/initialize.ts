import { getLogger } from '@logtape/logtape';

import { registerHandler } from './engine';
import { initializeFcm } from './providers/fcm';
import type { NotificationHandler } from './types';

const logger = getLogger(['chronos', 'notifications', 'initialize']);

export type NotificationModuleSource = {
  id: string;
  notifications?: readonly NotificationHandler[];
};

/**
 * Register every module's notification handlers, then the delivery channels.
 *
 * What a notification says, who receives it and which preference gates it all
 * live with the module that raises it; this only wires the handlers the
 * modules declared into the engine.
 */
export async function initializeNotificationEngine(
  modules: readonly NotificationModuleSource[]
): Promise<void> {
  logger.info('Initializing notification engine');

  let count = 0;
  for (const module of modules) {
    for (const handler of module.notifications ?? []) {
      registerHandler(handler, module.id);
      count += 1;
    }
  }

  await initializeFcm();

  logger.info(`Notification engine initialized with ${count} handlers`);
}
