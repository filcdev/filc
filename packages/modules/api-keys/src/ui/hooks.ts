import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import {
  type ApiKey,
  type ApiKeyRow,
  authClient,
} from '@filcdev/kernel/auth/client';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import type { adminApiKeysContract } from '../contract';

export type MutationCallbacks = {
  onSaved?: () => void;
};

export type AdminApiKeysApi = ContractRouterClient<{
  adminApiKeys: typeof adminApiKeysContract;
}>;

export type AdminApiKeysOrpc = ReturnType<
  typeof createTanstackQueryUtils<AdminApiKeysApi>
>;

const runtime = () => getIrisRuntime<AdminApiKeysOrpc, AdminApiKeysApi>();

type AdminApiKeyList = Awaited<
  ReturnType<AdminApiKeysApi['adminApiKeys']['list']>
>;

/** One API key as the admin table renders it, joined with its owner. */
export type AdminApiKey = AdminApiKeyList['items'][number];

/** Page size shared by the admin API-keys page and its query. */
export const ADMIN_API_KEYS_PAGE_SIZE = 20;

/** Query parameters for the admin API-key list. */
export type AdminApiKeysInput = Parameters<
  AdminApiKeysApi['adminApiKeys']['list']
>[0];

/** Update payload for the admin enable/disable toggle. */
export type AdminApiKeyUpdateInput = Parameters<
  AdminApiKeysApi['adminApiKeys']['update']
>[0];

/**
 * React Query options for one page of every user's API keys, exported so a
 * route loader can prefetch exactly what the hook reads.
 */
export function adminApiKeysQueryOptions(input: AdminApiKeysInput) {
  return runtime().orpc.adminApiKeys.list.queryOptions({ input });
}

/** Every user's API keys, newest first. */
export function useAdminApiKeys(input: AdminApiKeysInput) {
  return useQuery(adminApiKeysQueryOptions(input));
}

/** Kept in sync by every admin key write: the list is the only cached view. */
function useInvalidateAdminApiKeys() {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({
      queryKey: runtime().orpc.adminApiKeys.list.key(),
    });
}

/** Enable or disable any user's key. */
export function useAdminUpdateApiKey({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateAdminApiKeys();
  const { t } = useTranslation();
  return useMutation(
    runtime().orpc.adminApiKeys.update.mutationOptions({
      onError: () => {
        toast.error(t('adminApiKeys.updateError'));
      },
      onSuccess: () => {
        toast.success(t('adminApiKeys.updateSuccess'));
        void invalidate();
        onSaved?.();
      },
    })
  );
}

/** Revoke any user's key. */
export function useAdminDeleteApiKey({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateAdminApiKeys();
  const { orpc } = runtime();
  const { t } = useTranslation();
  return useMutation(
    orpc.adminApiKeys.delete.mutationOptions({
      onError: () => {
        toast.error(t('adminApiKeys.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('adminApiKeys.deleteSuccess'));
        void invalidate();
        onSaved?.();
      },
    })
  );
}

/** One API key as the list endpoint returns it — never the raw secret. */
export type UserApiKey = ApiKeyRow;

/** `create` also hands back the raw secret, so it takes one more callback. */
export type CreateApiKeyCallbacks = MutationCallbacks & {
  /** Receives the created key, whose `key` field is the raw secret. */
  onCreated?: (apiKey: ApiKey) => void;
};

/**
 * better-auth answers `{ data, error }` instead of throwing, so a failure would
 * otherwise read as a React Query *success*. Every call below routes the two
 * halves through this, which turns the error half into a real `Error` — keeping
 * the server's message — so `onError` and `isError` behave as usual.
 */
function unwrap<T>(
  data: T | null,
  error: { message?: string } | null,
  fallback: string
): T {
  if (data === null) {
    throw new Error(error?.message || fallback);
  }
  return data;
}

/**
 * Every API key owned by `userId`; the query stays idle until a session is
 * known.
 *
 * The endpoints are better-auth's, not oRPC's, so there is no generated query
 * key to reuse; scoping the key by user id keeps one user's cache from being
 * served to the next after a sign-in.
 */
export function useApiKeys(userId: string | undefined) {
  return useQuery({
    enabled: userId !== undefined,
    queryFn: async () => {
      const result = await authClient.apiKey.list({ query: {} });
      return unwrap(result.data, result.error, 'Failed to load API keys');
    },
    queryKey: ['api-keys', userId],
  });
}

/** Create a key. The resolved payload carries the raw secret exactly once. */
export function useCreateApiKey({
  onCreated,
  onSaved,
}: CreateApiKeyCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async (input: { expiresIn?: number; name: string }) => {
      const result = await authClient.apiKey.create(input);
      return unwrap(result.data, result.error, t('apiKeys.createError'));
    },
    onError: (error: Error) => {
      toast.error(error.message || t('apiKeys.createError'));
    },
    onSuccess: (apiKey) => {
      toast.success(t('apiKeys.createSuccess'));
      void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      // The secret exists only on this response, so it is handed to the caller
      // *before* `onSaved` — which is what lets a dialog close on save while
      // still having captured the key.
      onCreated?.(apiKey);
      onSaved?.();
    },
  });
}

/** Rename a key or flip its `enabled` flag. */
export function useUpdateApiKey({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async (input: {
      enabled?: boolean;
      keyId: string;
      name?: string;
    }) => {
      const result = await authClient.apiKey.update(input);
      return unwrap(result.data, result.error, t('apiKeys.updateError'));
    },
    onError: (error: Error) => {
      toast.error(error.message || t('apiKeys.updateError'));
    },
    onSuccess: () => {
      toast.success(t('apiKeys.updateSuccess'));
      void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      onSaved?.();
    },
  });
}

/** Revoke a key: the secret becomes unusable immediately and cannot be restored. */
export function useDeleteApiKey({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: async (input: { keyId: string }) => {
      const result = await authClient.apiKey.delete(input);
      return unwrap(result.data, result.error, t('apiKeys.deleteError'));
    },
    onError: (error: Error) => {
      toast.error(error.message || t('apiKeys.deleteError'));
    },
    onSuccess: () => {
      toast.success(t('apiKeys.deleteSuccess'));
      void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
      onSaved?.();
    },
  });
}
