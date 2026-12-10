import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@filcdev/ui/components/popover';
import { cn } from '@filcdev/ui/lib/utils';
import { Clock, GraduationCap, MapPinIcon, UserIcon } from 'lucide-react';
import { type CSSProperties, Fragment, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getSubjectColor, toHHMM } from '../helpers';
import {
  dominantOverlayTone,
  type LessonOverlay,
  type LessonOverlayLookup,
  MOVED_OVERLAY_BADGE_CLASS,
  MOVED_OVERLAY_SOFT_CLASS,
  overlayTextClass,
} from '../lesson-overlay';
import type { LessonItem, PeriodItem } from '../types';
import { WeekBadge } from '../week-badge';
import {
  buildSecondaryModel,
  formatGroupCode,
  formatRoomCode,
  formatSubjectName,
  formatSubjectShort,
  formatTeacherSurname,
} from './helpers';
import type { SecondaryTimetableHeader } from './types';

/**
 * Column widths (in px). The day-label column is ~1.5× a period column (a bit
 * narrower than the 1.89× layout ratio); period columns are clamped to a fixed
 * maximum width so the card does not stretch arbitrarily on wide screens.
 */
const PERIOD_COLUMN_WIDTH = 96;
const DAY_LABEL_WIDTH = Math.round(PERIOD_COLUMN_WIDTH * 1.5);
const HEADER_ROW_HEIGHT = 64;
const DAY_ROW_HEIGHT = 112;

type Props = {
  lessons: LessonItem[];
  periods: PeriodItem[];
  /** Header block (class code etc.) shown above the grid. */
  header: SecondaryTimetableHeader;
  /** Locale, used to pick the day-label language. Defaults to `hu`. */
  language?: string;
  /** Timetable changes in the selected week, keyed by affected lesson id. */
  overlays?: LessonOverlayLookup;
};

/**
 * A single lesson inside a cell (a full-height entry, or one half of a split
 * A-week / B-week cell). The centre shows the subject, corners carry the
 * room/teacher/group annotations, and hovering reveals the full details.
 */
