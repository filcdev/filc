import { useBlocker } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/components/confirm-provider';

/**
 * Ask before leaving the editor while the placement map has unsaved changes.
 * `beforeunload` is covered by the router's own handler; in-app navigation gets
 * the same confirmation dialog as every other destructive action.
 */
export function useUnsavedChangesBlocker(dirty: boolean) {
  const confirm = useConfirm();
  const { t } = useTranslation();
  const blocker = useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: () => dirty,
    withResolver: true,
  });
  const blocked = blocker.status === 'blocked';
  const current = useRef(blocker);

  useEffect(() => {
    current.current = blocker;
  }, [blocker]);

  useEffect(() => {
    if (!blocked) {
      return;
    }
    let cancelled = false;
    void confirm({
      cancelLabel: t('timetable.timetable.blocker.stay'),
      confirmLabel: t('timetable.timetable.blocker.leave'),
      description: t('timetable.timetable.blocker.description'),
      destructive: false,
      title: t('timetable.timetable.blocker.title'),
    }).then((leave) => {
      if (cancelled) {
        return;
      }
      const resolver = current.current;
      if (resolver.status !== 'blocked') {
        return;
      }
      if (leave) {
        resolver.proceed();
      } else {
        resolver.reset();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [blocked, confirm, t]);
}
