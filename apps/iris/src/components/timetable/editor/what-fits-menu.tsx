import type { Requirement, TimetableModel } from '@filcdev/timetable';
import { Input } from '@filcdev/ui/components/input';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { orpc } from '@/utils/orpc';

import { blockPlacements, nextMissingBlock } from './editor-store';

export type WhatFitsTarget =
  | {
      mode: 'slot';
      x: number;
      y: number;
      slot: { dayId: string; periodId: string; weekId: string };
    }
  | {
      mode: 'requirement';
      x: number;
      y: number;
      placementId?: string;
      requirementId: string;
    };

type WhatFitsMenuProps = {
  model: TimetableModel;
  onClose: () => void;
  onPickRequirement: (
    requirement: Requirement,
    slot: { dayId: string; periodId: string; weekId: string }
  ) => void;
  onPickSlot: (
    requirementId: string,
    slot: { dayId: string; periodId: string; weekId: string }
  ) => void;
  target: WhatFitsTarget | null;
  timetableId: string;
};

function requirementLabel(
  model: TimetableModel,
  requirement: Requirement
): string {
  const subject = model.subjects.get(requirement.subjectId);
  const cohorts = requirement.cohortIds
    .map(
      (id) => model.cohorts.get(id)?.short ?? model.cohorts.get(id)?.name ?? ''
    )
    .filter(Boolean)
    .join(', ');
  const teachers = requirement.teacherIds
    .map((id) => model.teachers.get(id)?.short ?? '')
    .filter(Boolean)
    .join(', ');
  return [
    subject?.short || subject?.name || '',
    cohorts,
    teachers,
    nextMissingBlock(model, requirement.id) ?? '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function slotLabel(
  model: TimetableModel,
  slot: {
    dayDefinitionId: string;
    periodId: string;
    weekDefinitionId: string;
  }
): string {
  const day = model.days.find((item) => item.id === slot.dayDefinitionId);
  const period = model.periods.find((item) => item.id === slot.periodId);
  const week = model.weeks.get(slot.weekDefinitionId);
  return [
    day?.name ?? '',
    period ? `${period.period}.` : '',
    period?.startTime.slice(0, 5) ?? '',
    week?.short ?? '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** `Mi fér ide?` on an empty slot, and the suggested slots of a card. */
export function WhatFitsMenu({
  model,
  onClose,
  onPickRequirement,
  onPickSlot,
  target,
  timetableId,
}: WhatFitsMenuProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');

  const slotMode = target?.mode === 'slot';
  const whatFits = useQuery({
    ...orpc.timetable.placements.whatFits.queryOptions({
      input: {
        dayDefinitionId: target?.mode === 'slot' ? target.slot.dayId : '',
        limit: 50,
        periodId: target?.mode === 'slot' ? target.slot.periodId : '',
        timetableId,
        weekDefinitionId: target?.mode === 'slot' ? target.slot.weekId : '',
      },
    }),
    enabled: target !== null && slotMode,
  });
  const movingBlockLength =
    target?.mode === 'requirement' && target.placementId
      ? blockPlacements(model, target.placementId).length
      : undefined;
  const suggest = useQuery({
    ...orpc.timetable.placements.suggestSlots.queryOptions({
      input: {
        blockLength: movingBlockLength || undefined,
        limit: 20,
        placementId:
          target?.mode === 'requirement' ? target.placementId : undefined,
        requirementId:
          target?.mode === 'requirement' ? target.requirementId : '',
        timetableId,
      },
    }),
    enabled: target?.mode === 'requirement',
  });

  const requirements = useMemo(() => {
    const items = whatFits.data?.items ?? [];
    const term = search.trim().toLocaleLowerCase();
    const filtered = term
      ? items.filter((item) =>
          requirementLabel(model, item).toLocaleLowerCase().includes(term)
        )
      : items;
    const groups = new Map<string, Requirement[]>();
    for (const item of filtered) {
      const key = item.cohortIds
        .map((id) => model.cohorts.get(id)?.short ?? id)
        .join(', ');
      const list = groups.get(key) ?? [];
      list.push(item);
      groups.set(key, list);
    }
    return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [model, search, whatFits.data]);

  const slots = useMemo(() => {
    const items = suggest.data?.items ?? [];
    const term = search.trim().toLocaleLowerCase();
    return term
      ? items.filter((item) =>
          slotLabel(model, item).toLocaleLowerCase().includes(term)
        )
      : items;
  }, [model, search, suggest.data]);

  if (!target) {
    return null;
  }

  const error = slotMode ? whatFits.isError : suggest.isError;
  const loading = slotMode ? whatFits.isLoading : suggest.isLoading;

  let body: ReactNode;
  if (loading) {
    body = (
      <p className="text-muted-foreground p-2 text-xs">
        {t('timetable.timetable.whatFits.loading')}
      </p>
    );
  } else if (error) {
    body = (
      <p className="text-destructive p-2 text-xs">
        {t('timetable.timetable.whatFits.error')}
      </p>
    );
  } else if (slotMode) {
    body =
      requirements.length === 0 ? (
        <p className="text-muted-foreground p-2 text-xs">
          {t('timetable.timetable.whatFits.empty')}
        </p>
      ) : (
        requirements.map(([group, items]) => (
          <div key={group}>
            <div className="text-muted-foreground px-2 pt-2 pb-1 text-[10px] font-bold uppercase">
              {group}
            </div>
            {items.map((requirement) => (
              <button
                className="hover:bg-muted flex h-7 w-full items-center justify-between gap-2 px-2 text-left text-xs"
                key={requirement.id}
                onClick={() => {
                  if (target.mode === 'slot') {
                    onPickRequirement(requirement, target.slot);
                  }
                  onClose();
                }}
                type="button"
              >
                <span className="truncate">
                  {requirementLabel(model, requirement)}
                </span>
              </button>
            ))}
          </div>
        ))
      );
  } else if (slots.length === 0) {
    body = (
      <p className="text-muted-foreground p-2 text-xs">
        {t('timetable.timetable.whatFits.empty')}
      </p>
    );
  } else {
    body = slots.map((slot) => (
      <button
        className="hover:bg-muted flex h-7 w-full items-center px-2 text-left text-xs"
        key={`${slot.dayDefinitionId}:${slot.periodId}:${slot.weekDefinitionId}`}
        onClick={() => {
          if (target.mode === 'requirement') {
            onPickSlot(target.requirementId, {
              dayId: slot.dayDefinitionId,
              periodId: slot.periodId,
              weekId: slot.weekDefinitionId,
            });
          }
          onClose();
        }}
        type="button"
      >
        {slotLabel(model, slot)}
      </button>
    ));
  }

  return (
    <div className="fixed inset-0 z-40">
      <button
        aria-label={t('timetable.timetable.whatFits.close')}
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        type="button"
      />
      <div
        aria-label={t('timetable.timetable.whatFits.title')}
        className="bg-popover text-popover-foreground border-border absolute flex max-h-96 w-80 flex-col gap-1 border"
        role="dialog"
        style={{
          left: Math.max(
            8,
            Math.min(
              target.x,
              typeof window === 'undefined' ? target.x : window.innerWidth - 336
            )
          ),
          top: target.y,
        }}
        tabIndex={-1}
      >
        <div className="border-border border-b px-2 py-1.5 text-xs font-semibold">
          {slotMode
            ? t('timetable.timetable.whatFits.slotTitle')
            : t('timetable.timetable.whatFits.suggestTitle')}
        </div>
        <div className="px-1">
          <Input
            aria-label={t('timetable.timetable.whatFits.search')}
            autoFocus
            className="h-7 text-xs"
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('timetable.timetable.whatFits.search')}
            value={search}
          />
        </div>
        <div className="min-h-0 overflow-auto">{body}</div>
      </div>
    </div>
  );
}
