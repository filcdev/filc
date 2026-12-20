import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import type { rolesContract } from '../contract';

export type MutationCallbacks = {
  onSaved?: () => void;
};

export type RolesApi = ContractRouterClient<{
  roles: typeof rolesContract;
}>;

export type RolesOrpc = ReturnType<typeof createTanstackQueryUtils<RolesApi>>;

const runtime = () => getIrisRuntime<RolesOrpc, RolesApi>().orpc;

type RolesResponse = Awaited<ReturnType<RolesApi['roles']['list']>>;

export type Role = RolesResponse['items'][number];

/** Full role list with permissions. */
export function useRoles() {
  const { orpc } = getIrisRuntime<RolesOrpc, RolesApi>();
  return useQuery(orpc.roles.list.queryOptions());
}

/** Known permission strings for role editing. */
export function usePermissions() {
  const { orpc } = getIrisRuntime<RolesOrpc, RolesApi>();
  return useQuery({
    ...orpc.roles.permissions.queryOptions(),
    select: (payload) => payload.items,
  });
}

/** Kept in sync by every role write: the list is the only cached role view. */
function useInvalidateRoles() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: runtime().roles.list.key(),
    });
}

/** Create a role with an initial permission set. */
export function useCreateRole({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateRoles();
  const { t } = useTranslation();
  return useMutation(
    runtime().roles.create.mutationOptions({
      onError: () => {
        toast.error(t('roles.createError'));
      },
      onSuccess: () => {
        toast.success(t('roles.createSuccess'));
        void invalidate();
        onSaved?.();
      },
    })
  );
}

/** Update the permission set of an existing role. */
export function useUpdateRole({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateRoles();
  const { t } = useTranslation();
  return useMutation(
    runtime().roles.update.mutationOptions({
      onError: () => {
        toast.error(t('roles.updateError'));
      },
      onSuccess: () => {
        toast.success(t('roles.updateSuccess'));
        void invalidate();
        onSaved?.();
      },
    })
  );
}

/** Delete a role by name. */
export function useDeleteRole({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateRoles();
  const { t } = useTranslation();
  return useMutation(
    runtime().roles.delete.mutationOptions({
      onError: () => {
        toast.error(t('roles.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('roles.deleteSuccess'));
        void invalidate();
        onSaved?.();
      },
    })
  );
}
