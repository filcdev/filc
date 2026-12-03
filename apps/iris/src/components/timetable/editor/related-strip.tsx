import type { Placement, TimetableModel } from '@filcdev/timetable';
import { Pin, PinOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '../icon-button';
import type { EditorCard } from './editor-store';

type RelatedStripProps = {
  card: EditorCard | null;
  model: TimetableModel;
  onTogglePin: () => void;
  pinned: boolean;
  visible: boolean;
};

type Relation = {
  key: 'class' | 'room' | 'teacher';
  id: string;
  label: string;
  placements: Placement[];
};

function hasId(placement: Placement, relation: Relation): boolean {
  if (relation.key === 'teacher') {
    return placement.teacherIds.includes(relation.id);
  }
  if (relation.key === 'room') {
    return placement.classroomIds.includes(relation.id);
  }
  return placement.cohortIds.includes(relation.id);
}

/** Mini timetables for the held card's teacher, class and room (`editor.md` §4). */
export function RelatedStrip({
  card,
  model,
  onTogglePin,
  pinned,
  visible,
}: RelatedStripProps) {
  const { t } = useTranslation();
  if (!visible || !card) {
    return null;
  }
  const placement = model.placements.find(
    (item) => item.id === card.placementId
  );
  if (!placement) {
    return null;
  }
  const requirement = placement.requirementId
    ? model.requirements.get(placement.requirementId)
    : undefined;

  const relations: Relation[] = [];
  const teacherIds = placement.teacherIds.length
    ? placement.teacherIds
    : (requirement?.teacherIds ?? []);
  for (const id of teacherIds) {
    const teacher = model.teachers.get(id);
    if (teacher) {
      relations.push({
        id,
        key: 'teacher',
        label: teacher.short,
        placements: [],
      });
    }
  }
  const cohortIds = new Set(placement.cohortIds);
  for (const groupId of placement.groupIds) {
    const cohortId = model.groups.get(groupId)?.cohortId;
    if (cohortId) {
      cohortIds.add(cohortId);
    }
  }
  for (const id of cohortIds) {
    const cohort = model.cohorts.get(id);
    if (cohort) {
      relations.push({
        id,
        key: 'class',
        label: cohort.short || cohort.name,
        placements: [],
      });
    }
  }
  for (const id of placement.classroomIds) {
    const classroom = model.classrooms.get(id);
    if (classroom) {
      relations.push({
        id,
        key: 'room',
        label: classroom.short || classroom.name,
        placements: [],
      });
    }
  }
  const shown = relations.slice(0, 3);
  for (const relation of shown) {
    relation.placements = model.placements.filter(
      (item) =>
        item.weekDefinitionId === placement.weekDefinitionId &&
        hasId(item, relation)
    );
  }
  if (shown.length === 0) {
    return null;
  }

  return (
    <section className="bg-muted/20 flex shrink-0 flex-col gap-1 rounded-md border p-1">
      <div className="flex items-center justify-between px-1">
        <span className="text-muted-foreground text-xs font-semibold">
          {t('timetable.timetable.related.title')}
        </span>
        <IconButton
          hint={`${t(
            pinned
              ? 'timetable.timetable.related.unpin'
              : 'timetable.timetable.related.pin'
          )} · Ctrl+R`}
          label={t(
            pinned
              ? 'timetable.timetable.related.unpin'
              : 'timetable.timetable.related.pin'
          )}
          onClick={onTogglePin}
          size="icon-xs"
          variant="ghost"
        >
          {pinned ? <PinOff /> : <Pin />}
        </IconButton>
      </div>
      <div className="flex gap-2 overflow-x-auto">
        {shown.map((relation) => (
          <div
            className="bg-background/60 min-w-56 flex-1 rounded-md border"
            key={`${relation.key}:${relation.id}`}
          >
            <div className="flex items-center gap-1 border-b px-2 py-0.5 text-[10px] font-semibold">
              <span className="text-muted-foreground">
                {t(`timetable.timetable.related.${relation.key}`)}
              </span>
              <span className="truncate">{relation.label}</span>
            </div>
            <div
              className="grid gap-px p-0.5"
              style={{
                gridTemplateColumns: `repeat(${
                  model.days.length * model.periods.length
                }, minmax(0, 1fr))`,
                height: '3rem',
              }}
            >
              {model.days.flatMap((day) =>
                model.periods.map((period) => {
                  const cell = relation.placements.find(
                    (item) =>
                      item.dayDefinitionId === day.id &&
                      item.periodId === period.id
                  );
                  const subject = cell
                    ? model.subjects.get(
                        cell.subjectId ??
                          (cell.requirementId
                            ? (model.requirements.get(cell.requirementId)
                                ?.subjectId ?? '')
                            : '')
                      )
                    : undefined;
                  return (
                    <div
                      className="truncate rounded-[1px] px-0.5 text-[8px] leading-3"
                      key={`${day.id}:${period.id}`}
                      style={{
                        backgroundColor: cell
                          ? 'color-mix(in srgb, var(--primary) 25%, transparent)'
                          : 'var(--muted)',
                      }}
                      title={`${day.short} ${period.period}. · ${subject?.short ?? ''}`}
                    >
                      {subject?.short ?? ''}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
