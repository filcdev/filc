import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type { api } from '@/utils/orpc';
import { orpc } from '@/utils/orpc';

import type { MutationCallbacks } from './types';

type PeriodInput = Parameters<
  typeof api.timetable.settings.periods.replace
>[0]['periods'][number];

type DayInput = Parameters<
  typeof api.timetable.settings.days.replace
>[0]['days'][number];

type SettingsInput = Parameters<typeof api.timetable.settings.update>[0];

export type { DayInput, PeriodInput, SettingsInput };

/** School-wide timetable defaults. */
export function useTimetableSettings() {
  return useQuery(orpc.timetable.settings.get.queryOptions());
}

export function useTimetablePeriods() {
  return useQuery({
    ...orpc.timetable.settings.periods.list.queryOptions(),
    select: (data) => data.items,
  });
}

export function useTimetableDays() {
  return useQuery({
    ...orpc.timetable.settings.days.list.queryOptions(),
    select: (data) => data.items,
  });
}

export function useTimetableWeeks() {
  return useQuery({
    ...orpc.timetable.settings.weeks.list.queryOptions(),
    select: (data) => data.items,
  });
}

/** Bell, day and default changes all move the grid header or the model. */
function useInvalidateSettings() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: orpc.timetable.settings.key() });
    queryClient.invalidateQueries({
      queryKey: orpc.timetable.placements.key(),
    });
  };
}

export function useUpdateTimetableSettings({
  onSaved,
}: MutationCallbacks = {}) {
  const invalidate = useInvalidateSettings();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.settings.update.mutationOptions({
      onError: () => toast.error(t('timetable.settings.saveError')),
      onSuccess: () => {
        toast.success(t('timetable.settings.saveSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

export function useReplacePeriods({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateSettings();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.settings.periods.replace.mutationOptions({
      onError: () => toast.error(t('timetable.settings.saveError')),
      onSuccess: () => {
        toast.success(t('timetable.settings.saveSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

export function useReplaceDays({ onSaved }: MutationCallbacks = {}) {
  const invalidate = useInvalidateSettings();
  const { t } = useTranslation();
  return useMutation(
    orpc.timetable.settings.days.replace.mutationOptions({
      onError: () => toast.error(t('timetable.settings.saveError')),
      onSuccess: () => {
        toast.success(t('timetable.settings.saveSuccess'));
        invalidate();
        onSaved?.();
      },
    })
  );
}

/** The editor's statistics sheet; loaded when the dialog opens. */
export function useTimetableStatistics(timetableId: string, enabled: boolean) {
  return useQuery({
    ...orpc.timetable.timetables.statistics.queryOptions({
      input: { id: timetableId },
    }),
    enabled,
  });
}

export type { PeriodInput as PeriodDefinition };
