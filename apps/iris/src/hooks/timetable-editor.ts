import { ERROR_CODE } from '@filcdev/api/errors';
import type { Placement } from '@filcdev/timetable';
import { isDefinedError } from '@orpc/client';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

import type {
  PlacementHistoryState,
  SaveChange,
} from '@/components/timetable/editor/editor-store';
import {
  createPlacementHistory,
  markPlacementHistorySaved,
  redoPlacementHistory,
  undoPlacementHistory,
  updatePlacementHistory,
} from '@/components/timetable/editor/editor-store';
import type { api } from '@/utils/orpc';
import { api as rpc, orpc } from '@/utils/orpc';

/** The complete read payload of one timetable draft. */
export type EditorPayload = Awaited<
  ReturnType<typeof api.timetable.placements.getForTimetable>
>;

/** The editor payload; `prefetch` runs the same query during the route load. */
export function useEditorPayload(timetableId: string) {
  return useQuery({
    ...orpc.timetable.placements.getForTimetable.queryOptions({
      input: { timetableId },
    }),
    enabled: Boolean(timetableId),
    refetchOnWindowFocus: false,
  });
}

type HistoryAction =
  | { type: 'load'; placements: readonly Placement[] }
  | {
      type: 'update';
      updater: (current: readonly Placement[]) => readonly Placement[];
    }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'saved'; baseline?: readonly Placement[] };

function historyReducer(
  state: PlacementHistoryState,
  action: HistoryAction
): PlacementHistoryState {
  if (action.type === 'load') {
    return createPlacementHistory(action.placements);
  }
  if (action.type === 'update') {
    return updatePlacementHistory(state, action.updater);
  }
  if (action.type === 'undo') {
    return undoPlacementHistory(state);
  }
  if (action.type === 'redo') {
    return redoPlacementHistory(state);
  }
  return markPlacementHistorySaved(state, action.baseline);
}

/**
 * The editor's placement map with undo/redo. The baseline is the last saved or
 * opened snapshot, so the pending diff and compare both read from it.
 */
export function usePlacementHistory(initial: readonly Placement[]) {
  const [state, dispatch] = useReducer(
    historyReducer,
    initial,
    createPlacementHistory
  );

  const update = useCallback(
    (updater: (current: readonly Placement[]) => readonly Placement[]) =>
      dispatch({ type: 'update', updater }),
    []
  );
  const load = useCallback(
    (placements: readonly Placement[]) =>
      dispatch({ placements, type: 'load' }),
    []
  );
  const undo = useCallback(() => dispatch({ type: 'undo' }), []);
  const redo = useCallback(() => dispatch({ type: 'redo' }), []);
  const markSaved = useCallback(
    (baseline?: readonly Placement[]) => dispatch({ type: 'saved', baseline }),
    []
  );

  return {
    baseline: state.baseline,
    canRedo: state.future.length > 0,
    canUndo: state.past.length > 0,
    load,
    markSaved,
    placements: state.current,
    redo,
    undo,
    update,
  };
}

type SaveCallbacks = {
  onConflict: () => void;
  onSaved: (result: { version: number; timetableId: string }) => void;
};

/** Save the pending changes; a CONFLICT opens the reload flow, not a retry. */
export function useSavePlacements(callbacks: SaveCallbacks) {
  const { t } = useTranslation();

  return useMutation(
    orpc.timetable.placements.save.mutationOptions({
      onError: (error) => {
        if (isDefinedError(error) && error.code === ERROR_CODE.CONFLICT) {
          callbacks.onConflict();
          return;
        }
        toast.error(t('timetable.timetable.toolbar.saveError'));
      },
      onSuccess: (result) => callbacks.onSaved(result),
    })
  );
}

type LockState = Awaited<ReturnType<typeof api.timetable.timetables.lock>>;

export type EditorLockStatus =
  'readonly' | 'acquiring' | 'held' | 'blocked' | 'error';

type LockConflictData = {
  acquiredAt?: Date | null;
  userName?: string | null;
};

const lockStorageKey = (timetableId: string) =>
  `filc.timetable.lock.${timetableId}`;

