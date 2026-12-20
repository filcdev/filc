import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

import { db } from '@filcdev/kernel/db';
import { requireAuthentication } from '@filcdev/kernel/guards';
import {
  badRequest,
  conflict,
  notFound,
  serviceUnavailable,
} from '@filcdev/kernel/http';
import { getLogger } from '@logtape/logtape';
import { ORPCError } from '@orpc/server';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { wifiBase as base } from '../base';
import { wifiEnv } from '../env';
import { requireWifiEnabled } from '../middleware';
import { wifiDevice, wifiUser } from '../server/schema';
import { encryptPassword } from '../utils/encryptor';
import { resolveEffectiveSpeedProfileDetails } from '../utils/speed-profile';

const logger = getLogger(['chronos', 'wifi', 'self']);

/**
 * Find the account of a signed-in user: the linked row, or an unclaimed legacy
 * row whose username is exactly their (case-insensitive) email address. A
 * found unclaimed row is linked before it is returned.
 *
 * Only a full-email match qualifies. Matching the email's local part would let
 * any user whose local part collides with an unclaimed wifi username take over
 * that account, password included.
 */
const findAccount = async (userId: string, email?: string | null) => {
  const [linked] = await db
    .select()
    .from(wifiUser)
    .where(eq(wifiUser.userId, userId))
    .limit(1);
  if (linked || !email) {
    return linked;
  }

  const [unclaimed] = await db
    .select()
    .from(wifiUser)
    .where(
      and(
        sql`lower(${wifiUser.username}) = lower(${email})`,
        isNull(wifiUser.userId)
      )
    )
    .limit(1);
  if (!unclaimed) {
    return undefined;
  }

  const [updated] = await db
    .update(wifiUser)
    .set({ userId })
    .where(eq(wifiUser.id, unclaimed.id))
    .returning();
  return updated;
};

const findCertFile = (targetPath: string): string | null => {
  if (!existsSync(targetPath)) {
    return null;
  }
  try {
    const stat = statSync(targetPath);
    if (stat.isFile()) {
      return targetPath;
    }
    if (stat.isDirectory()) {
      const caPem = path.join(targetPath, 'ca.pem');
      if (existsSync(caPem)) {
        return caPem;
      }
      const caCrt = path.join(targetPath, 'ca.crt');
      if (existsSync(caCrt)) {
        return caCrt;
      }
    }
  } catch (error) {
    // A permission failure on the directory is not "file absent"; the caller
    // reports the path as missing either way.
    logger.debug('Could not stat the WiFi CA cert path {targetPath}', {
      error,
      targetPath,
    });
    return null;
  }
  return null;
};

/**
 * Resolve the configured CA path. A relative path is resolved against the
 * current working directory (which differs between `bun dev` at the repo root
 * and at `apps/chronos`) and against the Chronos package root.
 */
export const resolveWifiCaCertPath = (
  configuredPath?: string
): string | null => {
  if (!configuredPath) {
    return null;
  }

  const normalized = configuredPath.trim();
  if (!normalized) {
    return null;
  }

  // The package lives under packages/modules/wifi; a relative configured path
  // still resolves against the Chronos package root, like it did when the
  // module lived in the old app-local wifi feature directory.
  const chronosRoot = path.resolve(
    import.meta.dir,
    '../../../../../apps/chronos'
  );
  const candidates = path.isAbsolute(normalized)
    ? [normalized]
    : [
        path.resolve(process.cwd(), normalized),
        path.resolve(process.cwd(), 'apps/chronos', normalized),
        path.resolve(chronosRoot, normalized),
      ];

  for (const candidate of candidates) {
    const certFile = findCertFile(candidate);
    if (certFile) {
      return certFile;
    }
  }

  return null;
};

