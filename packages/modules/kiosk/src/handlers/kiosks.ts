import { permissions } from '@filcdev/kernel/contracts/permissions';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { conflict, notFound } from '@filcdev/kernel/http';
import { getLogger } from '@logtape/logtape';
import { asc, eq } from 'drizzle-orm';

import { kioskBase } from '../base';
import { assertKioskKindAvailable, parseKioskConfig } from '../kinds';
import type { KioskKind } from '../schemas';
import { kiosk } from '../server/schema';
import { someErrorCause, UNIQUE_VIOLATION } from '../utils/postgres';

const logger = getLogger(['chronos', 'kiosk']);

const MACHINE_ID_CONSTRAINT = 'kiosk_machine_id_unique';

/**
 * `machine_id` is the kiosk table's only unique constraint, so either its name
 * or the SQLSTATE identifies the conflict.
 */
const isMachineIdConflict = (error: unknown): boolean =>
  someErrorCause(
    error,
    (node) =>
      node.constraint === MACHINE_ID_CONSTRAINT ||
      node.errno === UNIQUE_VIOLATION
  );

export const listKiosks = kioskBase.list
  .use(requireAuthorization(permissions.kiosksManage))
  .handler(async () => {
    const kiosks = await db.select().from(kiosk).orderBy(asc(kiosk.name));

    return { items: kiosks, total: kiosks.length };
  });

export const createKiosk = kioskBase.create
  .use(requireAuthorization(permissions.kiosksManage))
  .handler(async ({ errors, input }) => {
    const config = await parseKioskConfig(input.kind, input.config);

    let inserted: typeof kiosk.$inferSelect | undefined;
    try {
      [inserted] = await db
        .insert(kiosk)
        .values({
          config,
          enabled: input.enabled ?? true,
          kind: input.kind,
          machineId: input.machineId,
          name: input.name,
        })
        .returning();
    } catch (error) {
      if (isMachineIdConflict(error)) {
        throw conflict('A kiosk with this machine id already exists.');
      }
      logger.error('Failed to create kiosk', { error });
      throw errors.INTERNAL({
        cause: error,
        message: 'Failed to create kiosk',
      });
    }

    if (!inserted) {
      throw errors.INTERNAL({ message: 'Failed to create kiosk' });
    }

    return inserted;
  });

export const updateKiosk = kioskBase.update
  .use(requireAuthorization(permissions.kiosksManage))
  .handler(async ({ input }) => {
    const { id, ...payload } = input;

    const [existing] = await db.select().from(kiosk).where(eq(kiosk.id, id));

    if (!existing) {
      throw notFound('Kiosk not found');
    }

    const effectiveKind = payload.kind ?? (existing.kind as KioskKind);
    if (payload.kind !== undefined) {
      await assertKioskKindAvailable(payload.kind);
    }
    const changes = {
      ...(payload.config === undefined
        ? {}
        : { config: await parseKioskConfig(effectiveKind, payload.config) }),
      ...(payload.enabled === undefined ? {} : { enabled: payload.enabled }),
      ...(payload.kind === undefined ? {} : { kind: payload.kind }),
      ...(payload.name === undefined ? {} : { name: payload.name }),
    };

    if (Object.keys(changes).length === 0) {
      return existing;
    }

    const [updated] = await db
      .update(kiosk)
      .set(changes)
      .where(eq(kiosk.id, id))
      .returning();

    if (!updated) {
      throw notFound('Kiosk not found');
    }

    return updated;
  });

export const deleteKiosk = kioskBase.delete
  .use(requireAuthorization(permissions.kiosksManage))
  .handler(async ({ input }) => {
    const { id } = input;

    const [deleted] = await db
      .delete(kiosk)
      .where(eq(kiosk.id, id))
      .returning();

    if (!deleted) {
      throw notFound('Kiosk not found');
    }

    return { id: deleted.id };
  });
