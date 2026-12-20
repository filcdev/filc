import { apiBaseUrl, getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import type { notificationsContract } from '../contract';
import { useTranslation } from './i18n';

export type NotificationApi = ContractRouterClient<{
  notifications: typeof notificationsContract;
}>;

export type NotificationOrpc = ReturnType<
  typeof createTanstackQueryUtils<NotificationApi>
>;

const notificationsRuntime = () =>
  getIrisRuntime<NotificationOrpc, NotificationApi>();

const notificationsOrpc = () => notificationsRuntime().orpc;
const notificationsApi = () => notificationsRuntime().api;

type NotificationListPayload = Awaited<
  ReturnType<NotificationApi['notifications']['list']>
>;

/** One page of notifications plus how many match the filters in total. */
export type NotificationListResult = NotificationListPayload;

/** A single notification as returned by the list endpoint. */
export type NotificationItem = NotificationListPayload['items'][number];

/** Per-user notification preferences owned by the notifications module. */
export type NotificationSettings = Awaited<
  ReturnType<NotificationApi['notifications']['settings']>
>;

type NotificationListFilters = {
  dateFrom: string;
  dateTo: string;
  page: number;
  pageSize: number;
  type: string;
  unread: string;
};

export function useNotifications(
  filters: NotificationListFilters,
  options: { enabled?: boolean } = {}
) {
  const { dateFrom, dateTo, page, pageSize, type, unread } = filters;
  const enabled = options.enabled ?? true;
  return useQuery({
    ...notificationsOrpc().notifications.list.queryOptions({
      input: {
        limit: pageSize,
        offset: page * pageSize,
        ...(type === 'all' ? {} : { type }),
        ...(unread === 'true' || unread === 'false' ? { unread } : {}),
        ...(dateFrom ? { dateFrom } : {}),
        ...(dateTo ? { dateTo } : {}),
      },
    }),
    enabled,
  });
}

/** Mark a single notification as read. */
export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation(
    notificationsOrpc().notifications.markAsRead.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: notificationsOrpc().notifications.key(),
        });
      },
    })
  );
}

/** Mark every notification as read. */
export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    notificationsOrpc().notifications.markAllAsRead.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: notificationsOrpc().notifications.key(),
        });
        toast.success(t('notifications.history.markRead'));
      },
    })
  );
}

type UpdateSettingsPayload = Parameters<
  NotificationApi['notifications']['updateSettings']
>[0];

/** Options accepted by useUpdateNotificationSettings. */
type UpdateSettingsCallbacks = {
  /** Called after the settings are saved successfully. */
  onSaved?: () => void;
  /** Skip the success toast for a field that saves as it changes. */
  silent?: boolean;
};

/** Unread notification count for the badge; polls every 30s while signed in. */
export function useUnreadNotificationCount(userId: string | undefined) {
  return useQuery({
    ...notificationsOrpc().notifications.unreadCount.queryOptions(),
    enabled: !!userId,
    // Scoped to the user so a different account never reuses this count.
    queryKey: [
      ...notificationsOrpc().notifications.unreadCount.key(),
      userId ?? '',
    ],
    refetchInterval: 30_000,
  });
}

/** Five most recent unread notifications; polls every 30s while signed in. */
export function useRecentNotifications(userId: string | undefined) {
  return useQuery({
    ...notificationsOrpc().notifications.list.queryOptions({
      input: { limit: 5, offset: 0, unread: 'true' },
    }),
    enabled: !!userId,
    // Scoped to the user so a different account never reuses this page.
    queryKey: [
      ...notificationsOrpc().notifications.list.key({
        input: { limit: 5, offset: 0, unread: 'true' },
      }),
      userId ?? '',
    ],
    refetchInterval: 30_000,
    select: (payload) => payload.items,
  });
}

/** Notification preference settings for the signed-in user. */
export function useNotificationSettings(enabled: boolean) {
  return useQuery({
    ...notificationsOrpc().notifications.settings.queryOptions(),
    enabled,
  });
}

/** Save notification preference settings. */
export function useUpdateNotificationSettings({
  onSaved,
  silent = false,
}: UpdateSettingsCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    mutationFn: (payload: UpdateSettingsPayload) =>
      notificationsApi().notifications.updateSettings(payload),
    onError: () => {
      toast.error(t('preferences.saveError'));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationsOrpc().notifications.settings.key(),
      });
      if (!silent) {
        toast.success(t('preferences.saveSuccess'));
      }
      onSaved?.();
    },
  });
}

/**
 * Opt out of notification emails via an unsubscribe token. The backend
 * answers an HTML page (not an oRPC procedure), so this hook posts the form
 * directly and emits no toast: the public page renders its own result panel.
 */
export function useUnsubscribe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      token,
      userId,
    }: {
      token: string;
      userId: string;
    }) => {
      const response = await fetch(`${apiBaseUrl}/notifications/unsubscribe`, {
        body: new URLSearchParams({ token, userId }),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        method: 'POST',
      });
      if (!response.ok) {
        throw new Error('Failed to update preferences');
      }
    },
    // Unsubscribing turns email off only: the per-type flags are untouched
    // server-side, so the settings query (the same preferences row) is stale.
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationsOrpc().notifications.settings.key(),
      });
    },
  });
}
