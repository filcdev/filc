import {
  evaluate,
  type Placement,
  type TimetableModel,
  type Violation,
} from '@filcdev/timetable';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  blockPlacements,
  chooseRoomIds,
  type EditorView,
} from './editor-store';

export type SlotTone = 'green' | 'blue' | 'red' | 'grey';

export type DragInput = {
  kind: 'card' | 'chip';
  placementIds: string[];
  requirementId: string;
  blockLength: number;
  cohortIds: readonly string[];
  label: string;
  color: string;
  /** The source block's first period index, for a card drag. */
  sourceStartIndex: number | null;
};

export type ActiveDrag = DragInput & {
  pointer: { x: number; y: number };
  grabOffset: { x: number; y: number };
};

export type SlotFeedback = {
  dayId: string;
  periodId: string;
  entity: string | null;
  length: number;
  tone: SlotTone;
  cohortIds: readonly string[];
};

export type DropResult =
  | { type: 'remove'; placementIds: string[] }
  | {
      type: 'place';
      drag: ActiveDrag;
      dayId: string;
      periodIndex: number;
      entity: string | null;
    };

type Target =
  | { kind: 'unplace' }
  | {
      kind: 'slot';
      dayId: string;
      periodId: string;
      entity: string | null;
      index: number;
      tone: SlotTone;
    };

const ARM_DISTANCE = 4;
const TOUCH_DELAY = 300;

function toneOf(violations: readonly Violation[]): SlotTone {
  if (violations.some((item) => item.code === 'timeOff.forbidden')) {
    return 'grey';
  }
  if (violations.some((item) => item.severity === 'hard')) {
    return 'red';
  }
  if (violations.some((item) => item.severity === 'soft')) {
    return 'blue';
  }
  return 'green';
}

/**
 * Pointer drag for cards and unplaced chips (`editor.md` §2.8). It only reads
 * the grid and reports a drop; the page owns the placement change so the same
 * path serves the pointer, the keyboard and the what-fits menu.
 */
