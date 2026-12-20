import { permissions } from '@filcdev/kernel/contracts/permissions';
import { db } from '@filcdev/kernel/db';
import { requireAuthorization } from '@filcdev/kernel/guards';
import { notFound } from '@filcdev/kernel/http';
import { getLogger } from '@logtape/logtape';
import { eq } from 'drizzle-orm';

import { doorlockBase as base } from '../base';
import { sendMessage } from '../device-socket';
import { device as lockDevice } from '../server/schema';

const logger = getLogger(['chronos', 'doorlock', 'ota']);

export const triggerDeviceOta = base.devices.triggerOta
  .use(requireAuthorization(permissions.doorlockDevicesWrite))
  .handler(async ({ input }) => {
    const { id, url } = input;

    const [dev] = await db
      .select({ id: lockDevice.id, name: lockDevice.name })
      .from(lockDevice)
      .where(eq(lockDevice.id, id))
      .limit(1);

    if (!dev) {
      throw notFound('Device not found');
    }

    logger.info('Triggering OTA update for device', {
      device: dev,
      url,
    });

    sendMessage({ type: 'update', url }, dev.id);

    return { ok: true as const };
  });

export const triggerBulkOta = base.devices.updateAll
  .use(requireAuthorization(permissions.doorlockDevicesWrite))
  .handler(async ({ input }) => {
    const { url } = input;

    const devices = await db
      .select({ id: lockDevice.id, name: lockDevice.name })
      .from(lockDevice);

    logger.info('Triggering bulk OTA update', {
      count: devices.length,
      url,
    });

    for (const dev of devices) {
      sendMessage({ type: 'update', url }, dev.id);
    }

    return { count: devices.length };
  });
