import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { toast } from 'sonner';

import type { modulesContract } from '../contract';
import { isModuleNavVisible } from './module-flags';

export type ModulesApi = ContractRouterClient<{
  modules: typeof modulesContract;
}>;

export type ModulesOrpc = ReturnType<
  typeof createTanstackQueryUtils<ModulesApi>
>;

const runtime = () => getIrisRuntime<ModulesOrpc, ModulesApi>();

type ModuleList = Awaited<ReturnType<ModulesApi['modules']['list']>>;

export function useModules(options?: { enabled?: boolean }) {
  const { orpc } = runtime();
  return useQuery({
    ...orpc.modules.list.queryOptions(),
    enabled: options?.enabled ?? true,
    staleTime: 0,
  });
}

/**
 * Predicate for module-owned shell navigation. It shares the module list query
 * cache, so toggling a module in `/admin/modules` updates the sidebar/navbar in
 * the same render.
 */
export function useModuleNavFilter(enabled = true) {
  const { data } = useModules({ enabled });
  const states = data?.items;
  return useCallback(
    (moduleId?: string) => isModuleNavVisible(states, moduleId),
    [states]
  );
}

export function useUpdateModule() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation(
    runtime().orpc.modules.update.mutationOptions({
      onError: (error) => {
        toast.error(t('featureFlags.updateError'), {
          description: error instanceof Error ? error.message : undefined,
        });
        void queryClient.invalidateQueries({
          queryKey: runtime().orpc.modules.list.key(),
        });
      },
      onSuccess: (state) => {
        const moduleName = t(`modules.${state.id}.name`, {
          defaultValue: state.id,
        });
        toast.success(
          t(
            state.enabled
              ? 'featureFlags.enabledToast'
              : 'featureFlags.disabledToast',
            {
              module: moduleName,
            }
          )
        );
        queryClient.setQueryData<ModuleList>(
          runtime().orpc.modules.list.queryOptions().queryKey,
          (current) =>
            current
              ? {
                  ...current,
                  items: current.items.map((item) =>
                    item.id === state.id ? state : item
                  ),
                }
              : current
        );
        void queryClient.invalidateQueries({
          queryKey: runtime().orpc.modules.list.key(),
        });
      },
    })
  );
}
