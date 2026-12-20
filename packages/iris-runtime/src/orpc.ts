import type {
  EnsureQueryDataOptions,
  QueryClient,
  QueryKey,
} from '@tanstack/react-query';
import { createIsomorphicFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';

import { fallbackApiOrigin, requestOrigin } from './request';

/** The API base as a URL prefix: image URLs are built from it by hand. */
export const apiBaseUrl = '/api';

export type IrisApiClientOptions = {
  credentials?: 'include' | 'omit' | 'same-origin';
  headers?: () => Headers;
  url: string | (() => string | Promise<string>);
};

/**
 * Build the app's API client per environment: the browser talks to its own
 * origin, while a server render forwards the incoming request's headers and
 * resolves the public origin, so SSR sees the same deployment as the browser.
 */
export function createIrisApiClient<T>(
  createClient: (options: IrisApiClientOptions) => T
): T {
  return createIsomorphicFn()
    .client(() =>
      createClient({
        credentials: 'include',
        // Absolute, not the relative `/api/rpc`: oRPC's link codec builds a
        // `URL` from this value, and the browser constructor rejects a relative
        // one outright, so every browser-side call threw before it was sent.
        // The page's own origin is the right host — iris and Chronos share one
        // origin through the dev proxy and the platform proxy alike.
        url: () => `${window.location.origin}${apiBaseUrl}/rpc`,
      })
    )
    .server(() =>
      createClient({
        headers: () => new Headers(getRequestHeaders()),
        // The origin the request came in on, so a server render talks to the
        // same deployment the browser would (iris and Chronos share one public
        // origin). `requestOrigin` honours `x-forwarded-*`, which `getRequest`
        // does not — behind the platform proxy the two disagree.
        url: () => `${requestOrigin() ?? fallbackApiOrigin}${apiBaseUrl}/rpc`,
      })
    )();
}

type IrisRuntime = {
  api: unknown;
  orpc: unknown;
};

let runtime: IrisRuntime | undefined;

/**
 * Register the app's API client so module UI hooks can use the same typed
 * `orpc` utilities without importing app aliases or the composed API contract.
 */
export function configureIrisRuntime(next: {
  api: unknown;
  orpc: unknown;
}): void {
  runtime = next;
}

/**
 * Read the configured client. Module UI calls this inside hooks/handlers
 * rather than at module scope, so module evaluation order cannot race the
 * app's configuration.
 */
export function getIrisRuntime<TOrpc, TApi>(): {
  api: TApi;
  orpc: TOrpc;
} {
  if (!runtime) {
    throw new Error(
      'Iris runtime is not configured; import the app orpc module before using module UI.'
    );
  }
  return runtime as { api: TApi; orpc: TOrpc };
}

/**
 * Fill the render's query cache with one query, dropping a refused one.
 *
 * Every screen is reachable without a session, so a server-side prefetch of
 * session-scoped data is refused for an anonymous visitor. The failed query has
 * to leave the cache again — a dehydrated error state is what the browser
 * would hydrate and render — so the browser refetches once it knows who it is.
 */
export const prefetch = async <
  TQueryFnData,
  TError,
  TQueryKey extends QueryKey,
  TData = TQueryFnData,
>(
  queryClient: QueryClient,
  options: EnsureQueryDataOptions<TQueryFnData, TError, TData, TQueryKey>
): Promise<TData | undefined> => {
  try {
    return await queryClient.ensureQueryData(options);
  } catch {
    queryClient.removeQueries({ queryKey: options.queryKey });
    return undefined;
  }
};