function LessonEntry({
  lesson,
  half,
  cohortShort,
  overlays,
}: {
  lesson: LessonItem;
  half: boolean;
  cohortShort?: string;
  overlays?: LessonOverlay[];
}) {
  const subjectShort = formatSubjectShort(lesson);
  const subject = formatSubjectName(lesson);
  const teacherSurname = formatTeacherSurname(lesson);
  const roomCode = formatRoomCode(lesson);
  const groupCode = formatGroupCode(lesson, cohortShort);

  const teachers = (lesson.teachers ?? [])
    .map((teacher) => teacher.name)
    .filter(Boolean)
    .join(', ');
  const rooms = (lesson.classrooms ?? [])
    .map((room) => room.name ?? room.short)
    .filter(Boolean)
    .join(', ');
  const timeRange = `${toHHMM(lesson.period?.startTime)} - ${toHHMM(
    lesson.period?.endTime
  )}`;
  const color = getSubjectColor(subject);
  const overlayTone = dominantOverlayTone(overlays) ?? 'substitution';

  return (
    <Popover>
      <PopoverTrigger
        nativeButton={false}
        openOnHover
        render={
          <div
            className={cn(
              'relative flex h-full w-full items-center justify-center px-1 py-0.5',
              half ? 'text-sm' : 'text-base'
            )}
          >
            <WeekBadge
              className="absolute top-1 left-1"
              lesson={lesson}
              variant="plain"
            />

            <span className="text-foreground max-w-full truncate leading-tight font-semibold">
              {subjectShort}
            </span>
            {half && groupCode && (
              <span className="text-muted-foreground absolute top-0.5 right-1 text-[9px] leading-none">
                {groupCode}
              </span>
            )}
            {roomCode && (
              <span className="text-muted-foreground absolute bottom-0.5 left-1 text-[9px] leading-none">
                {roomCode}
              </span>
            )}
            {teacherSurname && (
              <span className="text-muted-foreground absolute right-1 bottom-0.5 text-[9px] leading-none">
                {teacherSurname}
              </span>
            )}
            {overlays?.length ? (
              <span
                className={cn(
                  'absolute right-1 bottom-3 left-1 truncate text-center text-[9px] leading-none font-semibold',
                  overlayTone === 'moved'
                    ? MOVED_OVERLAY_BADGE_CLASS
                    : overlayTextClass(overlayTone)
                )}
                title={overlays.map((overlay) => overlay.detail).join('\n')}
              >
                {overlays.map((overlay) => overlay.label).join(' ')}
              </span>
            ) : null}
          </div>
        }
      />
      <PopoverContent
        className={cn(
          'bg-card text-foreground w-72 border p-0 shadow-2xl',
          color.border
        )}
        side="bottom"
      >
        <div className="p-4">
          <div className="mb-2 flex items-start justify-between">
            <h5 className="text-accent-foreground text-base leading-tight font-bold">
              {subject}
            </h5>
          </div>
          <div className="text-muted-foreground mb-3 flex items-center gap-2 border-b pb-3 text-xs">
            <Clock className="h-4 w-4" />
            <span className="text-foreground font-medium">{timeRange}</span>
          </div>
          {overlays?.map((overlay) => (
            <div
              className={cn(
                'mb-2 rounded-md px-2 py-1.5 text-xs font-semibold last:mb-0',
                overlay.tone === 'moved'
                  ? MOVED_OVERLAY_SOFT_CLASS
                  : 'bg-muted/60',
                overlayTextClass(overlay.tone)
              )}
              key={overlay.id}
            >
              {overlay.day} {overlay.detail}
            </div>
          ))}
          <div className="space-y-2 text-xs">
            {groupCode && (
              <div className="flex items-center gap-1.5">
                <span className="text-accent-foreground font-medium">
                  <GraduationCap />
                </span>
                <span className="text-foreground font-bold">{groupCode}</span>
              </div>
            )}
            {teachers && (
              <div className="flex items-center gap-1.5">
                <span className="text-accent-foreground font-medium">
                  <UserIcon />
                </span>
                <span className="text-foreground font-bold">{teachers}</span>
              </div>
            )}
            {rooms && (
              <div className="flex items-center gap-1.5">
                <span className="text-accent-foreground font-medium">
                  <MapPinIcon />
                </span>
                <span className="text-foreground font-bold">{rooms}</span>
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** A single (day × period) grid cell. */
function SlotCell({
  lessons,
  cohortShort,
  hasLeftBorder,
  hasTopBorder,
  style,
  overlays,
}: {
  lessons: LessonItem[];
  cohortShort?: string;
  hasLeftBorder: boolean;
  hasTopBorder: boolean;
  style?: CSSProperties;
  overlays?: LessonOverlayLookup;
}) {
  const base = cn(
    'overflow-hidden',
    hasLeftBorder && 'border-border border-l',
    hasTopBorder && 'border-border border-t'
  );

  if (lessons.length === 0) {
    return <div className={base} style={style} />;
  }

  if (lessons.length === 1) {
    return (
      <div className={base} style={style}>
        <LessonEntry
          cohortShort={cohortShort}
          half={false}
          lesson={lessons[0] as LessonItem}
          overlays={overlays?.get((lessons[0] as LessonItem).id)}
        />
      </div>
    );
  }

  return (
    <div className={cn(base, 'flex flex-col')} style={style}>
      {lessons.map((lesson, idx) => (
        <Fragment key={lesson.id}>
          {idx > 0 && (
            <div className="border-border shrink-0 border-t border-dashed" />
          )}
          <div className="min-h-0 flex-1">
            <LessonEntry
              cohortShort={cohortShort}
              half
              lesson={lesson}
              overlays={overlays?.get(lesson.id)}
            />
          </div>
        </Fragment>
      ))}
    </div>
  );
}

/**
 * The secondary timetable view: a print-like class timetable card.
 * Days are rows, periods are columns, and lessons are grouped by slot with
 * alternating-week (A/B) split cells shown via a dashed divider. The card uses
 * the surrounding theme colours (no forced paper background or outer frame)
 * and only renders the period span that actually holds lessons.
 */
export function TimetableCardView({
  lessons,
  periods,
  header,
  language,
  overlays,
}: Props) {
  const { t } = useTranslation();

  const model = useMemo(
    () => buildSecondaryModel(lessons, periods, language),
    [lessons, periods, language]
  );

  const columnCount = model.periods.length;
  const gridTemplateColumns = `${DAY_LABEL_WIDTH}px repeat(${columnCount}, ${PERIOD_COLUMN_WIDTH}px)`;
  const gridTemplateRows = `${HEADER_ROW_HEIGHT}px repeat(${model.days.length}, ${DAY_ROW_HEIGHT}px)`;
  const gridWidth = DAY_LABEL_WIDTH + columnCount * PERIOD_COLUMN_WIDTH;
  const cohortShort = header.classCode;

  if (model.periods.length === 0) {
    return (
      <div className="border-border bg-card text-muted-foreground flex items-center justify-center rounded-xl border py-16 text-sm">
        {t('timetable.noLessonsOnThisDay')}
      </div>
    );
  }

  return (
    <div className="w-full overflow-x-auto overscroll-x-contain">
      <div
        className="border-border bg-card mx-auto w-fit overflow-hidden rounded-xl border"
        style={{ minWidth: gridWidth }}
      >
        {/* Grid */}
        <div className="grid" style={{ gridTemplateColumns, gridTemplateRows }}>
          {/* Top-left corner: class code */}
          <div
            className="border-border bg-muted/95 flex items-center justify-center border-r-2 border-b-2 px-1.5"
            style={{ gridColumn: 1, gridRow: 1 }}
          >
            <span className="text-foreground text-lg leading-tight font-bold">
              {header.classCode}
            </span>
          </div>

          {/* Period header row */}
          {model.periods.map((period, i) => (
            <div
              className={cn(
                'border-border bg-muted/95 flex flex-col items-center justify-center border-b-2 px-1',
                i > 0 && 'border-border border-l'
              )}
              key={period.id}
              style={{ gridColumn: i + 2, gridRow: 1 }}
            >
              <span className="text-foreground text-sm font-bold">
                {period.index}
              </span>
              <span className="text-muted-foreground text-[10px] leading-tight">
                {[period.startLabel, period.endLabel]
                  .filter(Boolean)
                  .join(' - ')}
              </span>
            </div>
          ))}

          {/* Weekday rows */}
          {model.days.map((day, r) => (
            <Fragment key={day.key}>
              <div
                className={cn(
                  'border-border bg-muted/95 text-foreground flex items-center justify-center border-r-2 text-lg font-bold',
                  r > 0 && 'border-border border-t'
                )}
                style={{ gridColumn: 1, gridRow: r + 2 }}
              >
                {day.label}
              </div>

              {model.periods.map((period, i) => (
                <SlotCell
                  cohortShort={cohortShort}
                  hasLeftBorder={i > 0}
                  hasTopBorder={r > 0}
                  key={`${day.key}-${period.index}`}
                  lessons={model.grid.get(`${day.order}|${period.index}`) ?? []}
                  overlays={overlays}
                  style={{ gridColumn: i + 2, gridRow: r + 2 }}
                />
              ))}
            </Fragment>
          ))}
        </div>
      </div>
    </div>
  );
}
