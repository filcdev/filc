import { permissions } from '@filcdev/api/permissions';
import { useSession } from '@filcdev/auth/client';
import {
  buildModel,
  diagnose,
  evaluate,
  masksOverlap,
  type Placement,
  type Requirement,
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
import { useQueryClient } from '@tanstack/react-query';
import {
  ChartNoAxesColumn,
  GitCompare,
  Printer,
  Redo2,
  Save,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/components/confirm-provider';
import { Lazy } from '@/components/lazy';
import type { EditorPayload } from '@/hooks/timetable-editor';
import {
  useEditorLock,
  useEditorPayload,
  usePlacementHistory,
  useSavePlacements,
} from '@/hooks/timetable-editor';
import {
  type GenerationRun,
  useApplyGeneration,
  useGenerationResult,
  useGenerationRun,
} from '@/hooks/timetable-generation';
import { useUnsavedChangesBlocker } from '@/hooks/use-blocker';
import { useHasPermission } from '@/hooks/use-has-permission';
import { sortCohorts } from '@/utils/cohort';
import { orpc } from '@/utils/orpc';

import { IconButton } from '../icon-button';
import { BottomPanel } from './bottom-panel';
import { CardMenu } from './card-menu';
import { ColorBySelector } from './color-by-selector';
import {
  blockPlacements,
  buildEditorLayout,
  buildViolationIndexes,
  chooseRoomIds,
  createEditorSelectionStore,
  type EditorCard,
  type EditorWeek,
  nextMissingBlock,
  pendingPlacementChanges,
  placementDiff,
  previewPlacements,
  unplacedBlocks,
  useEditorViewState,
} from './editor-store';
import { GenerationPreviewBar } from './generation-preview-bar';
import { RelatedStrip } from './related-strip';
import { type GridFocus, TimetableGrid } from './timetable-grid';
import { type ActiveDrag, type DropResult, useCardDnd } from './use-card-dnd';
import { ViewSwitcher } from './view-switcher';
import { WeekSelector } from './week-selector';
import { WhatFitsMenu, type WhatFitsTarget } from './what-fits-menu';

type TimetablePageProps = {
  timetableId: string;
};

const arrowSteps: Record<string, [number, number]> = {
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
};

const weekShortcuts: Record<string, EditorWeek> = {
  '0': '0',
  a: 'A',
  b: 'B',
};

const loadCompareDialog = () =>
  import('./compare-dialog').then((module) => ({
    default: module.CompareDialog,
  }));
const loadPrintDialog = () =>
  import('./print-dialog').then((module) => ({
    default: module.PrintDialog,
  }));
const loadStatisticsDialog = () =>
  import('../statistics-dialog').then((module) => ({
    default: module.StatisticsDialog,
  }));
const loadGenerateDialog = () =>
  import('./generate-dialog').then((module) => ({
    default: module.GenerateDialog,
  }));

export function TimetablePage({ timetableId }: TimetablePageProps) {
  const { t } = useTranslation();
  const payloadQuery = useEditorPayload(timetableId);
  // Mount the grid after the shell's first requests have gone out: its model
  // build is long enough to hold their responses back.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 100);
    return () => clearTimeout(timer);
  }, []);
  // Acquired before the grid mounts, so this request is not held behind the
  // editor's first model build.
  const lock = useEditorLock(
    timetableId,
    payloadQuery.data?.timetable.status === 'draft'
  );

  if (!ready || payloadQuery.isLoading) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-px overflow-hidden">
        {Array.from({ length: 8 }).map((_, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- skeleton list
          <Skeleton className="h-12 w-full" key={index} />
        ))}
      </div>
    );
  }

  if (payloadQuery.isError || !payloadQuery.data) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-3 px-4">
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
      lock={lock}
      onReload={async () => {
        await payloadQuery.refetch();
      }}
      payload={payloadQuery.data}
    />
  );
}