export function useCardDnd({
  model,
  onDrop,
  view,
}: {
  model: TimetableModel;
  onDrop: (result: DropResult) => void;
  view: EditorView;
}) {
  const [drag, setDrag] = useState<ActiveDrag | null>(null);
  const [feedback, setFeedback] = useState<SlotFeedback | null>(null);
  const pending = useRef<{
    input: DragInput;
    grabOffset: { x: number; y: number };
    pointer: { x: number; y: number };
    pointerType: string;
  } | null>(null);
  const latest = useRef<ActiveDrag | null>(null);
  const lastTarget = useRef<Target | null>(null);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onDropRef = useRef(onDrop);
  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  const computeTarget = useCallback(
    (input: DragInput, x: number, y: number): Target | null => {
      const element = document
        .elementFromPoint(x, y)
        ?.closest<HTMLElement>('[data-day][data-period], [data-unplace-zone]');
      if (!element) {
        return null;
      }
      if (element.dataset.unplaceZone !== undefined) {
        return { kind: 'unplace' };
      }
      const dayId = element.dataset.day;
      const periodId = element.dataset.period;
      const entity = element.dataset.entity ?? null;
      if (!dayId || !periodId) {
        return null;
      }
      if (view === 'whole' && entity && !input.cohortIds.includes(entity)) {
        return null;
      }
      const index = model.periods.findIndex((period) => period.id === periodId);
      if (index < 0 || index + input.blockLength > model.periods.length) {
        return null;
      }
      const requirement = model.requirements.get(input.requirementId);
      if (!requirement) {
        return null;
      }
      const firstPeriodId = model.periods[index]?.id;
      if (!firstPeriodId) {
        return null;
      }
      const source =
        input.kind === 'card'
          ? blockPlacements(model, input.placementIds[0] ?? '')
          : [];
      let classroomIds = [...(source[0]?.classroomIds ?? [])];
      if (classroomIds.length === 0) {
        classroomIds = chooseRoomIds(
          model,
          input.requirementId,
          {
            dayDefinitionId: dayId,
            periodId: firstPeriodId,
            weekDefinitionId: requirement.weekDefinitionId,
          },
          input.placementIds
        );
      }
      const candidatePlacements: Placement[] = model.periods
        .slice(index, index + input.blockLength)
        .map((period, offset) => ({
          classroomIds,
          cohortIds: requirement.cohortIds,
          dayDefinitionId: dayId,
          groupIds: requirement.groupIds,
          id: `__candidate_${offset}`,
          locked: false,
          periodId: period.id,
          requirementId: requirement.id,
          subjectId: requirement.subjectId,
          teacherIds: requirement.teacherIds,
          weekDefinitionId: requirement.weekDefinitionId,
        }));
      const violations = evaluate({
        ...model,
        placements: [
          ...model.placements.filter(
            (placement) => !input.placementIds.includes(placement.id)
          ),
          ...candidatePlacements,
        ],
      }).filter(
        (item) =>
          item.placementIds.some((id) => id.startsWith('__candidate_')) ||
          (item.requirementId === requirement.id &&
            (item.code === 'block.broken' || item.code === 'pin.unsatisfied'))
      );
      return {
        dayId,
        entity,
        index,
        kind: 'slot',
        periodId: firstPeriodId,
        tone: toneOf(violations),
      };
    },
    [model, view]
  );

  const report = useCallback((input: DragInput, target: Target | null) => {
    lastTarget.current = target;
    if (!target || target.kind === 'unplace') {
      setFeedback(null);
      return;
    }
    setFeedback({
      cohortIds: input.cohortIds,
      dayId: target.dayId,
      entity: target.entity,
      length: input.blockLength,
      periodId: target.periodId,
      tone: target.tone,
    });
  }, []);

  const startDrag = useCallback(
    (pointer: { x: number; y: number }) => {
      const armed = pending.current;
      if (!armed) {
        return;
      }
      pending.current = null;
      const active: ActiveDrag = {
        ...armed.input,
        grabOffset: armed.grabOffset,
        pointer,
      };
      latest.current = active;
      setDrag(active);
      report(active, computeTarget(active, pointer.x, pointer.y));
    },
    [computeTarget, report]
  );

  const validSource = useCallback((x: number, y: number): boolean => {
    const element = document.elementFromPoint(x, y);
    return !element?.closest('[data-unplace-zone]');
  }, []);

  const begin = useCallback(
    (event: React.PointerEvent, input: DragInput) => {
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      const rect = event.currentTarget.getBoundingClientRect();
      pending.current = {
        grabOffset: {
          x: event.clientX - rect.left,
          y: event.clientY - rect.top,
        },
        input,
        pointer: { x: event.clientX, y: event.clientY },
        pointerType: event.pointerType,
      };
      if (event.pointerType === 'touch') {
        touchTimer.current = setTimeout(() => {
          startDrag(
            pending.current?.pointer ?? { x: event.clientX, y: event.clientY }
          );
        }, TOUCH_DELAY);
      }
    },
    [startDrag]
  );

  const cancel = useCallback(() => {
    pending.current = null;
    latest.current = null;
    lastTarget.current = null;
    if (touchTimer.current) {
      clearTimeout(touchTimer.current);
      touchTimer.current = null;
    }
    setDrag(null);
    setFeedback(null);
  }, []);

  useEffect(() => {
    const move = (event: PointerEvent) => {
      const point = { x: event.clientX, y: event.clientY };
      if (pending.current) {
        const armed = pending.current;
        const distance = Math.hypot(
          point.x - armed.pointer.x,
          point.y - armed.pointer.y
        );
        if (armed.pointerType === 'touch') {
          // A touch that moves before the long-press delay is a scroll.
          if (!latest.current && distance > ARM_DISTANCE) {
            pending.current = null;
            if (touchTimer.current) {
              clearTimeout(touchTimer.current);
              touchTimer.current = null;
            }
          }
          return;
        }
        if (distance > ARM_DISTANCE && validSource(point.x, point.y)) {
          startDrag(point);
        }
        return;
      }
      const active = latest.current;
      if (!active) {
        return;
      }
      event.preventDefault();
      const next = { ...active, pointer: point };
      latest.current = next;
      setDrag(next);
      report(active, computeTarget(active, point.x, point.y));
    };

    const up = (event: PointerEvent) => {
      if (touchTimer.current) {
        clearTimeout(touchTimer.current);
        touchTimer.current = null;
      }
      const active = latest.current;
      if (!active) {
        pending.current = null;
        return;
      }
      const target = computeTarget(active, event.clientX, event.clientY);
      latest.current = null;
      setDrag(null);
      setFeedback(null);
      lastTarget.current = null;
      if (!target) {
        return;
      }
      if (target.kind === 'unplace') {
        onDropRef.current({
          placementIds: active.placementIds,
          type: 'remove',
        });
        return;
      }
      onDropRef.current({
        dayId: target.dayId,
        drag: { ...active, pointer: { x: event.clientX, y: event.clientY } },
        entity: target.entity,
        periodIndex: target.index,
        type: 'place',
      });
    };

    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (latest.current || pending.current) {
        event.preventDefault();
        cancel();
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', key);
    };
  }, [cancel, computeTarget, report, startDrag, validSource]);

  return { begin, cancel, drag, feedback };
}
