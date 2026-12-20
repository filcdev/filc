import { sortCohorts } from '@filcdev/iris-runtime/cohort';
import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { toast } from 'sonner';

import type { newsContract } from '../contract';
import type { MutationCallbacks } from './types';

export type NewsApi = ContractRouterClient<{
  news: typeof newsContract;
}>;

/** A cohort choice from the app-local cohort list endpoint. */
export type Cohort = { id: string; name: string };

/** A kiosk row, as the announcement audience picker needs it. */
export type NewsKiosk = { id: string; kind: string; name: string };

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

type KioskOrpc = {
  kiosk: {
    list: {
      queryOptions: () => UseQueryOptions<
        { items: NewsKiosk[] },
        Error,
        { items: NewsKiosk[] },
        readonly unknown[]
      >;
    };
  };
};

export type NewsOrpc = ReturnType<typeof createTanstackQueryUtils<NewsApi>> &
  CohortOrpc &
  KioskOrpc;

const newsOrpc = () => getIrisRuntime<NewsOrpc, NewsApi>().orpc;

type AnnouncementsResponse = Awaited<
  ReturnType<NewsApi['news']['announcements']['list']>
>;

export type AnnouncementItem = AnnouncementsResponse['items'][number];

export type AnnouncementPayload = Parameters<
  NewsApi['news']['announcements']['create']
>[0];

type SystemMessagesResponse = Awaited<
  ReturnType<NewsApi['news']['systemMessages']['list']>
>;

export type SystemMessageItem = SystemMessagesResponse['items'][number];

export type SystemMessagePayload = Parameters<
  NewsApi['news']['systemMessages']['create']
>[0];

/** Full announcement list including expired entries. */
export function useAnnouncements(enabled = true) {
  return useQuery({
    ...newsOrpc().news.announcements.list.queryOptions({
      // The admin table is the one place kiosk-only items stay visible.
      input: {
        includeAll: 'true',
        includeExpired: 'true',
        includeKioskOnly: 'true',
      },
    }),
    enabled,
    select: (payload) => payload.items,
  });
}

/** Active announcements for the public panel; only fetched when enabled. */
export function useAnnouncementsPanel(enabled: boolean) {
  return useQuery({
    ...newsOrpc().news.announcements.list.queryOptions({
      input: { includeAll: 'true' },
    }),
    enabled,
    select: (payload) => payload.items,
  });
}

/** System message list for the admin table; only fetched when enabled. */
export function useAdminSystemMessages(enabled: boolean) {
  return useQuery({
    ...newsOrpc().news.systemMessages.list.queryOptions({ input: {} }),
    enabled,
    select: (payload) => payload.items,
  });
}

/** Cohort list for pickers and filters; only fetched when enabled. */
export function useCohorts(enabled: boolean) {
  return useQuery({
    ...newsOrpc().cohort.cohort.queryOptions(),
    enabled,
    select: (data) => sortCohorts(data.items),
  });
}

/** Registered kiosks, for the announcement takeover audience picker. */
export function useKiosks(enabled = true) {
  return useQuery({
    ...newsOrpc().kiosk.list.queryOptions(),
    enabled,
    select: (payload) => payload.items,
  });
}

function useInvalidateAnnouncements() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({
      queryKey: newsOrpc().news.announcements.list.key(),
    });
  };
}

function useInvalidateSystemMessages() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({
      queryKey: newsOrpc().news.systemMessages.list.key(),
    });
  };
}

/** Create an announcement. */
export function useCreateAnnouncement({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateAnnouncements();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.announcements.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('announcements.createError'));
      },
      onSuccess: () => {
        toast.success(t('announcements.createSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Update an existing announcement by id. */
export function useUpdateAnnouncement({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateAnnouncements();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.announcements.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('announcements.updateError'));
      },
      onSuccess: () => {
        toast.success(t('announcements.updateSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Delete an announcement by id. */
export function useDeleteAnnouncement({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateAnnouncements();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.announcements.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('announcements.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('announcements.deleteSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** What the kiosk image upload needs: the announcement and the picked file. */
export type AnnouncementImageUploadPayload = { file: File; id: string };

/** Upload (or replace) the image an announcement shows on the kiosk. */
export function useUploadAnnouncementImage({
  onSaved,
}: MutationCallbacks = {}) {
  const invalidate = useInvalidateAnnouncements();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.announcements.uploadImage.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('announcements.imageUploadError'));
      },
      onSuccess: () => {
        toast.success(t('announcements.imageUploadSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Remove the kiosk image of an announcement; the announcement stays. */
export function useDeleteAnnouncementImage({
  onSaved,
}: MutationCallbacks = {}) {
  const invalidate = useInvalidateAnnouncements();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.announcements.deleteImage.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('announcements.imageRemoveError'));
      },
      onSuccess: () => {
        toast.success(t('announcements.imageRemoveSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Create a system message. */
export function useCreateSystemMessage({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateSystemMessages();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.systemMessages.create.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('systemMessages.createError'));
      },
      onSuccess: () => {
        toast.success(t('systemMessages.createSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Update an existing system message by id. */
export function useUpdateSystemMessage({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateSystemMessages();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.systemMessages.update.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('systemMessages.updateError'));
      },
      onSuccess: () => {
        toast.success(t('systemMessages.updateSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** Delete a system message by id. */
export function useDeleteSystemMessage({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateSystemMessages();
  const { t } = useTranslation();
  return useMutation(
    newsOrpc().news.systemMessages.delete.mutationOptions({
      onError: (error: Error) => {
        toast.error(error.message || t('systemMessages.deleteError'));
      },
      onSuccess: () => {
        toast.success(t('systemMessages.deleteSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}