function TimetableEditor({
  lock,
  onReload,
  payload,
}: {
  lock: ReturnType<typeof useEditorLock>;
  onReload: () => Promise<void>;
  payload: EditorPayload;
}) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const { data: session } = useSession();
  const queryClient = useQueryClient();
  const canTakeOver = useHasPermission(
    permissions.timetablePublish,
    session?.user.permissions
  );
  const canGenerate = useHasPermission(
    permissions.timetableGenerate,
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
  const selectionRef = useRef<string[]>([]);
  const [selectionStore] = useState(createEditorSelectionStore);
  const applySelection = useCallback(
    (ids: string[]) => {
      selectionRef.current = ids;
      selectionStore.set(ids);
    },
    [selectionStore]
  );
  const [hovered, setHovered] = useState<EditorCard | null>(null);
  const [relatedCard, setRelatedCard] = useState<EditorCard | null>(null);
  const [relatedPinned, setRelatedPinned] = useState(false);
  const [selectedRequirementId, setSelectedRequirementId] = useState<
    string | null
  >(null);
  const [focus, setFocus] = useState<GridFocus | null>(null);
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
  const [generateOpen, setGenerateOpen] = useState(false);
  const [previewRunId, setPreviewRunId] = useState<string | null>(null);
  const [panelHeight, setPanelHeight] = useState(112);
  const [panelCollapsed, setPanelCollapsed] = useState(false);
  const [activeViolation, setActiveViolation] = useState<{
    key: string;
    placementIds: string[];
  } | null>(null);
  const readOnly = payload.timetable.status !== 'draft';
  const loadedRef = useRef<{ id: string; version: number } | null>(null);
  const savedSnapshotRef = useRef<readonly Placement[] | null>(null);

  useEffect(() => {
    // The save path writes the saved placements into the payload cache; that
    // update must not reload the editor and drop edits made while saving.
    if (
      loadedRef.current?.id === payload.timetable.id &&
      payload.version <= loadedRef.current.version
    ) {
      return;
    }
    loadedRef.current = {
      id: payload.timetable.id,
      version: payload.version,
    };
    loadHistory(payload.placements);
    setVersion(payload.version);
    applySelection([]);
    setFocus(null);
  }, [applySelection, loadHistory, payload]);

  const previewRunQuery = useGenerationRun(previewRunId);
  const previewResultQuery = useGenerationResult(
    previewRunId,
    previewRunQuery.data?.status === 'done'
  );
  const preview = useMemo(() => {
    const run = previewRunQuery.data;
    const result = previewResultQuery.data;
    if (!previewRunId || !run || run.status !== 'done' || !result) {
      return null;
    }
    return {
      placements: previewPlacements(placements, result.placements),
      runId: previewRunId,
    };
  }, [placements, previewResultQuery.data, previewRunId, previewRunQuery.data]);
  const previewing = previewRunId !== null;
  // The grid shows the run over the draft; the draft itself is untouched.
  const shownPlacements = preview?.placements ?? placements;

  // One pass per placements change: model, violations and both indexes.
  const derived = useMemo(() => {
    const model = buildModel({ ...payload, placements: shownPlacements });
    const violations = evaluate(model);
    const diagnostics = diagnose(model);
    const indexes = buildViolationIndexes(model, violations);
    return { diagnostics, indexes, model, violations };
  }, [payload, shownPlacements]);
  const { diagnostics, indexes, model, violations } = derived;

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
        indexes,
        model,
        view,
        violations,
        week,
      }),
    [
      colorBy,
      compareOn,
      historyBaseline,
      indexes,
      model,
      selectedCohortId,
      view,
      violations,
      week,
    ]
  );
  const chips = useMemo(() => unplacedBlocks(model, colorBy), [colorBy, model]);
  const pendingChanges = useMemo(
    () => pendingPlacementChanges(historyBaseline, placements),
    [historyBaseline, placements]
  );
  const diff = useMemo(
    () => placementDiff(historyBaseline, placements),
    [historyBaseline, placements]
  );
  const placementById = useMemo(
    () =>
      new Map(model.placements.map((placement) => [placement.id, placement])),
    [model]
  );
  const cardByPlacement = useMemo(() => {
    const map = new Map<string, EditorCard>();
    for (const card of layout.cards) {
      if (!map.has(card.placementId)) {
        map.set(card.placementId, card);
      }
    }
    return map;
  }, [layout.cards]);
  const periodIndex = useMemo(
    () => new Map(model.periods.map((period, index) => [period.id, index])),
    [model.periods]
  );
  const targetWeekId = useMemo(() => {
    const weekIds = model.weekIdByMask;
    if (week === 'A') {
      return weekIds['10'];
    }
    if (week === 'B') {
      return weekIds['01'];
    }
    return weekIds['11'];
  }, [model.weekIdByMask, week]);

  const saveMutation = useSavePlacements({
    onConflict: () => setConflictOpen(true),
    onSaved: (result) => {
      const snapshot = savedSnapshotRef.current;
      savedSnapshotRef.current = null;
      if (snapshot) {
        markHistorySaved(snapshot);
      }
      loadedRef.current = {
        id: payload.timetable.id,
        version: result.version,
      };
      setVersion(result.version);
      if (snapshot) {
        queryClient.setQueryData(
          orpc.timetable.placements.getForTimetable.queryOptions({
            input: { timetableId: payload.timetable.id },
          }).queryKey,
          (old) =>
            old
              ? {
                  ...old,
                  placements: snapshot.map((placement) => ({
                    ...placement,
                    classroomIds: [...placement.classroomIds],
                    cohortIds: [...placement.cohortIds],
                    groupIds: [...placement.groupIds],
                    teacherIds: [...placement.teacherIds],
                  })),
                  timetable: { ...old.timetable, version: result.version },
                }
              : old
        );
      }
      queryClient.invalidateQueries({
        queryKey: orpc.timetable.timetables.key(),
      });
      setAnnouncement(t('timetable.timetable.toolbar.saved'));
    },
  });
  const applyGeneration = useApplyGeneration({
    onSaved: () => {
      setPreviewRunId(null);
      void onReload();
    },
    onStale: () => {
      setPreviewRunId(null);
      setConflictOpen(true);
    },
  });
  const openPreview = useCallback((run: GenerationRun) => {
    if (run.status !== 'done') {
      return;
    }
    setPreviewRunId(run.id);
    setGenerateOpen(false);
  }, []);
  useUnsavedChangesBlocker(pendingChanges.length > 0);

  const focusPlacement = useCallback(
    (placementId: string) => {
      applySelection([placementId]);
      setCompareOpen(false);
      const card = cardByPlacement.get(placementId);
      if (card) {
        setFocus({
          dayIndex: card.dayIndex,
          periodIndex: card.start,
          rowIndex: card.rowIndex,
        });
      }
      requestAnimationFrame(() => {
        const element = document.querySelector<HTMLElement>(
          `[data-placement-id="${CSS.escape(placementId)}"]`
        );
        element?.scrollIntoView({ block: 'center', inline: 'center' });
        element?.focus();
      });
    },
    [applySelection, cardByPlacement]
  );

  const save = useCallback(() => {
    if (
      readOnly ||
      previewing ||
      pendingChanges.length === 0 ||
      lock.status !== 'held' ||
      saveMutation.isPending
    ) {
      return;
    }
    savedSnapshotRef.current = placements;
    saveMutation.mutate({
      changes: pendingChanges,
      timetableId: payload.timetable.id,
      version,
    });
  }, [
    lock.status,
    payload.timetable.id,
    pendingChanges,
    placements,
    previewing,
    readOnly,
    saveMutation,
    version,
  ]);
  const undo = useCallback(() => {
    if (readOnly || previewing) {
      return;
    }
    undoHistory();
    applySelection([]);
    setAnnouncement(t('timetable.timetable.toolbar.undo'));
  }, [applySelection, previewing, readOnly, undoHistory, t]);
  const redo = useCallback(() => {
    if (readOnly || previewing) {
      return;
    }
    redoHistory();
    applySelection([]);
    setAnnouncement(t('timetable.timetable.toolbar.redo'));
  }, [applySelection, previewing, readOnly, redoHistory, t]);

  const removePlacements = useCallback(
    (ids: readonly string[]) => {
      if (ids.length === 0) {
        return;
      }
      updatePlacements((current) =>
        current.filter((placement) => !ids.includes(placement.id))
      );
      applySelection([]);
      setAnnouncement(t('timetable.timetable.dnd.removed'));
    },
    [applySelection, updatePlacements, t]
  );

  const applyDrop = useCallback(
    async (result: DropResult) => {
      if (readOnly || previewing) {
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
      applySelection([...movedIds]);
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
      applySelection,
      confirm,
      updatePlacements,
      model,
      periodIndex,
      placements,
      previewing,
      readOnly,
      removePlacements,
      selectedCohortId,
      t,
      view,
    ]
  );

  const dnd = useCardDnd({ model, onDrop: applyDrop, view });
  const beginDrag = dnd.begin;

  const beginCardDrag = useCallback(
    (event: React.PointerEvent, placementId: string) => {
      if (readOnly || previewing) {
        return;
      }
      const card = cardByPlacement.get(placementId);
      const members = blockPlacements(model, placementId);
      const first = members[0];
      if (!card || !first) {
        return;
      }
      beginDrag(event, {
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
    [beginDrag, cardByPlacement, model, periodIndex, previewing, readOnly]
  );

  const beginChipDrag = useCallback(
    (event: React.PointerEvent, chip: (typeof chips)[number]) => {
      if (readOnly || previewing) {
        return;
      }
      setSelectedRequirementId(chip.requirementId);
      beginDrag(event, {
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
    [beginDrag, previewing, readOnly]
  );

  const selectCard = useCallback(
    (placementId: string) => {
      const card = cardByPlacement.get(placementId);
      const members = blockPlacements(model, placementId);
      applySelection(members.map((placement) => placement.id));
      setSelectedRequirementId(card?.requirementId ?? null);
      setRelatedCard(card ?? null);
    },
    [applySelection, cardByPlacement, model]
  );

  const toggleRelatedPin = useCallback(() => {
    if (!relatedPinned) {
      setRelatedCard(
        cardByPlacement.get(selectionRef.current[0] ?? '') ?? null
      );
    }
    setRelatedPinned(!relatedPinned);
  }, [cardByPlacement, relatedPinned]);

  const hoverCard = useCallback(
    (placementId: string | null) => {
      setHovered(
        placementId ? (cardByPlacement.get(placementId) ?? null) : null
      );
    },
    [cardByPlacement]
  );

  const openCardMenu = useCallback(
    (event: React.MouseEvent, placementId: string) => {
      if (readOnly || previewing) {
        return;
      }
      const card = cardByPlacement.get(placementId);
      if (card) {
        setCardMenu({ card, x: event.clientX, y: event.clientY });
      }
    },
    [cardByPlacement, previewing, readOnly]
  );

  const openCellMenu = useCallback(
    (event: React.MouseEvent, dayId: string, periodId: string) => {
      if (readOnly || previewing) {
        return;
      }
      event.preventDefault();
      setWhatFits({
        mode: 'slot',
        slot: { dayId, periodId, weekId: targetWeekId },
        x: event.clientX,
        y: event.clientY,
      });
    },
    [previewing, readOnly, targetWeekId]
  );

  const moveSelection = useCallback(
    async (dx: number, dy: number) => {
      const selectedId = selectionRef.current[0];
      const selected = selectedId ? placementById.get(selectedId) : undefined;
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
      const card = cardByPlacement.get(selected.id);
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
      cardByPlacement,
      model,
      periodIndex,
      placementById,
      selectedCohortId,
      view,
    ]
  );

  const moveFocus = useCallback(
    (dx: number, dy: number) => {
      setFocus((current) => {
        const selected = cardByPlacement.get(selectionRef.current[0] ?? '');
        const base =
          current ??
          (selected
            ? {
                dayIndex: selected.dayIndex,
                periodIndex: selected.start,
                rowIndex: selected.rowIndex,
              }
            : { dayIndex: 0, periodIndex: 0, rowIndex: 0 });
        if (view === 'class') {
          return {
            ...base,
            dayIndex: Math.min(
              Math.max(base.dayIndex + dx, 0),
              model.days.length - 1
            ),
            periodIndex: Math.min(
              Math.max(base.periodIndex + dy, 0),
              model.periods.length - 1
            ),
          };
        }
        // Entity views lay days and periods out as one horizontal strip of
        // `day * periodCount + period` columns.
        const periodCount = model.periods.length;
        const column = Math.min(
          Math.max(base.dayIndex * periodCount + base.periodIndex + dx, 0),
          model.days.length * periodCount - 1
        );
        return {
          ...base,
          dayIndex: Math.floor(column / periodCount),
          periodIndex: column % periodCount,
          rowIndex: Math.min(
            Math.max(base.rowIndex + dy, 0),
            layout.rows.length - 1
          ),
        };
      });
    },
    [
      cardByPlacement,
      layout.rows.length,
      model.days.length,
      model.periods.length,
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
        applySelection([]);
        setSelectedRequirementId(null);
        setActiveViolation(null);
        setCardMenu(null);
        setWhatFits(null);
        return;
      }
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        const shortcut = weekShortcuts[event.key.toLowerCase()];
        if (shortcut) {
          setWeek(shortcut);
          return;
        }
      }
      if (!event.shiftKey && event.key.startsWith('Arrow')) {
        const step = arrowSteps[event.key];
        if (step) {
          event.preventDefault();
          moveFocus(step[0], step[1]);
          return;
        }
      }
      if (event.key === 'F5') {
        event.preventDefault();
        if (!readOnly && !previewing && canGenerate && lock.status === 'held') {
          setGenerateOpen(true);
        }
        return;
      }
      if (readOnly || previewing) {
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
        toggleRelatedPin();
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectionRef.current.length > 0
      ) {
        event.preventDefault();
        removePlacements(selectionRef.current);
        return;
      }
      if (!event.shiftKey || !event.key.startsWith('Arrow')) {
        return;
      }
      const step = arrowSteps[event.key];
      if (!step) {
        return;
      }
      event.preventDefault();
      void moveSelection(step[0], step[1]);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    applySelection,
    canGenerate,
    lock.status,
    moveFocus,
    moveSelection,
    previewing,
    readOnly,
    redo,
    removePlacements,
    save,
    setWeek,
    toggleRelatedPin,
    undo,
  ]);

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

  const startPanelResize = useCallback(
    (event: React.PointerEvent) => {
      event.preventDefault();
      const startY = event.clientY;
      const startHeight = panelCollapsed ? 112 : panelHeight;
      setPanelCollapsed(false);
      const move = (pointer: PointerEvent) => {
        setPanelHeight(
          Math.min(520, Math.max(120, startHeight + startY - pointer.clientY))
        );
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        document.body.style.cursor = '';
      };
      document.body.style.cursor = 'row-resize';
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [panelCollapsed, panelHeight]
  );

  const dragCard = useMemo(
    () =>
      dnd.drag && dnd.drag.placementIds.length > 0
        ? (cardByPlacement.get(dnd.drag.placementIds[0] ?? '') ?? null)
        : null,
    [cardByPlacement, dnd.drag]
  );
  const related = dragCard ?? hovered ?? relatedCard;

  const cohortItems = useMemo(
    () => cohorts.map((cohort) => ({ label: cohort.name, value: cohort.id })),
    [cohorts]
  );
  const saveLabel =
    pendingChanges.length === 0
      ? t('timetable.timetable.toolbar.save')
      : t('timetable.timetable.toolbar.saveWithCount', {
          count: pendingChanges.length,
        });

  if (lock.status === 'blocked') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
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
    <div className="bg-background relative flex h-full min-h-0 flex-col overflow-hidden">
      <div className="border-border flex h-9 shrink-0 items-center gap-1.5 border-b px-2">
        <div className="flex min-w-0 items-center gap-2">
          <h1
            className="max-w-56 truncate text-sm font-semibold"
            title={payload.timetable.name}
          >
            {payload.timetable.name}
          </h1>
          <span className="text-muted-foreground hidden text-[11px] xl:inline">
            {t('timetable.timetable.title')}
          </span>
        </div>

        <div className="bg-border mx-1 h-5 w-px" />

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
            <SelectTrigger
              aria-label={t('timetable.timetable.view.entity')}
              className="border-border h-7 text-xs"
              size="sm"
              title={t('timetable.timetable.view.entity')}
            >
              <SelectValue />
            </SelectTrigger>
          </Select>
        ) : null}

        <div className="bg-border mx-1 h-4 w-px" />

        <WeekSelector onChange={setWeek} value={week} />

        <div className="bg-border mx-1 h-4 w-px" />

        <ColorBySelector onChange={setColorBy} value={colorBy} />

        <div className="ml-auto flex items-center gap-1">
          <IconButton
            className="h-7 w-7"
            disabled={!canUndo || readOnly || previewing}
            hint={`${t('timetable.timetable.toolbar.undo')} · Ctrl+Z`}
            label={t('timetable.timetable.toolbar.undo')}
            onClick={undo}
            size="icon-sm"
            variant="ghost"
          >
            <Undo2 />
          </IconButton>
          <IconButton
            className="h-7 w-7"
            disabled={!canRedo || readOnly || previewing}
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
                  className="h-7 px-2 text-xs"
                  disabled={
                    readOnly ||
                    previewing ||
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
            className="h-7 w-7"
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
            className="h-7 w-7"
            disabled={
              readOnly || previewing || !canGenerate || lock.status !== 'held'
            }
            hint={`${t('timetable.timetable.generation.title')} · F5`}
            label={t('timetable.timetable.generation.title')}
            onClick={() => setGenerateOpen(true)}
            size="icon-sm"
            variant="ghost"
          >
            <Sparkles />
          </IconButton>
          <IconButton
            className="h-7 w-7"
            label={t('timetable.statistics.title')}
            onClick={() => setStatisticsOpen(true)}
            size="icon-sm"
            variant="ghost"
          >
            <ChartNoAxesColumn />
          </IconButton>
          <IconButton
            className="h-7 w-7"
            label={t('timetable.timetable.toolbar.print')}
            onClick={() => setPrintOpen(true)}
            size="icon-sm"
            variant="ghost"
          >
            <Printer />
          </IconButton>
        </div>
      </div>

      {readOnly ? (
        <div className="border-border flex shrink-0 items-center gap-2 border-b px-2 py-1 text-xs">
          <span className="font-medium">
            {t('timetable.timetable.lock.readonly')}
          </span>
        </div>
      ) : null}
      {!readOnly && lock.status === 'error' ? (
        <div className="border-destructive/40 bg-destructive/10 flex shrink-0 items-center gap-2 border-b px-2 py-1 text-xs">
          <span className="font-medium">
            {t('timetable.timetable.lock.error')}
          </span>
          {lock.message ? (
            <span className="text-muted-foreground">{lock.message}</span>
          ) : null}
          <Button
            className="h-7 px-2 text-xs"
            onClick={() => void lock.retry()}
            size="sm"
            variant="outline"
          >
            {t('timetable.timetable.lock.retry')}
          </Button>
        </div>
      ) : null}

      {previewRunId && previewRunQuery.data ? (
        <GenerationPreviewBar
          applying={applyGeneration.isPending}
          onAccept={() => {
            applyGeneration.mutate({ id: previewRunId });
          }}
          onDiscard={() => setPreviewRunId(null)}
          run={previewRunQuery.data}
        />
      ) : null}

      <RelatedStrip
        card={related}
        model={model}
        onTogglePin={toggleRelatedPin}
        pinned={relatedPinned}
        visible={relatedPinned || dnd.drag !== null}
      />

      {layout.cards.length === 0 && chips.length === 0 ? (
        <div className="text-muted-foreground flex flex-1 items-center justify-center text-sm">
          {t('timetable.timetable.empty')}
        </div>
      ) : (
        <TimetableGrid
          draggingPlacementIds={dnd.drag?.placementIds}
          feedback={dnd.feedback}
          focus={focus}
          highlightPlacementIds={
            activeViolation && activeViolation.placementIds.length > 0
              ? activeViolation.placementIds
              : null
          }
          layout={layout}
          onCardClick={selectCard}
          onCardContextMenu={openCardMenu}
          onCardPointerDown={beginCardDrag}
          onCellContextMenu={openCellMenu}
          onHover={hoverCard}
          selectionStore={selectionStore}
          view={view}
          week={week}
        />
      )}

      <div
        className="border-border relative flex shrink-0 flex-col overflow-hidden border-t"
        style={{ height: panelCollapsed ? 32 : panelHeight }}
      >
        <div
          aria-label={t('timetable.timetable.panel.resize')}
          aria-orientation="horizontal"
          aria-valuemax={520}
          aria-valuemin={120}
          aria-valuenow={panelHeight}
          className="absolute inset-x-0 -top-1 z-20 h-2 cursor-row-resize"
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
              return;
            }
            event.preventDefault();
            setPanelCollapsed(false);
            setPanelHeight((height) =>
              Math.min(
                520,
                Math.max(120, height + (event.key === 'ArrowUp' ? 16 : -16))
              )
            );
          }}
          onPointerDown={startPanelResize}
          role="separator"
          tabIndex={0}
        />
        <BottomPanel
          activeViolationKey={activeViolation?.key ?? null}
          chips={chips}
          collapsed={panelCollapsed}
          diagnostics={diagnostics}
          model={model}
          onChipClick={(chip) => setSelectedRequirementId(chip.requirementId)}
          onChipPointerDown={beginChipDrag}
          onSelectViolation={setActiveViolation}
          onToggleCollapsed={() => setPanelCollapsed((value) => !value)}
          selectedRequirementId={selectedRequirementId}
          violations={violations}
        />
      </div>

      <footer className="border-border bg-background flex h-6 shrink-0 items-center gap-3 border-t px-2 text-[11px] tabular-nums">
        <span className="font-medium">
          {t('timetable.timetable.status.cards', {
            count: layout.cards.length,
          })}
        </span>
        <span
          className={cn(
            'font-medium whitespace-nowrap',
            indexes.hard > 0 ? 'text-destructive' : 'text-muted-foreground'
          )}
        >
          {t('timetable.timetable.status.hard', { count: indexes.hard })}
        </span>
        <span
          className={cn(
            'font-medium whitespace-nowrap',
            indexes.soft > 0 ? 'text-warning' : 'text-muted-foreground'
          )}
        >
          {t('timetable.timetable.status.soft', { count: indexes.soft })}
        </span>
        <span className="text-muted-foreground ml-auto whitespace-nowrap">
          {t('timetable.timetable.status.version', { version })}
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
      </footer>

      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {dnd.drag ? (
        <div
          className="bg-card pointer-events-none fixed z-50 max-w-40 truncate border-l-2 px-2 py-1 text-[11px]"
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
            const movedPlacement = placementById.get(whatFits.placementId);
            const movedRequirement = movedPlacement?.requirementId
              ? model.requirements.get(movedPlacement.requirementId)
              : undefined;
            let suggestionEntity: string | null = null;
            if (view === 'whole') {
              suggestionEntity = movedPlacement?.cohortIds[0] ?? null;
            } else if (view === 'teacher') {
              suggestionEntity =
                movedPlacement?.teacherIds[0] ??
                movedRequirement?.teacherIds[0] ??
                null;
            } else if (view === 'room') {
              suggestionEntity = movedPlacement?.classroomIds[0] ?? null;
            } else if (view === 'subject') {
              suggestionEntity =
                movedPlacement?.subjectId ??
                movedRequirement?.subjectId ??
                null;
            }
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
              entity: suggestionEntity,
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

      {compareOpen ? (
        <Lazy
          diff={diff}
          load={loadCompareDialog}
          model={model}
          onFocusPlacement={focusPlacement}
          onOpenChange={setCompareOpen}
          open
        />
      ) : null}

      {printOpen ? (
        <Lazy
          key={`open:${week}`}
          load={loadPrintDialog}
          model={model}
          onOpenChange={setPrintOpen}
          open
          timetableName={payload.timetable.name}
          week={week}
        />
      ) : null}

      {generateOpen ? (
        <Lazy
          cohorts={cohorts.map((cohort) => ({
            id: cohort.id,
            name: cohort.name,
          }))}
          enabled={
            !readOnly && !previewing && canGenerate && lock.status === 'held'
          }
          load={loadGenerateDialog}
          onOpenChange={setGenerateOpen}
          onPreview={openPreview}
          open
          teachers={payload.teachers.map((teacher) => ({
            id: teacher.id,
            name:
              `${teacher.firstName} ${teacher.lastName}`.trim() ||
              teacher.short,
          }))}
          timetableId={payload.timetable.id}
        />
      ) : null}

      {statisticsOpen ? (
        <Lazy
          load={loadStatisticsDialog}
          onOpenChange={setStatisticsOpen}
          open
          timetableId={payload.timetable.id}
        />
      ) : null}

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
