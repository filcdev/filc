import { sortCohorts } from '@filcdev/iris-runtime/cohort';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { api, orpc, type UsersApi } from './runtime';

export type MutationCallbacks = {
  onSaved?: () => void;
};

type UsersResponse = Awaited<ReturnType<UsersApi['users']['list']>>;

export type User = UsersResponse['items'][number];

/** Page size shared by the admin users page and its query. */
export const USERS_PAGE_SIZE = 20;

/** Paged user list for the admin users page. */
export function useUsers(page: number, search: string, role: string) {
  return useQuery(
    orpc.users.list.queryOptions({
      input: {
        limit: USERS_PAGE_SIZE,
        offset: (page - 1) * USERS_PAGE_SIZE,
        role: role || undefined,
        search,
      },
    })
  );
}

/** Cohort list for user pickers. */
export function useCohorts() {
  return useQuery({
    ...orpc.cohort.cohort.queryOptions(),
    select: (data) => sortCohorts(data.items),
  });
}

/** Role list for the user role picker. */
export function useRoles() {
  return useQuery(orpc.roles.list.queryOptions());
}

/** Update a user's nickname, cohort and roles. */
export function useUpdateUser({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (input: Parameters<typeof api.users.update>[0]) =>
      // An empty nickname means "leave it alone", not "clear it".
      api.users.update({ ...input, nickname: input.nickname || undefined }),
    onError: () => {
      toast.error(t('users.updateError'));
    },
    onSuccess: () => {
      toast.success(t('users.updateSuccess'));
      void queryClient.invalidateQueries({ queryKey: orpc.users.list.key() });
      onSaved?.();
    },
  });
}

/** Core preferences of the signed-in user. */
export function useUsersSettings(enabled: boolean) {
  return useQuery({
    ...orpc.users.settings.queryOptions(),
    enabled,
  });
}

/** Save core preferences; the language select autosaves with silent true. */
export function useUpdateUsersSettings({
  onSaved,
  silent = false,
}: MutationCallbacks & { silent?: boolean } = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    ...orpc.users.updateSettings.mutationOptions(),
    onError: () => {
      toast.error(t('preferences.saveError'));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: orpc.users.settings.key(),
      });
      if (!silent) {
        toast.success(t('preferences.saveSuccess'));
      }
      onSaved?.();
    },
  });
}
