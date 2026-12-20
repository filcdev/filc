import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import type { modulesContract } from '../contract';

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

export { useModuleNavFilter } from '@filcdev/iris-runtime/module-nav-filter';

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
