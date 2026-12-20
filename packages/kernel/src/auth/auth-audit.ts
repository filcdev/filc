import {
  type AuditOutcome,
  recordAuditEvent,
  withAuditContext,
} from '@filcdev/kernel/audit';
import { getLogger } from '@logtape/logtape';

import { auth } from './server';

const logger = getLogger(['chronos', 'auth', 'audit']);

const MUTATION_METHODS = new Set(['DELETE', 'PATCH', 'POST', 'PUT']);

const deriveAuthAction = (pathname: string): string => {
  const rest = pathname.replace(/^\/api\/auth\/?/, '');
  const segments = rest.split('/').filter(Boolean);
  return segments.length > 0 ? segments.join('.') : 'auth';
};

const outcomeForStatus = (status: number): AuditOutcome => {
  if (status < 400) {
    return 'success';
  }
  return status === 401 || status === 403 ? 'denied' : 'failure';
};

const readSession = async (headers: Headers, requestId: string) => {
  try {
    return await auth.api.getSession({ headers });
  } catch (error) {
    logger.debug('Auth audit session lookup failed', { error, requestId });
    return null;
  }
};

/** Merge the response's Set-Cookie name/value pairs over the request cookies. */
const mergeSetCookie = (
  requestCookies: string | null,
  setCookies: readonly string[]
): string => {
  const cookies = new Map<string, string>();
  const addPair = (pair: string) => {
    const separator = pair.indexOf('=');
    if (separator <= 0) {
      return;
    }
    cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
  };

  for (const part of (requestCookies ?? '').split(';')) {
    addPair(part.trim());
  }
  for (const setCookie of setCookies) {
    addPair(setCookie.split(';', 1)[0]?.trim() ?? '');
  }

  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
};

/**
 * Transport adapter for better-auth's `/api/auth/*` surface, which sits
 * outside the oRPC contract. Mutations emit a best-effort audit row; reads are
 * passed through untouched. Neither the request body nor the response is
 * stored, and headers/cookies/tokens never reach the audit metadata.
 */
export const handleAuditedAuth = async (
  request: Request,
  requestId: string,
  clientIp: string | null = null
): Promise<Response> => {
  if (!MUTATION_METHODS.has(request.method.toUpperCase())) {
    return auth.handler(request);
  }

  const path = new URL(request.url).pathname;
  const action = deriveAuthAction(path);
  const userAgent = request.headers.get('user-agent');
  const session = await readSession(request.headers, requestId);
  const preSessionActorId = session?.user?.id ?? null;

  return withAuditContext(
    {
      actorId: null,
      actorType: 'service',
      ipAddress: clientIp,
      requestId,
      source: 'auth',
      userAgent,
    },
    async () => {
      try {
        const response = await auth.handler(request);
        const { status } = response;
        let actorId = preSessionActorId;

        // A sign-in/up/verify response may mint the session cookie before the
        // request carried one; resolve it from the response cookies so the row
        // names the new actor. Redirects, failures and session-less responses
        // stay on the anonymous service fallback. Only headers are read, so
        // the response body is never consumed.
        if (actorId === null && response.ok) {
          const setCookies = response.headers.getSetCookie();
          if (setCookies.length > 0) {
            const headers = new Headers(request.headers);
            const cookie = mergeSetCookie(
              request.headers.get('cookie'),
              setCookies
            );
            if (cookie) {
              headers.set('cookie', cookie);
            }
            const postSession = await readSession(headers, requestId);
            actorId = postSession?.user?.id ?? null;
          }
        }

        await recordAuditEvent({
          action,
          actorId,
          actorType: actorId ? 'user' : 'service',
          entityId: actorId,
          entityType: 'auth',
          ipAddress: clientIp,
          metadata: { method: request.method, path, status },
          outcome: outcomeForStatus(status),
          requestId,
          source: 'auth',
          userAgent,
        });
        return response;
      } catch (error) {
        logger.error('Auth mutation failed', {
          action,
          error,
          path,
          requestId,
        });
        await recordAuditEvent({
          action,
          actorId: preSessionActorId,
          actorType: preSessionActorId ? 'user' : 'service',
          entityId: preSessionActorId,
          entityType: 'auth',
          ipAddress: clientIp,
          metadata: {
            errorName: error instanceof Error ? error.name : 'UnknownError',
            method: request.method,
            path,
          },
          outcome: 'failure',
          requestId,
          source: 'auth',
          userAgent,
        });
        throw error;
      }
    }
  );
};
