import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import { orpc } from '@/utils/orpc';

import type { MutationCallbacks } from './types';

export type TimeOffScope = 'class' | 'teacher' | 'subject' | 'room';
export type TimeOffState = 'maybe' | 'forbidden';

export type TimeOffCell = {
  dayDefinitionId: string;
  periodId: string;
  weekDefinitionId: string;
};

export type TimeOffEntity = {
  id: string;
  name: string;
};

/** The non-default cells of one scope in one week. */
export function useTimeOff(
  scope: TimeOffScope,
  scopeId: string | null,
  weekDefinitionId: string | null
) {
  return useQuery({
    ...orpc.timetable.timeOff.get.queryOptions({
      input: {
        scope,
        scopeId: scopeId ?? '',
        weekDefinitionId: weekDefinitionId ?? undefined,
      },
    }),
    enabled: Boolean(scopeId && weekDefinitionId),
    select: (data) => data.items,
  });
}

/** Day, period and week reference data the grid renders. */
export function useTimeOffReference() {
  const days = useQuery({
    ...orpc.timetable.settings.days.list.queryOptions(),
    select: (data) => data.items,
  });
  const periods = useQuery({
    ...orpc.timetable.periods.getAll.queryOptions({ input: {} }),
    select: (data) => data.items,
  });
  const weeks = useQuery({
    ...orpc.timetable.settings.weeks.list.queryOptions(),
    select: (data) => data.items,
  });

  return { days, periods, weeks };
}

/** The entities a scope can mark: classes, teachers, subjects or rooms. */
export function useTimeOffEntities(scope: TimeOffScope) {
  const classes = useQuery({
    ...orpc.cohort.cohort.queryOptions(),
    select: (data): TimeOffEntity[] =>
      data.items.map((item) => ({ id: item.id, name: item.name })),
  });
  const teachers = useQuery({
    ...orpc.timetable.teachers.getAll.queryOptions(),
    select: (data): TimeOffEntity[] =>
      data.items.map((item) => ({
        id: item.id,
        name: `${item.firstName} ${item.lastName}`.trim(),
      })),
  });
  const subjects = useQuery({
    ...orpc.timetable.subjects.queryOptions(),
    select: (data): TimeOffEntity[] =>
      data.items.map((item) => ({ id: item.id, name: item.name })),
  });
  const rooms = useQuery({
    ...orpc.timetable.classrooms.getAll.queryOptions(),
    select: (data): TimeOffEntity[] =>
      data.items.map((item) => ({ id: item.id, name: item.name })),
  });

  let active = classes;
  if (scope === 'teacher') {
    active = teachers;
  } else if (scope === 'subject') {
    active = subjects;
  } else if (scope === 'room') {
    active = rooms;
  }

  return { entities: active.data ?? [], isLoading: active.isLoading };
}

/** Upsert or clear a set of time-off cells. */
export function useSetTimeOff({ onSaved }: MutationCallbacks = {}) {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  return useMutation(
    orpc.timetable.timeOff.set.mutationOptions({
      onError: () => {
        toast.error(t('timetable.timeOff.saveError'));
      },
      onSuccess: () => {
        toast.success(t('timetable.timeOff.saveSuccess'));
        queryClient.invalidateQueries({
          queryKey: orpc.timetable.timeOff.get.key(),
        });
        queryClient.invalidateQueries({
          queryKey: orpc.timetable.placements.getForTimetable.key(),
        });
        onSaved?.();
      },
    })
  );
}
