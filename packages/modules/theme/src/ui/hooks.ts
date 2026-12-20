import { getIrisRuntime } from '@filcdev/iris-runtime/orpc';
import { ERROR_CODE } from '@filcdev/kernel/contracts/errors';
import { isDefinedError, type ORPCError } from '@orpc/client';
import type { ContractRouterClient } from '@orpc/contract';
import type { createTanstackQueryUtils } from '@orpc/tanstack-query';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { themeContract } from '../contract';

export type ThemeApi = ContractRouterClient<{
  theme: typeof themeContract;
}>;

export type ThemeOrpc = ReturnType<typeof createTanstackQueryUtils<ThemeApi>>;

/** Options accepted by every mutation hook: react to a successful save. */
export type MutationCallbacks = {
  /** Called after success toast + cache invalidation; use to close dialogs. */
  onSaved?: () => void;
};

type ThemeScheduleList = Awaited<
  ReturnType<ThemeApi['theme']['schedule']['list']>
>['items'];

/** One annual window of the theme schedule, with `active` computed by the
 *  backend for today. */
export type ThemeScheduleItem = ThemeScheduleList[number];

/**
 * The site-wide seasonal skin. Public (signed-out visitors render it) and read
 * during SSR, so a finite `staleTime` keeps the hydrated value from triggering
 * an immediate client refetch the moment the page becomes interactive.
 */
export function useSiteTheme() {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  return useQuery(orpc.theme.get.queryOptions({ staleTime: 5 * 60_000 }));
}

/**
 * `orpc.theme.key()` is the router-level prefix, so one invalidation covers
 * `theme.get`, `theme.update` and the whole `theme.schedule` subtree: the
 * picker's public read and the schedule list always agree.
 */
function useInvalidateTheme() {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: orpc.theme.key() });
}

/** The admin-editable annual schedule, earliest window first. */
export function useThemeSchedule() {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  return useQuery({
    ...orpc.theme.schedule.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** Set the site-wide seasonal theme. The backend is admin-only. */
export function useUpdateSiteTheme({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  const invalidate = useInvalidateTheme();
  const { t } = useTranslation();
  return useMutation(
    orpc.theme.update.mutationOptions({
      onError: () => {
        toast.error(t('siteTheme.saveError'));
      },
      onSuccess: () => {
        void invalidate();
        toast.success(t('siteTheme.saved'));
        onSaved?.();
      },
    })
  );
}

/** Per-user theme preferences for the signed-in user. */
export function useThemeSettings(enabled: boolean) {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  return useQuery({
    ...orpc.theme.settings.queryOptions(),
    enabled,
  });
}

/** Save theme preferences; invalidates only the user settings query. */
export function useUpdateThemeSettings({
  onSaved,
  silent = false,
}: MutationCallbacks & { silent?: boolean } = {}) {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation(
    orpc.theme.updateSettings.mutationOptions({
      onError: () => {
        toast.error(t('preferences.saveError'));
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({
          queryKey: orpc.theme.settings.key(),
        });
        if (!silent) {
          toast.success(t('preferences.saveSuccess'));
        }
        onSaved?.();
      },
    })
  );
}

/** The toast key for a failed schedule write; the backend's own message is
 *  English, so only the codes with a dedicated translation are mapped. */
function scheduleErrorKey(error: Error | ORPCError<string, unknown>): string {
  if (isDefinedError(error) && error.code === ERROR_CODE.CONFLICT) {
    return 'siteTheme.schedule.overlapError';
  }
  if (isDefinedError(error) && error.code === ERROR_CODE.VALIDATION) {
    return 'siteTheme.schedule.validationError';
  }
  return 'siteTheme.schedule.saveError';
}

/** Add an annual window. Windows may not overlap, so a CONFLICT gets the
 *  schedule's own message instead of the backend's English one. */
export function useCreateThemeSchedule({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  const invalidate = useInvalidateTheme();
  const { t } = useTranslation();
  return useMutation(
    orpc.theme.schedule.create.mutationOptions({
      onError: (error) => {
        toast.error(t(scheduleErrorKey(error)));
      },
      onSuccess: () => {
        void invalidate();
        toast.success(t('siteTheme.schedule.created'));
        onSaved?.();
      },
    })
  );
}

/** Edit an annual window; the merged window is overlap-checked server-side. */
export function useUpdateThemeSchedule({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  const invalidate = useInvalidateTheme();
  const { t } = useTranslation();
  return useMutation(
    orpc.theme.schedule.update.mutationOptions({
      onError: (error) => {
        toast.error(t(scheduleErrorKey(error)));
      },
      onSuccess: () => {
        void invalidate();
        toast.success(t('siteTheme.schedule.updated'));
        onSaved?.();
      },
    })
  );
}

/** Remove an annual window. */
export function useDeleteThemeSchedule({ onSaved }: MutationCallbacks = {}) {
  const { orpc } = getIrisRuntime<ThemeOrpc, ThemeApi>();
  const invalidate = useInvalidateTheme();
  const { t } = useTranslation();
  return useMutation(
    orpc.theme.schedule.delete.mutationOptions({
      onError: () => {
        toast.error(t('siteTheme.schedule.deleteError'));
      },
      onSuccess: () => {
        void invalidate();
        toast.success(t('siteTheme.schedule.deleted'));
        onSaved?.();
      },
    })
  );
}
