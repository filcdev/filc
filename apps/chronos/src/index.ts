import './env-config';
import '@/database';

import http from 'node:http';
import process from 'node:process';

import { handleAuditedAuth } from '@filcdev/kernel/auth/audit';
import { initializeRBAC } from '@filcdev/kernel/authorization';
import type { ChronosContext } from '@filcdev/kernel/context';
import { apiErrors } from '@filcdev/kernel/contracts/errors';
import { prepareDb } from '@filcdev/kernel/db';
import { env } from '@filcdev/kernel/env';
import { configureLogger } from '@filcdev/kernel/logger';
import {
  type DeviceSocketData,
  DOORLOCK_SOCKET_PATH,
  doorlockSocketHandlers,
  registerDoorlockSocketServer,
  upgradeDoorlockSocket,
} from '@filcdev/module-doorlock/public';
import {
  handleUnsubscribe,
  initializeNotificationEngine,
} from '@filcdev/module-notifications/public';
import { getLogger } from '@logtape/logtape';
import { OpenAPIHandler } from '@orpc/openapi/fetch';
import { OpenAPIReferencePlugin } from '@orpc/openapi/plugins';
import { ORPCError } from '@orpc/server';
import type {
  FetchHandlerOptions,
  RPCHandlerOptions,
} from '@orpc/server/fetch';
import { RPCHandler } from '@orpc/server/fetch';
import { ZodToJsonSchemaConverter } from '@orpc/zod/zod4';

import { resolveCaller } from '@/middleware/auth';
import { openApiSpecOptions } from '@/openapi-spec';
import { modules } from '@/registry';
import { setupCronJobs } from '@/registry/cron';
import { registerModuleExtensions } from '@/registry/extensions';
import { initializeModuleRuntime } from '@/registry/runtime';
import { appRouter } from '@/router';
import {
  corsPlugins,
  MAX_REQUEST_BODY_BYTES,
  resolveClientIp,
  withSecurityHeaders,
} from '@/security';
import { initSentry } from '@/telemetry';

await configureLogger('chronos');
const logger = getLogger(['chronos', 'server']);

// Must run before auth handles any requests: installs module-owned preference
// field definitions and auth lifecycle hooks without kernel importing modules.
registerModuleExtensions();

initSentry();

if (env.mode === 'development') {
  logger.warn('Running in development mode, do not use in production!');
}

await prepareDb();
await initializeModuleRuntime();
await initializeRBAC();
setupCronJobs();
await initializeNotificationEngine(modules);

const isDevelopment = env.mode === 'development';

type ClientInterceptor = NonNullable<
  RPCHandlerOptions<ChronosContext>['clientInterceptors']
>[number];

/**
 * Turns anything a handler throws that is not already an `ORPCError` into a
 * logged `INTERNAL` error: the message is the raw one in development and the
 * generic one in production, so internal failures never leak their details.
 *
 * The log line carries the request id, the client address and the procedure
 * that failed, because a bare stack is not enough to tell *which* request
 * produced it once more than one is in flight.
 */
const errorBoundaryInterceptor: ClientInterceptor = async (options) => {
  const { context, path } = options;
  try {
    return await options.next();
  } catch (error) {
    if (error instanceof ORPCError) {
      throw error;
    }

    const err = error instanceof Error ? error : new Error(String(error));
    logger.error('UNCAUGHT API error occurred:', {
      context: {
        clientIp: context.clientIp,
        procedure: path.join('/'),
        requestId: context.requestId,
        userId: context.user?.id ?? context.session?.userId ?? null,
      },
      message: err.message,
      stack: err.stack,
    });

    throw new ORPCError('INTERNAL', {
      cause: err,
      message: isDevelopment ? err.message : 'Internal Server Error',
      status: apiErrors.INTERNAL.status,
    });
  }
};

type AdapterInterceptor = NonNullable<
  FetchHandlerOptions<ChronosContext>['adapterInterceptors']
>[number];

/**
 * Request log: `debug` line in development, structured `info` line otherwise.
 * Carries the request id so it can be joined to the error boundary's line and
 * to a client's `x-request-id` response header.
 */
const timingInterceptor: AdapterInterceptor = async (options) => {
  const start = Date.now();
  const result = await options.next();
  const ms = Date.now() - start;

  const status = result.response?.status ?? 404;
  const { method } = options.request;
  const { url } = options.request;
  const {
    context: { clientIp, requestId, user },
  } = options;

  if (isDevelopment) {
    logger.debug(`${method} ${url} - ${ms}ms`, {
      duration: ms,
      method,
      requestId,
      status,
      url,
      user: user ? { email: user.email, id: user.id } : null,
    });

    return result;
  }

  logger.info('Received request', {
    duration: ms,
    ip: clientIp,
    method,
    requestId,
    status,
    ua: options.request.headers.get('user-agent') ?? 'unknown',
    url,
    user: user ? { email: user.email, id: user.id } : null,
  });

  return result;
};

