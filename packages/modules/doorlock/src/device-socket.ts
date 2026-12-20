import { recordAuditEvent } from '@filcdev/kernel/audit';
import { db } from '@filcdev/kernel/db';
import { isModuleEnabled, refreshModuleState } from '@filcdev/kernel/module';
import { dispatchImmediateNotification } from '@filcdev/module-notifications/public';
import { getLogger } from '@logtape/logtape';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';

import {
  auditLog,
  card,
  cardDevice,
  device as lockDevice,
  deviceHealth,
} from './server/schema';
import {
  incomingMessageSchema,
  type OutgoingMessage,
  outgoingMessageSchema,
} from './utils/schemas';

const logger = getLogger(['chronos', 'doorlock', 'websocket']);

export const DOORLOCK_SOCKET_PATH = '/api/doorlock/ws';

/** The minimal server surface the device socket publishes over. */
export type DoorlockSocketPublisher = {
  publish(subject: string, data: string): unknown;
};

let publisher: DoorlockSocketPublisher | null = null;

/**
 * Give the module the running Bun server to publish WebSocket messages on.
 * Called once by the Chronos composition root after `Bun.serve` returns.
 */
export function registerDoorlockSocketServer(
  next: DoorlockSocketPublisher
): void {
  publisher = next;
}

/** What a connected socket carries: the device it authenticated as. */
export type DeviceSocketData = {
  device: { id: string; name: string };
  /** Handshake request id, used to correlate this device's audit events. */
  requestId: string;
};

const handleIncomingMessage = async (
  message: string,
  device: { id: string; name: string },
  requestId: string
) => {
  try {
    logger.trace('Received raw WebSocket message', { device, message });
    const parsed: unknown = JSON.parse(message);
    const result = incomingMessageSchema.safeParse(parsed);

    if (!result.success) {
      logger.warn('Invalid WebSocket message format', {
        device,
        error: z.treeifyError(result.error),
        message,
      });
      return {
        details: result.error,
        error: 'INVALID_MESSAGE_FORMAT',
      };
    }

    const deserialized = result.data;
    logger.trace('Deserialized WebSocket message', {
      deserialized,
      device,
      message,
    });

    switch (deserialized.type) {
      case 'ping': {
        logger.trace('Handling ping message', { deserialized, device });
        const getDeviceState = () => {
          switch (deserialized.data.debug.deviceState) {
            case 0:
              return 'booting';
            case 1:
              return 'idle';
            case 2:
              return 'error';
            case 3:
              return 'updating';
            default:
              logger.warn('Received unexpected device status', {
                deserialized,
                device,
              });
              return 'error';
          }
        };

        logger.trace('Persisting device health ping', { device });
        await db.transaction(async (tx) => {
          await tx.insert(deviceHealth).values({
            deviceId: device.id,
            deviceMeta: {
              ...deserialized.data,
              debug: {
                ...deserialized.data.debug,
                deviceState: getDeviceState(),
              },
            },
          });

          logger.trace('Updating device heartbeat timestamp', { device });
          await tx
            .update(lockDevice)
            .set({ updatedAt: new Date() })
            .where(eq(lockDevice.id, device.id));
        });
        break;
      }
      case 'card-read': {
        logger.trace('Handling card-read message', { deserialized, device });

        const [cardUser] = await db
          .select()
          .from(card)
          .where(eq(card.cardData, deserialized.uid))
          .limit(1);

        // The audit row and the heartbeat belong to one card tap: commit them
        // together so a failure cannot leave one without the other.
        await db.transaction(async (tx) => {
          await tx.insert(auditLog).values({
            buttonPressed: deserialized.buttonPressed,
            cardData: deserialized.uid,
            cardId: cardUser?.id ?? null,
            deviceId: device.id,
            result: deserialized.authorized,
            userId: cardUser?.userId ?? null,
          });

          logger.trace('Updating device heartbeat timestamp', { device });
          await tx
            .update(lockDevice)
            .set({ updatedAt: new Date() })
            .where(eq(lockDevice.id, device.id));

          // Durable audit event for the device action. Never include the raw
          // card uid (the card secret) here; the card id is enough.
          await recordAuditEvent(
            {
              action: 'card_read',
              actorId: device.id,
              actorType: 'device',
              entityId: device.id,
              entityType: 'device',
              metadata: {
                authorized: deserialized.authorized,
                buttonPressed: deserialized.buttonPressed,
                cardId: cardUser?.id ?? null,
                deviceId: device.id,
                userId: cardUser?.userId ?? null,
              },
              outcome: deserialized.authorized ? 'success' : 'denied',
              requestId,
              source: 'doorlock.device',
            },
            tx
          );
        });

        await dispatchImmediateNotification('doorlock_card_used', {
          deviceName: device.name,
          userId: cardUser?.userId,
        });
        break;
      }
      default:
        logger.warn('Unhandled message type received', {
          deserialized,
          device,
        });
    }
    return null;
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e));
    logger.warn('Message handling failed', { device, error: err, message });
    return { details: err.message, error: 'MESSAGE_HANDLING_FAILED' };
  }
};

