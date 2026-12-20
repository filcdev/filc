import { describe, expect, it, mock } from 'bun:test';

const defaults: Record<string, string> = {
  CHRONOS_ADMIN_EMAIL: 'admin@example.test',
  CHRONOS_AUTH_SECRET: btoa('0'.repeat(32)),
  CHRONOS_BASE_URL: 'https://filc.test',
  CHRONOS_DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/filc',
  CHRONOS_ENTRA_CLIENT_ID: 'test-client',
  CHRONOS_ENTRA_TENANT_ID: 'test-tenant',
};
for (const [key, value] of Object.entries(defaults)) {
  process.env[key] ??= value;
}

// The door-lock module imports the server entrypoint for its WebSocket upgrade;
// this test only inspects the router, so the server is stubbed out.
await mock.module('@/index', () => ({ server: {} }));
await mock.module('@logtape/logtape', () => ({
  getLogger: () => ({
    debug: () => undefined,
    error: () => undefined,
    info: () => undefined,
    trace: () => undefined,
    warn: () => undefined,
    warning: () => undefined,
  }),
}));

await import('@/env-config');
const { appContract } = await import('@filcdev/api/contract');
const { auditLog } = await import('@filcdev/module-activity-log/public');
const { getRouter } = await import('@orpc/server');
const { appRouter } = await import('@/router');

const MUTATION_METHODS = new Set(['DELETE', 'PATCH', 'POST', 'PUT']);

type ContractProcedure = {
  '~orpc'?: {
    route?: { method?: string; operationId?: string };
  };
};

const collectMutations = (
  node: unknown,
  path: string[] = []
): { method: string; operationId?: string; path: string[] }[] => {
  if (!node || typeof node !== 'object') {
    return [];
  }
  const procedure = node as ContractProcedure;
  const route = procedure['~orpc']?.route;
  if (route && typeof route.method === 'string') {
    return MUTATION_METHODS.has(route.method.toUpperCase())
      ? [{ method: route.method, operationId: route.operationId, path }]
      : [];
  }
  return Object.entries(node as Record<string, unknown>).flatMap(
    ([key, value]) =>
      key === '~orpc' ? [] : collectMutations(value, [...path, key])
  );
};

describe('contract-wide mutation audit coverage', () => {
  it('installs the automatic audit middleware on every mutating procedure', () => {
    const mutations = collectMutations(appContract);
    expect(mutations.length).toBeGreaterThan(0);

    for (const mutation of mutations) {
      const procedure = getRouter(appRouter, mutation.path) as
        | { '~orpc'?: { middlewares?: unknown[]; route?: { method?: string } } }
        | undefined;
      expect(procedure).toBeDefined();
      const meta = procedure?.['~orpc'];
      expect(meta?.route?.method).toBe(mutation.method);
      expect(meta?.middlewares?.[0]).toBe(auditLog);
    }
  });
});