export const createSelfWifi = base.self.create
  .use(requireWifiEnabled)
  .use(requireAuthentication)
  .handler(async ({ context, input }) => {
    const userEmail = context.user?.email ?? null;
    const userId = context.session.userId;
    if (!userEmail) {
      throw badRequest('User email is required');
    }

    if (await findAccount(userId, userEmail)) {
      throw conflict('WiFi account already exists');
    }

    if (!wifiEnv.wifiEncryptionSecret) {
      throw serviceUnavailable('WiFi encryption is not configured');
    }

    const encrypted = await encryptPassword(
      input.password,
      userEmail,
      wifiEnv.wifiEncryptionSecret
    );

    const [account] = await db
      .insert(wifiUser)
      .values({
        banned: false,
        createdBy: userId,
        encryptedPassword: encrypted.encryptedPassword,
        salt: encrypted.salt,
        userId,
        username: userEmail,
      })
      .returning();

    if (!account) {
      throw new ORPCError('INTERNAL', {
        message: 'Failed to create WiFi account',
        status: 500,
      });
    }

    const speedLimit = await resolveEffectiveSpeedProfileDetails(account);
    const devices = await db
      .select()
      .from(wifiDevice)
      .where(eq(wifiDevice.wifiUserId, account.id));

    return {
      banned: account.banned,
      devices,
      speedLimit,
      username: account.username,
    };
  });

export const getSelfWifi = base.self.get
  .use(requireWifiEnabled)
  .use(requireAuthentication)
  .handler(async ({ context }) => {
    const account = await findAccount(
      context.session.userId,
      context.user?.email
    );
    if (!account) {
      throw notFound('WiFi account not found');
    }

    const devices = await db
      .select()
      .from(wifiDevice)
      .where(eq(wifiDevice.wifiUserId, account.id));
    const speed = await resolveEffectiveSpeedProfileDetails(account);

    return {
      banned: account.banned,
      devices,
      speedLimit: {
        downloadSpeedMbps: speed.downloadSpeedMbps,
        roleName: speed.roleName,
        source: speed.source,
        speedProfileId: speed.speedProfileId,
        uploadSpeedMbps: speed.uploadSpeedMbps,
      },
      username: account.username,
    };
  });

export const updateSelfWifiDevice = base.self.updateDevice
  .use(requireWifiEnabled)
  .use(requireAuthentication)
  .handler(async ({ context, input }) => {
    const account = await findAccount(
      context.session.userId,
      context.user?.email
    );
    if (!account) {
      throw notFound('WiFi account not found');
    }

    const [device] = await db
      .update(wifiDevice)
      .set({ nickname: input.nickname, updatedAt: new Date() })
      .where(
        and(eq(wifiDevice.id, input.id), eq(wifiDevice.wifiUserId, account.id))
      )
      .returning();
    if (!device) {
      throw notFound('WiFi device not found');
    }

    return device;
  });

export const updateSelfWifiPassword = base.self.changePassword
  .use(requireWifiEnabled)
  .use(requireAuthentication)
  .handler(async ({ context, input }) => {
    const account = await findAccount(
      context.session.userId,
      context.user?.email
    );
    if (!account) {
      throw notFound('WiFi account not found');
    }

    if (!wifiEnv.wifiEncryptionSecret) {
      throw serviceUnavailable('WiFi encryption is not configured');
    }

    const encrypted = await encryptPassword(
      input.newPassword,
      account.username,
      wifiEnv.wifiEncryptionSecret
    );
    await db
      .update(wifiUser)
      .set({
        encryptedPassword: encrypted.encryptedPassword,
        salt: encrypted.salt,
        updatedAt: new Date(),
      })
      .where(eq(wifiUser.id, account.id));

    return { success: true };
  });

export const getSelfWifiCertificate = base.self.certificate
  .use(requireWifiEnabled)
  .use(requireAuthentication)
  .handler(async ({ context }) => {
    const account = await findAccount(
      context.session.userId,
      context.user?.email
    );
    if (!account) {
      throw notFound('WiFi account not found');
    }

    const certPath = wifiEnv.wifiCaCertPath;
    if (!certPath) {
      throw serviceUnavailable('WiFi CA certificate is not configured');
    }

    const resolved = resolveWifiCaCertPath(certPath);
    if (!resolved) {
      logger.error('WiFi CA certificate file not found: {certPath}', {
        certPath,
      });
      throw new ORPCError('INTERNAL', {
        message: 'Failed to read CA certificate file',
        status: 500,
      });
    }

    let pem: string;
    try {
      pem = await Bun.file(resolved).text();
    } catch (error) {
      logger.error('Failed to read CA certificate file: {error}', {
        error: String(error),
      });
      throw new ORPCError('INTERNAL', {
        message: 'Failed to read CA certificate file',
        status: 500,
      });
    }

    context.resHeaders?.set(
      'Content-Disposition',
      'attachment; filename="wifi-ca.pem"'
    );
    return new File([pem], 'wifi-ca.pem', {
      type: 'application/x-pem-file',
    });
  });