const openApiPlugin = new OpenAPIReferencePlugin<ChronosContext>({
  docsPath: '/doc/swagger',
  docsProvider: 'swagger',
  docsTitle: 'Chronos backend API',
  schemaConverters: [new ZodToJsonSchemaConverter()],
  specGenerateOptions: openApiSpecOptions,
  specPath: '/doc/openapi.json',
});

export const rpcHandler = new RPCHandler<ChronosContext>(appRouter, {
  adapterInterceptors: [timingInterceptor],
  clientInterceptors: [errorBoundaryInterceptor],
  plugins: corsPlugins(),
});

export const openApiHandler = new OpenAPIHandler<ChronosContext>(appRouter, {
  adapterInterceptors: [timingInterceptor],
  clientInterceptors: [errorBoundaryInterceptor],
  plugins: [...corsPlugins(), openApiPlugin],
});

const buildContext = async (
  request: Request,
  srv: Bun.Server<DeviceSocketData>,
  requestId: string
): Promise<ChronosContext> => ({
  ...(await resolveCaller(request.headers)),
  clientIp: resolveClientIp(request, srv),
  reqHeaders: request.headers,
  // Echoed on the response as `x-request-id`, so a client can name the exact
  // request it is reporting and the line can be found in the log stream.
  requestId,
});

// Bun caps the whole request head at 16 KiB and answers 431 before routing, but
// the OAuth proxy hands a preview its entire login payload in the query string.
// Bun takes a bigger cap only as a launch flag or through node:http's setter
// (`Bun.serve({ maxHeaderSize })` and NODE_OPTIONS are ignored; the setter is
// undocumented — verified on Bun 1.4.4 — so if a future Bun drops it the 431s
// come back quietly). Setting it here keeps `bun dev` free of shell syntax.
Object.assign(http, { maxHeaderSize: env.maxHttpHeaderSize });
logger.debug('request head cap applied', {
  maxHeaderSize: http.maxHeaderSize,
});

export const server = Bun.serve<DeviceSocketData>({
  fetch: async (request, srv) => {
    const url = new URL(request.url);

    // Minted before any dispatch so the unsubscribe pages, which are outside
    // oRPC, can log it and echo it too — and so the context and the echoed
    // header are always the same id.
    const requestId =
      request.headers.get('x-request-id') ?? crypto.randomUUID();

    // The aegis firmware speaks a hand-rolled JSON protocol over this socket,
    // not oRPC, so it is handled before either handler.
    if (url.pathname === DOORLOCK_SOCKET_PATH) {
      return upgradeDoorlockSocket(request, srv, requestId);
    }

    // better-auth owns /api/auth/*; it answers its own JSON and HTML.
    if (url.pathname.startsWith('/api/auth/')) {
      const response = withSecurityHeaders(
        await handleAuditedAuth(
          request,
          requestId,
          resolveClientIp(request, srv)
        ),
        url.pathname
      );
      response.headers.set('x-request-id', requestId);
      return response;
    }

    // The unsubscribe pages are HTML forms and links from emails: no envelope,
    // no oRPC.
    if (url.pathname === '/api/notifications/unsubscribe') {
      const response = withSecurityHeaders(
        await handleUnsubscribe(
          request,
          requestId,
          resolveClientIp(request, srv)
        ),
        url.pathname
      );
      response.headers.set('x-request-id', requestId);
      return response;
    }

    const context = await buildContext(request, srv, requestId);
    const { matched, response } = url.pathname.startsWith('/api/rpc/')
      ? await rpcHandler.handle(request, { context, prefix: '/api/rpc' })
      : await openApiHandler.handle(request, { context, prefix: '/api' });

    const final = withSecurityHeaders(
      matched && response
        ? response
        : new Response('Not found', { status: 404 }),
      url.pathname
    );
    final.headers.set('x-request-id', requestId);

    return final;
  },
  maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
  port: env.port,
  websocket: doorlockSocketHandlers,
});
registerDoorlockSocketServer(server);

logger.info(`chronos listening on http://localhost:${env.port}`);

const handleShutdown = async () => {
  logger.info('Shutting down chronos...');
  await server.stop();
  logger.info('Shutdown complete, exiting.');
  process.exit(0);
};

process.on('SIGINT', () => {
  void handleShutdown();
});
process.on('SIGTERM', () => {
  void handleShutdown();
});
