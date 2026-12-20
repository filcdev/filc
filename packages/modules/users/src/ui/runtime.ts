import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import type { UseQueryOptions } from '@tanstack/react-query';

import type { usersContract } from '../contract';

export type UsersApi = ContractRouterClient<{
  users: typeof usersContract;
}>;

export type UsersOrpc = ReturnType<typeof createTanstackQueryUtils<UsersApi>>;

export type Cohort = { id: string; name: string };
export type Role = { can: string[]; name: string };

type CohortApi = {
  cohort: { cohort: () => Promise<{ items: Cohort[] }> };
};
type CohortOrpc = {
  cohort: {
    cohort: {
      queryOptions: () => UseQueryOptions<
        { items: Cohort[] },
        Error,
        { items: Cohort[] },
        readonly unknown[]
      >;
    };
  };
};

type RolesApi = {
  roles: { list: () => Promise<{ items: Role[]; total: number }> };
};
type RolesOrpc = {
  roles: {
    list: {
      key: () => readonly unknown[];
      queryOptions: () => UseQueryOptions<
        { items: Role[]; total: number },
        Error,
        { items: Role[]; total: number },
        readonly unknown[]
      >;
    };
  };
};

export type UsersRuntimeApi = UsersApi & CohortApi & RolesApi;
export type UsersRuntimeOrpc = UsersOrpc & CohortOrpc & RolesOrpc;

const runtime = () => getIrisRuntime<UsersRuntimeOrpc, UsersRuntimeApi>();

export const api = new Proxy({} as UsersRuntimeApi, {
  get: (_target, property) =>
    Reflect.get(
      runtime().api,
      property
    ) as UsersRuntimeApi[keyof UsersRuntimeApi],
});

export const orpc = new Proxy({} as UsersRuntimeOrpc, {
  get: (_target, property) =>
    Reflect.get(
      runtime().orpc,
      property
    ) as UsersRuntimeOrpc[keyof UsersRuntimeOrpc],
});
