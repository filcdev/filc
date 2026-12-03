import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Info, MapPin, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { EditorCard } from './editor-store';

type CardMenuProps = {
  menu: { card: EditorCard; x: number; y: number } | null;
  onClose: () => void;
  onRemove: (card: EditorCard) => void;
  onSuggest: (card: EditorCard) => void;
};

/** A card's right-click menu and its info dialog. */
export function CardMenu({
  menu,
  onClose,
  onRemove,
  onSuggest,
}: CardMenuProps) {
  const { t } = useTranslation();
  const [info, setInfo] = useState<EditorCard | null>(null);

  const rows = info
    ? [
        [t('timetable.timetable.card.subject'), info.subject],
        [t('timetable.timetable.card.class'), info.cohort],
        [t('timetable.timetable.card.teacher'), info.teacher],
        [t('timetable.timetable.card.room'), info.room],
        [t('timetable.timetable.card.day'), info.dayLabel],
        [t('timetable.timetable.card.period'), info.periodLabel],
        [t('timetable.timetable.card.time'), info.timeLabel],
        [
          t('timetable.timetable.card.week'),
          info.week === 'all' ? t('timetable.weekAll') : info.week,
        ],
      ]
    : [];
  let status = t('timetable.timetable.card.ok');
  if (info?.hard) {
    status = t('timetable.timetable.panel.hard');
  } else if (info?.soft) {
    status = t('timetable.timetable.panel.soft');
  }

  return (
    <>
      {menu ? (
        <div className="fixed inset-0 z-40">
          <button
            aria-label={t('timetable.timetable.card.closeMenu')}
            className="absolute inset-0 cursor-default"
            onClick={onClose}
            type="button"
          />
          <div
            aria-label={t('timetable.timetable.card.menu')}
            className="bg-popover text-popover-foreground ring-foreground/5 absolute min-w-48 rounded-xl p-1 shadow-2xl ring-1"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                onClose();
              }
            }}
            role="menu"
            style={{ left: menu.x, top: menu.y }}
            tabIndex={-1}
          >
            <button
              className="hover:bg-accent flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm"
              onClick={() => {
                setInfo(menu.card);
                onClose();
              }}
              type="button"
            >
              <Info className="size-4" />
              {t('timetable.timetable.card.info')}
            </button>
            <button
              className="hover:bg-accent flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm"
              onClick={() => {
                onSuggest(menu.card);
                onClose();
              }}
              type="button"
            >
              <MapPin className="size-4" />
              {t('timetable.timetable.card.suggest')}
            </button>
            <button
              className="hover:bg-accent text-destructive flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm"
              onClick={() => {
                onRemove(menu.card);
                onClose();
              }}
              type="button"
            >
              <Trash2 className="size-4" />
              {t('timetable.timetable.card.remove')}
            </button>
          </div>
        </div>
      ) : null}

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setInfo(null);
          }
        }}
        open={info !== null}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('timetable.timetable.card.infoTitle', {
                subject: info?.subject ?? '',
              })}
            </DialogTitle>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {rows.map(([label, value]) => (
              <div className="contents" key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value || '—'}</dd>
              </div>
            ))}
            <dt className="text-muted-foreground">
              {t('timetable.timetable.card.status')}
            </dt>
            <dd>{status}</dd>
          </dl>
        </DialogContent>
      </Dialog>
    </>
  );
}
