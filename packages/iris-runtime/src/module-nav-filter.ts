import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { getIrisRuntime } from './orpc';

type ModuleStateLike = { enabled: boolean; id: string };

type ModulesListOrpc = {
  modules: {
    list: {
      queryOptions: () => import('@tanstack/react-query').UseQueryOptions<
        { items: ModuleStateLike[] },
        Error,
        { items: ModuleStateLike[] },
        readonly unknown[]
      >;
    };
  };
};

/**
 * Whether a shell navigation entry owned by `moduleId` should be shown. Until
 * the module list has loaded (or when it is unavailable to the caller) entries
 * stay visible; once loaded, only enabled modules keep their navigation.
 */
export const isModuleNavVisible = (
  states: readonly ModuleStateLike[] | undefined,
  moduleId?: string
): boolean =>
  !moduleId ||
  !states ||
  states.some((state) => state.id === moduleId && state.enabled);

/**
 * Predicate for module-owned shell navigation. It shares the module list
 * query cache, so toggling a module in `/admin/modules` updates the
 * sidebar/navbar in the same render.
 */
export function useModuleNavFilter(enabled = true) {
  const { orpc } = getIrisRuntime<ModulesListOrpc, unknown>();
  const { data } = useQuery({
    ...orpc.modules.list.queryOptions(),
    enabled,
    staleTime: 0,
  });
  const states = data?.items;
  return useCallback(
    (moduleId?: string) => isModuleNavVisible(states, moduleId),
    [states]
  );
}
