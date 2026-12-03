import { permissions } from '@filcdev/api/permissions';
import { useSession } from '@filcdev/auth/client';
import {
  buildModel,
  diagnose,
  evaluate,
  masksOverlap,
  type Placement,
  type Requirement,
  type TimetableModel,
} from '@filcdev/timetable';
import { Button } from '@filcdev/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Skeleton } from '@filcdev/ui/components/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@filcdev/ui/components/tooltip';
import { cn } from '@filcdev/ui/lib/utils';
import {
  ChartNoAxesColumn,
  GitCompare,
  Printer,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/components/confirm-provider';
import type { EditorPayload } from '@/hooks/timetable-editor';
import {
  useEditorLock,
  useEditorPayload,
  usePlacementHistory,
  useSavePlacements,
} from '@/hooks/timetable-editor';
import { useUnsavedChangesBlocker } from '@/hooks/use-blocker';
import { useHasPermission } from '@/hooks/use-has-permission';
import { sortCohorts } from '@/utils/cohort';

import { IconButton } from '../icon-button';
import { StatisticsDialog } from '../statistics-dialog';
import { BottomPanel } from './bottom-panel';
import { CardMenu } from './card-menu';
import { ColorBySelector } from './color-by-selector';
import { CompareDialog } from './compare-dialog';
import { ControlPanel } from './control-panel';
import {
  blockPlacements,
  buildEditorLayout,
  chooseRoomIds,
  type EditorCard,
  nextMissingBlock,
  pendingPlacementChanges,
  placementDiff,
  unplacedBlocks,
  useEditorViewState,
} from './editor-store';
import { PrintDialog } from './print-dialog';
import { RelatedStrip } from './related-strip';
import { TimetableGrid } from './timetable-grid';
import { type ActiveDrag, type DropResult, useCardDnd } from './use-card-dnd';
import { ViewSwitcher } from './view-switcher';
import { WeekSelector } from './week-selector';
import { WhatFitsMenu, type WhatFitsTarget } from './what-fits-menu';

type TimetablePageProps = {
  timetableId: string;
};

export function TimetablePage({ timetableId }: TimetablePageProps) {
  const { t } = useTranslation();
  const payloadQuery = useEditorPayload(timetableId);

  if (payloadQuery.isLoading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 8 }).map((_, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- skeleton list
          <Skeleton className="h-12 w-full" key={index} />
        ))}
      </div>
    );
  }

  if (payloadQuery.isError || !payloadQuery.data) {
    return (
      <div className="flex flex-col items-start gap-3 rounded-md border p-4">
        <p className="text-destructive text-sm">
          {t('timetable.timetable.loadError')}
        </p>
        <Button onClick={() => payloadQuery.refetch()} variant="outline">
          {t('timetable.timetable.retry')}
        </Button>
      </div>
    );
  }

  return (
    <TimetableEditor
      onReload={async () => {
        await payloadQuery.refetch();
      }}
      payload={payloadQuery.data}
    />
  );
}

