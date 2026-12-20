import { db } from '@filcdev/kernel/db';
import { badRequest } from '@filcdev/kernel/http';
import { sql } from 'drizzle-orm';

import { kiosk } from './server/schema';

export {
  assertKioskKindAvailable,
  type KioskKindDefinition,
  parseKioskConfig,
  registerKioskKind,
} from './kinds';
export { kiosk } from './server/schema';

/** Throw 400 if any of the provided kiosk IDs do not exist. */
export const validateKioskIds = async (kioskIds: string[]) => {
  const existingKiosks = await db
    .select({ id: kiosk.id })
    .from(kiosk)
    .where(sql`${kiosk.id} IN ${kioskIds}`);
  const existingIds = new Set(existingKiosks.map((row) => row.id));
  const invalid = kioskIds.filter((id) => !existingIds.has(id));
  if (invalid.length > 0) {
    throw badRequest(`Invalid kiosk IDs: ${invalid.join(', ')}`);
  }
};
