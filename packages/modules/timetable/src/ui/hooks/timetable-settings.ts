import { useTranslation } from '@filcdev/iris-runtime/i18n';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import type { api } from '../runtime';
import { orpc } from '../runtime';

/** Per-user timetable display preferences for the signed-in user. */
export type TimetableSettings = Awaited<
  ReturnType<typeof api.timetable.settings>
>;

export function useTimetableSettings(enabled: boolean) {
  return useQuery({
    ...orpc.timetable.settings.queryOptions(),
    enabled,
  });
}

export function useUpdateTimetableSettings({
  onSaved,
  silent = false,
}: {
  onSaved?: () => void;
  silent?: boolean;
} = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  return useMutation({
    ...orpc.timetable.updateSettings.mutationOptions(),
    onError: () => {
      toast.error(t('preferences.saveError'));
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: orpc.timetable.settings.key(),
      });
      if (!silent) {
        toast.success(t('preferences.saveSuccess'));
      }
      onSaved?.();
    },
  });
}
