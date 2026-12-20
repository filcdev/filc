import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import { useQuery } from '@tanstack/react-query';
import type { UseQueryOptions } from '@tanstack/react-query';
import { useSearch } from '@tanstack/react-router';
import { useMemo } from 'react';

import type { NavigatorKioskHeartbeat } from './kiosk-screen';
import { NavigatorKioskScreen } from './kiosk-screen';

const HEARTBEAT_INTERVAL = 30 * 1000;
const APP_VERSION = import.meta.env.VITE_APP_VERSION ?? 'dev';

type HeartbeatResponse =
  | { registered: false }
  | {
      enabled: false;
      kiosk: { id: string; kind: string; name: string };
      registered: true;
    }
  | {
      enabled: true;
      kiosk: { config: unknown; id: string; kind: string; name: string };
      registered: true;
    };

type HeartbeatOrpc = {
  kiosk: {
    heartbeat: {
      queryOptions: (input: {
        input: { appVersion: string; machineId: string };
      }) => UseQueryOptions<
        HeartbeatResponse,
        Error,
        HeartbeatResponse,
        readonly unknown[]
      >;
    };
  };
};

function moduleDisabledId(error: unknown): string | undefined {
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

function normalizeHeartbeat(raw: HeartbeatResponse): NavigatorKioskHeartbeat {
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

function useNavigatorKioskHeartbeat(
  machineId: string
): NavigatorKioskHeartbeat | undefined {
  const { orpc } = getIrisRuntime<HeartbeatOrpc, unknown>();
  const query = useQuery({
    ...orpc.kiosk.heartbeat.queryOptions({
      input: { appVersion: APP_VERSION, machineId },
    }),
    refetchInterval: HEARTBEAT_INTERVAL,
    retry: (failureCount, error) =>
      moduleDisabledId(error) === undefined && failureCount < 2,
  });
  return useMemo(() => {
    if (query.isError) {
      const moduleId = moduleDisabledId(query.error);
      if (moduleId) {
        return { moduleId, state: 'module-disabled' };
      }
      if (!query.data) {
        return { state: 'unavailable' };
      }
    }
    return query.data ? normalizeHeartbeat(query.data) : undefined;
  }, [query.data, query.error, query.isError]);
}

/** Navigator kiosk route mounted under `/kiosk` with the app's API runtime. */
export function NavigatorKioskRoutePage() {
  const search: unknown = useSearch({ strict: false });
  const { machine } = search as { machine: string };
  const heartbeat = useNavigatorKioskHeartbeat(machine);
  const { orpc } = getIrisRuntime<unknown, unknown>();
  return (
    <NavigatorKioskScreen
      heartbeat={heartbeat}
      machine={machine}
      runtime={{ orpc }}
    />
  );
}