const normalizeName = (name: string) =>
  name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export const sendMessage = (content: OutgoingMessage, deviceId: string) => {
  const validated = outgoingMessageSchema.parse(content);

  const payload: OutgoingMessage =
    validated.type === 'open-door' && validated.name
      ? { ...validated, name: normalizeName(validated.name) }
      : validated;

  logger.trace('Publishing WebSocket message', { deviceId, payload });
  if (!publisher) {
    logger.warn('No doorlock WebSocket server registered; dropping message', {
      deviceId,
      payload,
    });
    return;
  }
  publisher.publish(`device-${deviceId}`, JSON.stringify(payload));
};

export const syncDatabase = async (deviceId: string) => {
  logger.trace('Preparing database sync payload', { deviceId });
  const cards = await db
    .select()
    .from(card)
    .innerJoin(cardDevice, eq(card.id, cardDevice.cardId))
    .where(
      and(
        eq(cardDevice.deviceId, deviceId),
        eq(card.enabled, true),
        eq(card.frozen, false)
      )
    );

  const database = cards.map((c) => ({
    name: normalizeName(c.card.name),
    uid: c.card.cardData,
  }));

  logger.trace('Sending database sync payload', {
    count: database.length,
    deviceId,
  });
  sendMessage(
    {
      db: database,
      type: 'sync-database',
    },
    deviceId
  );
};

/**
 * Authenticate the connecting device and hand the socket to Bun. The aegis
 * firmware speaks a hand-rolled JSON protocol, so this endpoint is deliberately
 * not part of the oRPC contract.
 */
export async function upgrade(
  request: Request,
  srv: Bun.Server<DeviceSocketData>,
  requestId: string = crypto.randomUUID()
): Promise<Response | undefined> {
  await refreshModuleState();
  if (!isModuleEnabled('doorlock')) {
    logger.warn('Rejected WebSocket connection: doorlock module disabled', {
      requestId,
    });
    await recordAuditEvent({
      action: 'connect',
      actorType: 'device',
      entityType: 'device',
      metadata: { reason: 'module_disabled' },
      outcome: 'denied',
      requestId,
      source: 'doorlock.websocket',
    });
    return Response.json(
      { message: 'Door lock module is disabled' },
      { status: 403 }
    );
  }

  const gotToken = request.headers.get('X-Aegis-Device-Token');

  if (!gotToken) {
    logger.warn('WebSocket connection attempt without a device token');
    await recordAuditEvent({
      action: 'connect',
      actorType: 'device',
      entityType: 'device',
      metadata: { reason: 'missing_token' },
      outcome: 'denied',
      requestId,
      source: 'doorlock.websocket',
    });
    return Response.json(
      { message: 'Authentication required: provide X-Aegis-Device-Token' },
      { status: 401 }
    );
  }

  const [device] = await db
    .select()
    .from(lockDevice)
    .where(eq(lockDevice.apiToken, gotToken))
    .limit(1);

  if (!device) {
    logger.debug('WebSocket connection attempt with an invalid device token');
    await recordAuditEvent({
      action: 'connect',
      actorType: 'device',
      entityType: 'device',
      metadata: { reason: 'invalid_token' },
      outcome: 'denied',
      requestId,
      source: 'doorlock.websocket',
    });
    return new Response(null, { status: 401 });
  }

  const d = { id: device.id, name: device.name };
  logger.debug('WebSocket connection authorized via device token', {
    device: d,
  });
  await recordAuditEvent({
    action: 'connect',
    actorId: device.id,
    actorType: 'device',
    entityId: device.id,
    entityType: 'device',
    outcome: 'success',
    requestId,
    source: 'doorlock.websocket',
  });
  return connect(request, srv, d, requestId);
}

function connect(
  request: Request,
  srv: Bun.Server<DeviceSocketData>,
  device: { id: string; name: string },
  requestId: string
): Response | undefined {
  if (!srv.upgrade(request, { data: { device, requestId } })) {
    return new Response('WebSocket upgrade failed', { status: 400 });
  }

  return undefined;
}

export const handlers: Bun.WebSocketHandler<DeviceSocketData> = {
  close(ws) {
    const { device } = ws.data;
    logger.info('Connection closed for device', { device });
    logger.trace('Unsubscribing from device channel', {
      channel: `device-${device.id}`,
      device,
    });
    ws.unsubscribe(`device-${device.id}`);
  },

  async message(ws, raw) {
    await refreshModuleState();
    if (!isModuleEnabled('doorlock')) {
      logger.debug('Ignoring WebSocket message: doorlock module disabled', {
        device: ws.data.device,
        requestId: ws.data.requestId,
      });
      return;
    }
    const { device, requestId } = ws.data;
    const message = typeof raw === 'string' ? raw : '';
    logger.trace('WebSocket message event received', {
      device,
      isText: typeof raw === 'string',
    });
    const result = await handleIncomingMessage(message, device, requestId);
    if (result) {
      ws.send(JSON.stringify(result));
    }
  },

  async open(ws) {
    const { device } = ws.data;
    logger.debug('WebSocket connection opened', { device });
    logger.trace('Subscribing to device channel', {
      channel: `device-${device.id}`,
      device,
    });
    ws.subscribe(`device-${device.id}`);

    try {
      await syncDatabase(device.id);
    } catch (error) {
      logger.error('Failed to sync the card database to a device', {
        device,
        error,
      });
    }
  },
};
