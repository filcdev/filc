import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import type { UseQueryOptions } from '@tanstack/react-query';

import type { timetableContract } from '../contract';

export type TimetableApi = ContractRouterClient<{
  timetable: typeof timetableContract;
}>;

export type TimetableOrpc = ReturnType<
  typeof createTanstackQueryUtils<TimetableApi>
>;

/** A cohort row as the app-local cohort list endpoint returns it. */
export type Cohort = {
  classroomIds: string[] | null;
  id: string;
  name: string;
  short: string;
  teacherId: string | null;
  timetableId: string | null;
};

/** A user option for the teacher assignment picker. */
export type TeacherUserOption = {
  email: string;
  id: string;
  name: string;
  nickname?: string | null;
};

type CohortApi = {
  cohort: { cohort: () => Promise<{ items: Cohort[] }> };
};
type CohortOrpc = {
  cohort: {
    cohort: {
      key: () => readonly unknown[];
      queryOptions: () => UseQueryOptions<
        { items: Cohort[] },
        Error,
        { items: Cohort[] },
        readonly unknown[]
      >;
    };
  };
};

type PingApi = {
  ping: { time: () => Promise<{ timeZone: string; unixMs: number }> };
};
type PingOrpc = {
  ping: { time: { key: () => readonly unknown[] } };
};

type UsersApi = {
  users: {
    list: (input: { limit: number; offset: number }) => Promise<{
      items: TeacherUserOption[];
      total: number;
    }>;
  };
};

export type TimetableRuntimeApi = TimetableApi & CohortApi & PingApi & UsersApi;

export type TimetableRuntimeOrpc = TimetableOrpc & CohortOrpc & PingOrpc;

const runtime = () =>
  getIrisRuntime<TimetableRuntimeOrpc, TimetableRuntimeApi>();

/**
 * Lazy views onto the configured app client. Top-level proxying keeps each
 * hook's call shape unchanged while resolving the runtime inside the call, so
 * module evaluation order cannot race the app's `configureIrisRuntime`.
 */
export const api = new Proxy({} as TimetableRuntimeApi, {
  get: (_target, property) =>
    Reflect.get(
      runtime().api,
      property
    ) as TimetableRuntimeApi[keyof TimetableRuntimeApi],
});

export const orpc = new Proxy({} as TimetableRuntimeOrpc, {
  get: (_target, property) =>
    Reflect.get(
      runtime().orpc,
      property
    ) as TimetableRuntimeOrpc[keyof TimetableRuntimeOrpc],
});
