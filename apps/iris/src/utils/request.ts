import {
  fallbackApiOrigin,
  requestOrigin,
} from '@filcdev/iris-runtime/request';
import type { AuthSession } from '@filcdev/kernel/auth';
import { createIsomorphicFn } from '@tanstack/react-start';
import { getCookie, getRequestHeaders } from '@tanstack/react-start/server';

/** The language the browser asked for, resolved once per request. */
export const fetchLanguage = () =>
  createIsomorphicFn()
    .server(() => getCookie('filc.language') ?? 'hu')
    .client(() => 'hu')();

/**
 * The signed-in session of the request being rendered, or `null`.
 *
 * better-auth's client only fetches a session from a mounted atom, which never
 * happens while server-rendering — a server render would always look signed
 * out — so the session is read here once, with the incoming cookie, and handed
 * to the tree by the root route.
 */
export const fetchSession = (): Promise<AuthSession | null> =>
  createIsomorphicFn()
    .server(async () => {
      // Without an origin to read — the development server — the read used to
      // bail out, which left every server render looking signed out and sent the
      // browser's guard to /auth/login on the next refresh.
      const origin = requestOrigin() ?? fallbackApiOrigin;

      try {
        const response = await fetch(`${origin}/api/auth/get-session`, {
          headers: getRequestHeaders(),
        });
        // better-auth answers 200 with nulls when nobody is signed in; anything
        // else means the session is unknown, which is the signed-out variant too.
        return response.ok
          ? ((await response.json()) as AuthSession | null)
          : null;
      } catch {
        // This runs in the root route's `beforeLoad`, so a lookup that throws
        // fails the whole render and leaves the browser to redo it. An
        // unreachable or slow auth endpoint is a signed-out render, not a
        // broken page.
        return null;
      }
    })
    .client(() => Promise.resolve(null))();
