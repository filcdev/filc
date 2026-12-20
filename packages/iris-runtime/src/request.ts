import { createIsomorphicFn } from '@tanstack/react-start';
import { getRequestUrl } from '@tanstack/react-start/server';

/**
 * Absolute origin for a server render whose own origin could not be read.
 *
 * A relative origin is fatal for the callers below — oRPC builds a `URL` from
 * it, and the browser constructor rejects a relative one outright. The
 * development server is exactly that case: `getRequestUrl` answers nothing
 * there, so a server render has no origin of its own to use. Development points
 * straight at Chronos, which is also where the Vite proxy sends `/api`; behind
 * the platform proxy the request origin is always available and this is unused.
 */
export const fallbackApiOrigin =
  import.meta.env.VITE_API_ORIGIN ?? 'http://localhost:3001';

/**
 * The origin the request being rendered came in on, e.g.
 * `https://filc.petrik.hu`.
 *
 * `getRequestUrl()` is the accessor for this rather than `new
 * URL(getRequest().url)`: it returns a `URL` already, and it resolves the
 * origin from `x-forwarded-host` / `x-forwarded-proto` when they are present.
 * Behind the platform proxy the request object still carries the *internal*
 * origin, so parsing it would send a server render's API calls back to
 * localhost instead of out to Chronos.
 *
 * Returns `null` where there is no request origin to read — the development
 * server and the build both qualify — so callers use `fallbackApiOrigin`.
 */
export const requestOrigin = () =>
  createIsomorphicFn()
    .server(() => {
      try {
        return getRequestUrl({
          xForwardedHost: true,
          xForwardedProto: true,
        }).origin;
      } catch {
        return null;
      }
    })
    .client(() => null)();