/**
 * The draft's edit lock (`editor.md` §3.5): acquire on mount, heartbeat every
 * 30 s while the tab is visible, release on unmount. One tab per timetable
 * owns the lock via `filc.timetable.lock.<id>`; the other tabs never heartbeat
 * or clear it. A failure leaves the save disabled and the banner offers a
 * retry.
 */
export function useEditorLock(timetableId: string, enabled: boolean) {
  const [lock, setLock] = useState<LockState | null>(null);
  const [status, setStatus] = useState<EditorLockStatus>(
    enabled ? 'acquiring' : 'readonly'
  );
  const [message, setMessage] = useState<string | null>(null);
  const alive = useRef(true);
  const heartbeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const tabId = useRef(crypto.randomUUID());
  const ownsTab = useRef(true);
  const storageKey = lockStorageKey(timetableId);

  const becomeOwner = useCallback(() => {
    ownsTab.current = true;
    try {
      window.localStorage.setItem(storageKey, tabId.current);
    } catch {
      // Storage disabled: the tab stays the owner for this session.
    }
  }, [storageKey]);

  const acquire = useCallback(async () => {
    if (!enabled) {
      setStatus('readonly');
      return;
    }
    setStatus('acquiring');
    setMessage(null);
    try {
      const state = await rpc.timetable.timetables.lock({ id: timetableId });
      if (!alive.current) {
        return;
      }
      setLock(state);
      setStatus('held');
    } catch (error) {
      if (!alive.current) {
        return;
      }
      const conflict =
        isDefinedError(error as Error) &&
        (error as { code?: string }).code === ERROR_CODE.CONFLICT;
      if (conflict) {
        const data = (error as { data?: LockConflictData }).data;
        setLock({
          acquiredAt: data?.acquiredAt ?? null,
          locked: true,
          stale: false,
          userId: null,
          userName: data?.userName ?? null,
        });
      }
      setStatus(conflict ? 'blocked' : 'error');
      setMessage(error instanceof Error ? error.message : null);
    }
  }, [enabled, timetableId]);

  const forceTake = useCallback(async () => {
    try {
      await rpc.timetable.timetables.forceUnlock({ id: timetableId });
      becomeOwner();
      await acquire();
    } catch (error) {
      setStatus('error');
      setMessage(error instanceof Error ? error.message : null);
    }
  }, [acquire, becomeOwner, timetableId]);

  const release = useCallback(() => {
    if (!ownsTab.current) {
      return;
    }
    try {
      if (window.localStorage.getItem(storageKey) === tabId.current) {
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      // Storage disabled; the server unlock below still releases the lock.
    }
    void rpc.timetable.timetables
      .unlock({ id: timetableId })
      .catch(() => undefined);
  }, [storageKey, timetableId]);

  useEffect(() => {
    alive.current = true;
    ownsTab.current = true;
    try {
      const existing = window.localStorage.getItem(storageKey);
      if (existing && existing !== tabId.current) {
        ownsTab.current = false;
      } else {
        window.localStorage.setItem(storageKey, tabId.current);
      }
    } catch {
      // Storage disabled: fall back to this tab owning the lock.
    }
    void acquire();
    return () => {
      alive.current = false;
      release();
    };
  }, [acquire, release, storageKey]);

  useEffect(() => {
    if (status !== 'held' || !ownsTab.current) {
      return;
    }
    const beat = () => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      void rpc.timetable.timetables
        .heartbeat({ id: timetableId })
        .then((state) => {
          if (alive.current) {
            setLock(state);
          }
        })
        .catch((error: unknown) => {
          if (!alive.current) {
            return;
          }
          setStatus('error');
          setMessage(error instanceof Error ? error.message : null);
        });
    };
    heartbeatTimer.current = setInterval(beat, 30_000);
    return () => {
      if (heartbeatTimer.current) {
        clearInterval(heartbeatTimer.current);
        heartbeatTimer.current = null;
      }
    };
  }, [status, timetableId]);

  return { forceTake, lock, message, retry: acquire, status };
}

export type { SaveChange };
