import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useKioskRuntime } from '../runtime';
import { HEARTBEAT_INTERVAL, REFETCH_INTERVALS } from '../utils/constants';

/** What Chronos knows about this box. */
export type KioskIdentity = { id: string; kind: string; name: string };

export type HeartbeatResponse =
  | { registered: false }
  | { enabled: false; kiosk: KioskIdentity; registered: true }
  | {
      enabled: true;
      kiosk: KioskIdentity & { config: unknown };
      registered: true;
    };

/**
 * The heartbeat collapsed into the states the box can be in. `config` is the
 * raw kind-specific blob; each screen parses it with its owning module schema.
 */
export type KioskStatus =
  | { state: 'unknown' }
  | { state: 'disabled'; kiosk: KioskIdentity }
  | { state: 'module-disabled'; moduleId: string }
  | { state: 'unavailable' }
  | { config: unknown; kiosk: KioskIdentity; state: 'enabled' };

type HeartbeatOrpc = {
  kiosk: {
    heartbeat: {
      queryOptions: (input: {
        input: { appVersion: string; machineId: string };
      }) => import('@tanstack/react-query').UseQueryOptions<
        HeartbeatResponse,
        Error,
        HeartbeatResponse,
        readonly unknown[]
      >;
    };
  };
};

function normalizeHeartbeat(raw: HeartbeatResponse): KioskStatus {
  if (!raw.registered) {
    return { state: 'unknown' };
  }

  if (!raw.enabled) {
    return { kiosk: raw.kiosk, state: 'disabled' };
  }

  return {
    config: raw.kiosk.config,
    kiosk: raw.kiosk,
    state: 'enabled',
  };
}

/** Module id carried by a `MODULE_DISABLED` heartbeat failure. */
export function moduleDisabledId(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') {
    return undefined;
  }
  const candidate = error as { code?: unknown; data?: unknown };
  if (candidate.code !== 'MODULE_DISABLED') {
    return undefined;
  }
  const data = candidate.data;
  if (!data || typeof data !== 'object') {
    return 'unknown';
  }
  const moduleId = (data as { moduleId?: unknown }).moduleId;
  return typeof moduleId === 'string' ? moduleId : 'unknown';
}

/**
 * Combine the latest heartbeat payload and error into one box state. A
 * disabled-module failure wins over stale data so a module toggle reaches an
 * already-running box; other transient errors keep the last known state.
 */
export function resolveKioskStatus(input: {
  data: HeartbeatResponse | undefined;
  error: unknown;
  isError: boolean;
}): KioskStatus | undefined {
  if (input.isError) {
    const moduleId = moduleDisabledId(input.error);
    if (moduleId) {
      return { moduleId, state: 'module-disabled' };
    }
    if (!input.data) {
      return { state: 'unavailable' };
    }
  }
  return input.data ? normalizeHeartbeat(input.data) : undefined;
}

/**
 * Tells Chronos this box is alive and reads back its status. Polls forever so
 * enrolling or re-enabling a box in Iris reaches it without a restart.
 */
export function useKioskHeartbeat(machineId: string): KioskStatus | undefined {
  const runtime = useKioskRuntime();
  const { orpc } = runtime as { orpc: HeartbeatOrpc };
  const query = useQuery({
    ...orpc.kiosk.heartbeat.queryOptions({
      input: { appVersion: runtime.appVersion, machineId },
    }),
    refetchInterval: HEARTBEAT_INTERVAL,
    retry: (failureCount, error) =>
      moduleDisabledId(error) === undefined && failureCount < 2,
  });

  return useMemo(
    () =>
      resolveKioskStatus({
        data: query.data,
        error: query.error,
        isError: query.isError,
      }),
    [query.data, query.error, query.isError]
  );
}

/** Shared refresh intervals used by the TV screen and hooks. */
export { REFETCH_INTERVALS };