function TimetableEditor({
  onReload,
  payload,
}: {
  onReload: () => Promise<void>;
  payload: EditorPayload;
}) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { data: session } = useSession();
  const canTakeOver = useHasPermission(
    permissions.timetablePublish,
    session?.user.permissions
  );
  const { colorBy, setColorBy, setView, setWeek, view, week } =
    useEditorViewState();
  const [entityId, setEntityId] = useState<string | null>(null);
  const history = usePlacementHistory(payload.placements);
  const {
    baseline: historyBaseline,
    canRedo,
    canUndo,
    load: loadHistory,
    markSaved: markHistorySaved,
    placements,
    redo: redoHistory,
    undo: undoHistory,
    update: updatePlacements,
  } = history;
  const [version, setVersion] = useState(payload.version);
  const [selection, setSelection] = useState<string[]>([]);
  const [hovered, setHovered] = useState<EditorCard | null>(null);
  const [relatedCard, setRelatedCard] = useState<EditorCard | null>(null);
  const [relatedPinned, setRelatedPinned] = useState(false);
  const [selectedRequirementId, setSelectedRequirementId] = useState<
    string | null
  >(null);
  const [cardMenu, setCardMenu] = useState<{
    card: EditorCard;
    x: number;
    y: number;
  } | null>(null);
  const [whatFits, setWhatFits] = useState<WhatFitsTarget | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [conflictOpen, setConflictOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareOn, setCompareOn] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [statisticsOpen, setStatisticsOpen] = useState(false);
  const [activeViolation, setActiveViolation] = useState<{
    key: string;
    placementIds: string[];
  } | null>(null);
  const readOnly = payload.timetable.status !== 'draft';

  useEffect(() => {
    loadHistory(payload.placements);
    setVersion(payload.version);
    setSelection([]);
  }, [loadHistory, payload]);

  const model = useMemo<TimetableModel>(
    () => buildModel({ ...payload, placements }),
    [payload, placements]
  );
  const violations = useMemo(() => evaluate(model), [model]);
  const diagnostics = useMemo(() => diagnose(model), [model]);
  const cohorts = useMemo(
    () => sortCohorts(payload.cohorts),
    [payload.cohorts]
  );
  const selectedCohortId = entityId ?? cohorts[0]?.id ?? null;
  const layout = useMemo(
    () =>
      buildEditorLayout({
        baseline: historyBaseline,
        colorBy,
        compare: compareOn,
        entityId: selectedCohortId,
        model,
        view,
        violations,
        week,
      }),
    [
      colorBy,
      compareOn,
      historyBaseline,
      model,
      selectedCohortId,
      view,
      violations,
      week,
    ]
  );
  const chips = useMemo(() => unplacedBlocks(model, colorBy), [colorBy, model]);
  const selectedCard =
    layout.cards.find((card) => selection.includes(card.placementId)) ?? null;
  const pendingChanges = useMemo(
    () => pendingPlacementChanges(historyBaseline, placements),
    [historyBaseline, placements]
  );
  const diff = useMemo(
    () => placementDiff(historyBaseline, placements),
    [historyBaseline, placements]
  );
  const focusPlacement = useCallback((placementId: string) => {
    setSelection([placementId]);
    setCompareOpen(false);
    requestAnimationFrame(() => {
      const element = document.querySelector<HTMLElement>(
        `[data-placement-id="${CSS.escape(placementId)}"]`
      );
      element?.scrollIntoView({ block: 'center', inline: 'center' });
      element?.focus();
    });
  }, []);
  const lock = useEditorLock(
    payload.timetable.id,
    payload.timetable.status === 'draft'
  );
  useUnsavedChangesBlocker(pendingChanges.length > 0);
  const saveMutation = useSavePlacements({
    onConflict: () => setConflictOpen(true),
    onSaved: (result) => {
      markHistorySaved();
      setVersion(result.version);
      setAnnouncement(t('timetable.timetable.toolbar.saved'));
    },
  });

  const save = useCallback(() => {
    if (
      pendingChanges.length === 0 ||
      lock.status !== 'held' ||
      saveMutation.isPending
    ) {
      return;
    }
    saveMutation.mutate({
      changes: pendingChanges,
      timetableId: payload.timetable.id,
      version,
    });
  }, [
    lock.status,
    payload.timetable.id,
    pendingChanges,
    saveMutation,
    version,
  ]);
  const undo = useCallback(() => {
    undoHistory();
    setSelection([]);
    setAnnouncement(t('timetable.timetable.toolbar.undo'));
  }, [undoHistory, t]);
  const redo = useCallback(() => {
    redoHistory();
    setSelection([]);
    setAnnouncement(t('timetable.timetable.toolbar.redo'));
  }, [redoHistory, t]);

  const periodIndex = useMemo(
    () => new Map(model.periods.map((period, index) => [period.id, index])),
    [model.periods]
  );
  const weekIds = model.weekIdByMask;
  let targetWeekId = weekIds['11'];
  if (week === 'A') {
    targetWeekId = weekIds['10'];
  } else if (week === 'B') {
    targetWeekId = weekIds['01'];
  }

  const removePlacements = useCallback(
    (ids: readonly string[]) => {
      if (ids.length === 0) {
        return;
      }
      updatePlacements((current) =>
        current.filter((placement) => !ids.includes(placement.id))
      );
      setSelection([]);
      setAnnouncement(t('timetable.timetable.dnd.removed'));
    },
    [updatePlacements, t]
  );

  const applyDrop = useCallback(
    async (result: DropResult) => {
      if (readOnly) {
        return;
      }
      if (result.type === 'remove') {
        removePlacements(result.placementIds);
        return;
      }
      const { drag } = result;
      const day = model.days.find((item) => item.id === result.dayId);
      if (!day) {
        return;
      }
      const targetPeriods = model.periods.slice(
        result.periodIndex,
        result.periodIndex + drag.blockLength
      );
      if (targetPeriods.length !== drag.blockLength) {
        return;
      }
      const requirement = model.requirements.get(drag.requirementId);
      const moved =
        drag.kind === 'card'
          ? drag.placementIds.flatMap((id) => blockPlacements(model, id))
          : [];
      const movedIds = new Set(moved.map((placement) => placement.id));
      if (drag.kind === 'card' && moved.length === 0) {
        return;
      }
      const weekId =
        moved[0]?.weekDefinitionId ?? requirement?.weekDefinitionId ?? '';
      if (!weekId) {
        return;
      }
      const movedWeek = model.weekMask.get(weekId) ?? '11';
      const cohortKeys = (placement: Placement): Set<string> => {
        const keys = new Set<string>(placement.cohortIds);
        for (const groupId of placement.groupIds) {
          const cohortId = model.groups.get(groupId)?.cohortId;
          if (cohortId) {
            keys.add(cohortId);
          }
        }
        return keys;
      };
      const targetEntity = result.entity;
      const occupiesTargetRow = (placement: Placement): boolean => {
        if (view === 'whole') {
          return targetEntity ? cohortKeys(placement).has(targetEntity) : false;
        }
        if (view === 'teacher') {
          return targetEntity
            ? placement.teacherIds.includes(targetEntity) ||
                (placement.requirementId
                  ? (model.requirements
                      .get(placement.requirementId)
                      ?.teacherIds.includes(targetEntity) ?? false)
                  : false)
            : false;
        }
        if (view === 'room') {
          return targetEntity
            ? placement.classroomIds.includes(targetEntity)
            : false;
        }
        if (view === 'subject') {
          const subjectId =
            placement.subjectId ??
            (placement.requirementId
              ? (model.requirements.get(placement.requirementId)?.subjectId ??
                null)
              : null);
          return targetEntity ? subjectId === targetEntity : false;
        }
        if (view === 'class') {
          return selectedCohortId
            ? cohortKeys(placement).has(selectedCohortId)
            : false;
        }
        return false;
      };
      const occupancy = placements.filter(
        (placement) =>
          !movedIds.has(placement.id) &&
          occupiesTargetRow(placement) &&
          placement.dayDefinitionId === result.dayId &&
          targetPeriods.some((period) => period.id === placement.periodId) &&
          masksOverlap(
            model.weekMask.get(placement.weekDefinitionId) ?? '11',
            movedWeek
          )
      );

      const occupantIds = new Set<string>();
      let occupantStart = result.periodIndex;
      if (occupancy.length > 0) {
        const swap = await confirm({
          confirmLabel: t('timetable.timetable.dnd.swapConfirm'),
          description:
            drag.kind === 'card'
              ? t('timetable.timetable.dnd.swapDescription')
              : t('timetable.timetable.dnd.occupiedDescription'),
          destructive: false,
          title: t('timetable.timetable.dnd.swapTitle'),
        });
        if (!swap) {
          return;
        }
        if (drag.kind === 'card' && drag.sourceStartIndex !== null) {
          for (const placement of occupancy) {
            for (const member of blockPlacements(model, placement.id)) {
              occupantIds.add(member.id);
              const index = periodIndex.get(member.periodId);
              if (index !== undefined) {
                occupantStart = Math.min(occupantStart, index);
              }
            }
          }
        }
      }

      const firstMoved = moved[0];
      let roomIds = [...(firstMoved?.classroomIds ?? [])];
      if (requirement && (roomIds.length === 0 || drag.kind === 'chip')) {
        roomIds = chooseRoomIds(
          model,
          requirement.id,
          {
            dayDefinitionId: result.dayId,
            periodId: targetPeriods[0]?.id ?? '',
            weekDefinitionId: weekId,
          },
          [...movedIds, ...occupantIds]
        );
      }

      updatePlacements((current) => {
        const next = current.map((placement) => {
          const index = periodIndex.get(placement.periodId);
          if (index === undefined) {
            return placement;
          }
          if (movedIds.has(placement.id) && drag.sourceStartIndex !== null) {
            const target = result.periodIndex + (index - drag.sourceStartIndex);
            const period = model.periods[target];
            if (!period) {
              return placement;
            }
            return {
              ...placement,
              classroomIds:
                placement.classroomIds.length > 0
                  ? placement.classroomIds
                  : roomIds,
              dayDefinitionId: result.dayId,
              periodId: period.id,
            };
          }
          if (occupantIds.has(placement.id) && drag.sourceStartIndex !== null) {
            const target = drag.sourceStartIndex + (index - occupantStart);
            const period = model.periods[target];
            if (!period) {
              return placement;
            }
            return {
              ...placement,
              dayDefinitionId:
                moved[0]?.dayDefinitionId ?? placement.dayDefinitionId,
              periodId: period.id,
            };
          }
          return placement;
        });

        if (drag.kind === 'chip' && requirement) {
          for (const [offset, period] of targetPeriods.entries()) {
            if (offset >= drag.blockLength) {
              break;
            }
            next.push({
              classroomIds: roomIds,
              cohortIds: [...requirement.cohortIds],
              dayDefinitionId: result.dayId,
              groupIds: [...requirement.groupIds],
              id: crypto.randomUUID(),
              locked: false,
              periodId: period.id,
              requirementId: requirement.id,
              subjectId: requirement.subjectId,
              teacherIds: [...requirement.teacherIds],
              weekDefinitionId: weekId,
            });
          }
        }
        return next;
      });
      setSelection([...movedIds]);
      setAnnouncement(
        t('timetable.timetable.dnd.placed', {
          subject:
            model.subjects.get(requirement?.subjectId ?? '')?.short ??
            requirement?.subjectId ??
            '',
        })
      );
    },
    [
      confirm,
      updatePlacements,
      model,
      periodIndex,
      placements,
      readOnly,
      removePlacements,
      selectedCohortId,
      t,
      view,
    ]
  );

  const dnd = useCardDnd({ model, onDrop: applyDrop, view });

  const beginCardDrag = useCallback(
    (event: React.PointerEvent, card: EditorCard) => {
      if (readOnly) {
        return;
      }
      const members = blockPlacements(model, card.placementId);
      const first = members[0];
      if (!first) {
        return;
      }
      setRelatedCard(card);
      dnd.begin(event, {
        blockLength: members.length,
        cohortIds: first.cohortIds,
        color: card.color,
        kind: 'card',
        label: card.subject,
        placementIds: members.map((placement) => placement.id),
        requirementId: card.requirementId ?? '',
        sourceStartIndex: periodIndex.get(first.periodId) ?? null,
      });
    },
    [dnd, model, periodIndex, readOnly]
  );

  const beginChipDrag = useCallback(
    (event: React.PointerEvent, chip: (typeof chips)[number]) => {
      if (readOnly) {
        return;
      }
      setSelectedRequirementId(chip.requirementId);
      dnd.begin(event, {
        blockLength: chip.blockLength,
        cohortIds: chip.cohortIds,
        color: chip.color,
        kind: 'chip',
        label: `${chip.cohortLabel} · ${chip.subjectLabel}`,
        placementIds: [],
        requirementId: chip.requirementId,
        sourceStartIndex: null,
      });
    },
    [dnd, readOnly]
  );

  const selectCard = useCallback(
    (card: EditorCard) => {
      const members = blockPlacements(model, card.placementId);
      setSelection(members.map((placement) => placement.id));
      setSelectedRequirementId(card.requirementId);
      setRelatedCard(card);
    },
    [model]
  );

  const moveSelection = useCallback(
    async (dx: number, dy: number) => {
      const selectedId = selection[0];
      const selected = selectedId
        ? model.placements.find((placement) => placement.id === selectedId)
        : undefined;
      if (!selected) {
        return;
      }
      const members = blockPlacements(model, selected.id);
      if (members.length === 0) {
        return;
      }
      const start = periodIndex.get(selected.periodId);
      const dayIndex = model.days.findIndex(
        (day) => day.id === selected.dayDefinitionId
      );
      if (start === undefined || dayIndex < 0) {
        return;
      }
      const classic = view === 'class';
      const dayStep = classic ? dx : dy;
      const periodStep = classic ? dy : dx;
      const nextDay = model.days[dayIndex + dayStep];
      const nextStart = start + periodStep;
      if (
        !nextDay ||
        nextStart < 0 ||
        nextStart + members.length > model.periods.length
      ) {
        return;
      }
      const card = layout.cards.find(
        (item) => item.placementId === selected.id
      );
      let entity: string | null = selectedCohortId;
      if (view === 'whole') {
        entity =
          selected.cohortIds[0] ??
          selected.groupIds
            .map((id) => model.groups.get(id)?.cohortId)
            .find(Boolean) ??
          null;
      } else if (view === 'teacher') {
        entity = selected.teacherIds[0] ?? null;
      } else if (view === 'room') {
        entity = selected.classroomIds[0] ?? null;
      } else if (view === 'subject') {
        entity = selected.subjectId ?? null;
      }
      const drag: ActiveDrag = {
        blockLength: members.length,
        cohortIds: selected.cohortIds,
        color: card?.color ?? '',
        grabOffset: { x: 0, y: 0 },
        kind: 'card',
        label: card?.subject ?? '',
        placementIds: members.map((placement) => placement.id),
        pointer: { x: 0, y: 0 },
        requirementId: selected.requirementId ?? '',
        sourceStartIndex: start,
      };
      await applyDrop({
        dayId: nextDay.id,
        drag,
        entity,
        periodIndex: nextStart,
        type: 'place',
      });
    },
    [
      applyDrop,
      layout.cards,
      model,
      periodIndex,
      selectedCohortId,
      selection,
      view,
    ]
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.closest('input, textarea, select, [contenteditable="true"]') ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === 'Escape') {
        setSelection([]);
        setSelectedRequirementId(null);
        setActiveViolation(null);
        setCardMenu(null);
        setWhatFits(null);
        return;
      }
      if (readOnly) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r') {
        event.preventDefault();
        setRelatedPinned((value) => !value);
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selection.length > 0
      ) {
        event.preventDefault();
        removePlacements(selection);
        return;
      }
      if (!event.shiftKey || !event.key.startsWith('Arrow')) {
        return;
      }
      const steps: Record<string, [number, number]> = {
        ArrowDown: [0, 1],
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
      };
      const step = steps[event.key];
      if (!step) {
        return;
      }
      event.preventDefault();
      void moveSelection(step[0], step[1]);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [moveSelection, readOnly, redo, removePlacements, save, selection, undo]);

  const placeRequirementAt = useCallback(
    (
      requirement: Requirement,
      blockLength: number,
      dayId: string,
      periodId: string
    ) => {
      const index = periodIndex.get(periodId);
      if (index === undefined) {
        return;
      }
      const drag: ActiveDrag = {
        blockLength,
        cohortIds: requirement.cohortIds,
        color: '',
        grabOffset: { x: 0, y: 0 },
        kind: 'chip',
        label: '',
        placementIds: [],
        pointer: { x: 0, y: 0 },
        requirementId: requirement.id,
        sourceStartIndex: null,
      };
      void applyDrop({
        dayId,
        drag,
        entity: null,
        periodIndex: index,
        type: 'place',
      });
    },
    [applyDrop, periodIndex]
  );

  const dragCard =
    dnd.drag && dnd.drag.placementIds.length > 0
      ? (layout.cards.find((card) =>
          dnd.drag?.placementIds.includes(card.placementId)
        ) ?? null)
      : null;
  const related = dragCard ?? hovered ?? selectedCard ?? relatedCard;

  const hard = violations.filter(
    (violation) => violation.severity === 'hard'
  ).length;
  const soft = violations.filter(
    (violation) => violation.severity === 'soft'
  ).length;
  const cohortItems = cohorts.map((cohort) => ({
    label: cohort.name,
    value: cohort.id,
  }));
  const saveLabel =
    pendingChanges.length === 0
      ? t('timetable.timetable.toolbar.save')
      : t('timetable.timetable.toolbar.saveWithCount', {
          count: pendingChanges.length,
        });

  if (lock.status === 'blocked') {
    return (
      <div className="flex h-[calc(100dvh-6.5rem)] min-h-[32rem] flex-col items-center justify-center gap-3 rounded-md border p-6 text-center">
        <h1 className="text-lg font-semibold">
          {t('timetable.timetable.lock.title')}
        </h1>
        <p className="text-sm">
          {t('timetable.timetable.lock.blockedBy', {
            name: lock.lock?.userName ?? '—',
          })}
        </p>
        {lock.lock?.acquiredAt ? (
          <p className="text-muted-foreground text-sm">
            {t('timetable.timetable.lock.since', {
              time: new Date(lock.lock.acquiredAt).toLocaleString(),
            })}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button onClick={() => void lock.retry()} size="sm" variant="outline">
            {t('timetable.timetable.lock.retry')}
          </Button>
          {canTakeOver ? (
            <Button onClick={() => void lock.forceTake()} size="sm">
              {t('timetable.timetable.lock.take')}
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100dvh-6.5rem)] min-h-[32rem] flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-2 min-w-0">
          <h1 className="truncate text-lg font-semibold">
            {payload.timetable.name}
          </h1>
          <p className="text-muted-foreground text-xs">
            {t('timetable.timetable.title')}
          </p>
        </div>
        <ViewSwitcher onChange={setView} value={view} />
        {view === 'class' ? (
          <Select
            aria-label={t('timetable.timetable.view.entity')}
            items={cohortItems}
            onValueChange={(next) => {
              if (next) {
                setEntityId(next);
              }
            }}
            value={selectedCohortId}
          >
            <SelectTrigger size="sm">
              <SelectValue />
            </SelectTrigger>
          </Select>
        ) : null}
        <WeekSelector onChange={setWeek} value={week} />
        <ColorBySelector onChange={setColorBy} value={colorBy} />
        <div className="ml-auto flex items-center gap-1">
          <IconButton
            disabled={!canUndo}
            hint={`${t('timetable.timetable.toolbar.undo')} · Ctrl+Z`}
            label={t('timetable.timetable.toolbar.undo')}
            onClick={undo}
            size="icon-sm"
            variant="ghost"
          >
            <Undo2 />
          </IconButton>
          <IconButton
            disabled={!canRedo}
            hint={`${t('timetable.timetable.toolbar.redo')} · Ctrl+Shift+Z`}
            label={t('timetable.timetable.toolbar.redo')}
            onClick={redo}
            size="icon-sm"
            variant="ghost"
          >
            <Redo2 />
          </IconButton>
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={saveLabel}
                  disabled={
                    pendingChanges.length === 0 ||
                    lock.status !== 'held' ||
                    saveMutation.isPending
                  }
                  onClick={save}
                  size="sm"
                  title={saveLabel}
                >
                  <Save />
                  {saveLabel}
                </Button>
              }
            />
            <TooltipContent>{`${saveLabel} · Ctrl+S`}</TooltipContent>
          </Tooltip>
          <IconButton
            aria-pressed={compareOn}
            label={t('timetable.timetable.toolbar.compare')}
            onClick={() => {
              setCompareOn((value) => {
                const next = !value;
                setCompareOpen(next);
                return next;
              });
            }}
            size="icon-sm"
            variant={compareOn ? 'secondary' : 'ghost'}
          >
            <GitCompare />
          </IconButton>
          <IconButton
            label={t('timetable.statistics.title')}
            onClick={() => setStatisticsOpen(true)}
            size="icon-sm"
            variant="ghost"
          >
            <ChartNoAxesColumn />
          </IconButton>
          <IconButton
            label={t('timetable.timetable.toolbar.print')}
            onClick={() => setPrintOpen(true)}
            size="icon-sm"
            variant="ghost"
          >
            <Printer />
          </IconButton>
        </div>
      </div>

      <ControlPanel card={hovered ?? selectedCard} />

      {readOnly ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <span className="font-medium">
            {t('timetable.timetable.lock.readonly')}
          </span>
        </div>
      ) : null}
      {!readOnly && lock.status === 'error' ? (
        <div className="border-destructive/40 bg-destructive/10 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <span className="font-medium">
            {t('timetable.timetable.lock.error')}
          </span>
          {lock.message ? (
            <span className="text-muted-foreground">{lock.message}</span>
          ) : null}
          <Button onClick={() => void lock.retry()} size="sm" variant="outline">
            {t('timetable.timetable.lock.retry')}
          </Button>
        </div>
      ) : null}

      <RelatedStrip
        card={related}
        model={model}
        onTogglePin={() => setRelatedPinned((value) => !value)}
        pinned={relatedPinned}
        visible={relatedPinned || dnd.drag !== null}
      />

      {layout.cards.length === 0 && chips.length === 0 ? (
        <div className="text-muted-foreground flex flex-1 items-center justify-center rounded-md border border-dashed p-6 text-sm">
          {t('timetable.timetable.empty')}
        </div>
      ) : (
        <TimetableGrid
          draggingPlacementIds={dnd.drag?.placementIds}
          feedback={dnd.feedback}
          layout={layout}
          onCardClick={selectCard}
          onCardContextMenu={
            readOnly
              ? undefined
              : (event, card) =>
                  setCardMenu({
                    card,
                    x: event.clientX,
                    y: event.clientY,
                  })
          }
          onCardPointerDown={beginCardDrag}
          onCellContextMenu={
            readOnly
              ? undefined
              : (event, dayId, periodId) => {
                  event.preventDefault();
                  setWhatFits({
                    mode: 'slot',
                    slot: { dayId, periodId, weekId: targetWeekId },
                    x: event.clientX,
                    y: event.clientY,
                  });
                }
          }
          onHover={setHovered}
          highlightPlacementIds={
            activeViolation && activeViolation.placementIds.length > 0
              ? activeViolation.placementIds
              : null
          }
          selectedPlacementIds={selection}
          view={view}
          week={week}
        />
      )}

      <BottomPanel
        activeViolationKey={activeViolation?.key ?? null}
        chips={chips}
        diagnostics={diagnostics}
        model={model}
        onChipClick={(chip) => setSelectedRequirementId(chip.requirementId)}
        onChipPointerDown={beginChipDrag}
        onSelectViolation={setActiveViolation}
        selectedRequirementId={selectedRequirementId}
        violations={violations}
      />

      <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs tabular-nums">
        <span className="text-foreground font-medium">
          {t('timetable.timetable.status.cards', {
            count: layout.cards.length,
          })}
        </span>
        <span
          className={cn(
            'font-medium whitespace-nowrap',
            hard > 0 ? 'text-destructive' : ''
          )}
        >
          {t('timetable.timetable.status.hard', { count: hard })}
        </span>
        <span
          className={cn(
            'font-medium whitespace-nowrap',
            soft > 0 ? 'text-amber-600 dark:text-amber-400' : ''
          )}
        >
          {t('timetable.timetable.status.soft', { count: soft })}
        </span>
        <span className="whitespace-nowrap">
          {t('timetable.timetable.status.version', {
            version,
          })}
        </span>
        <span className="whitespace-nowrap">
          {pendingChanges.length === 0
            ? t('timetable.timetable.toolbar.clean')
            : t('timetable.timetable.toolbar.saveWithCount', {
                count: pendingChanges.length,
              })}
        </span>
        {compareOn ? (
          <button
            className="underline underline-offset-2"
            onClick={() => setCompareOpen(true)}
            type="button"
          >
            {t('timetable.timetable.compare.title')}
          </button>
        ) : null}
      </div>

      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {dnd.drag ? (
        <div
          className="bg-card pointer-events-none fixed z-50 max-w-40 truncate rounded-md border-l-4 px-2 py-1 text-xs shadow-lg"
          style={{
            backgroundColor: `color-mix(in srgb, ${dnd.drag.color} 18%, var(--card))`,
            borderLeftColor: dnd.drag.color,
            left: dnd.drag.pointer.x - dnd.drag.grabOffset.x,
            top: dnd.drag.pointer.y - dnd.drag.grabOffset.y,
          }}
        >
          {dnd.drag.label}
        </div>
      ) : null}

      <CardMenu
        menu={cardMenu}
        onClose={() => setCardMenu(null)}
        onRemove={(card) => {
          removePlacements(
            blockPlacements(model, card.placementId).map(
              (placement) => placement.id
            )
          );
        }}
        onSuggest={(card) =>
          setWhatFits({
            mode: 'requirement',
            placementId: card.placementId,
            requirementId: card.requirementId ?? '',
            x: window.innerWidth / 2,
            y: 96,
          })
        }
        violations={violations}
      />

      <WhatFitsMenu
        model={model}
        onClose={() => setWhatFits(null)}
        onPickRequirement={(requirement, slot) => {
          const blockLength =
            nextMissingBlock(model, requirement.id) ??
            requirement.blockLengths[0] ??
            1;
          placeRequirementAt(
            requirement,
            blockLength,
            slot.dayId,
            slot.periodId
          );
        }}
        onPickSlot={(requirementId, slot) => {
          if (whatFits?.mode !== 'requirement') {
            return;
          }
          if (whatFits.placementId) {
            void applyDrop({
              dayId: slot.dayId,
              drag: {
                blockLength: blockPlacements(model, whatFits.placementId)
                  .length,
                cohortIds: [],
                color: '',
                grabOffset: { x: 0, y: 0 },
                kind: 'card',
                label: '',
                placementIds: blockPlacements(model, whatFits.placementId).map(
                  (placement) => placement.id
                ),
                pointer: { x: 0, y: 0 },
                requirementId,
                sourceStartIndex:
                  periodIndex.get(
                    blockPlacements(model, whatFits.placementId)[0]?.periodId ??
                      ''
                  ) ?? null,
              },
              entity: null,
              periodIndex: periodIndex.get(slot.periodId) ?? 0,
              type: 'place',
            });
            return;
          }
          const requirement = model.requirements.get(requirementId);
          if (!requirement) {
            return;
          }
          placeRequirementAt(
            requirement,
            nextMissingBlock(model, requirementId) ??
              requirement.blockLengths[0] ??
              1,
            slot.dayId,
            slot.periodId
          );
        }}
        target={whatFits}
        timetableId={payload.timetable.id}
      />

      <CompareDialog
        diff={diff}
        model={model}
        onFocusPlacement={focusPlacement}
        onOpenChange={setCompareOpen}
        open={compareOpen}
      />

      <PrintDialog
        key={`${printOpen ? 'open' : 'closed'}:${week}`}
        model={model}
        onOpenChange={setPrintOpen}
        open={printOpen}
        timetableName={payload.timetable.name}
        week={week}
      />

      <StatisticsDialog
        onOpenChange={setStatisticsOpen}
        open={statisticsOpen}
        timetableId={payload.timetable.id}
      />

      <Dialog onOpenChange={setConflictOpen} open={conflictOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t('timetable.timetable.conflict.title')}</DialogTitle>
            <DialogDescription>
              {t('timetable.timetable.conflict.description')}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button onClick={() => setConflictOpen(false)} variant="outline">
              {t('common.cancel')}
            </Button>
            <Button
              onClick={() => {
                setConflictOpen(false);
                void (async () => {
                  await onReload();
                  await lock.retry();
                })();
              }}
            >
              {t('timetable.timetable.conflict.reload')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
