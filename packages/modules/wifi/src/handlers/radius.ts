import { forbidden, notFound } from '@filcdev/kernel/http';
import { ORPCError } from '@orpc/server';

import { wifiBase as base } from '../base';
import { wifiEnv } from '../env';
import { requireWifiEnabled } from '../middleware';
import { getWifiController } from '../utils/controller';
import { authorizeRadius } from '../utils/radius';

export const authorizeRadiusHandler = base.radius.authorize
  .use(requireWifiEnabled)
  .handler(async ({ context, input }) => {
    const sharedSecret =
      context.reqHeaders.get('X-FreeRADIUS-Secret') ?? input.sharedSecret;

    const result = await authorizeRadius(
      { ...input, sharedSecret },
      {
        controller: getWifiController() ?? undefined,
        encryptionSecret: wifiEnv.wifiEncryptionSecret ?? '',
        freeradiusIp: wifiEnv.freeradiusIp ?? '',
        realIp: context.clientIp,
        sharedSecret: wifiEnv.freeradiusSharedSecret ?? '',
      }
    );

    switch (result.status) {
      case 200:
        return result.body as {
          'Cleartext-Password': string;
          'control:Cleartext-Password': string;
          'Session-Timeout': number;
        };
      case 403:
        throw forbidden(result.body.message as string);
      case 404:
        throw notFound(result.body.message as string);
      default:
        throw new ORPCError('INTERNAL', {
          message: result.body.message as string,
          status: 500,
        });
    }
  });
