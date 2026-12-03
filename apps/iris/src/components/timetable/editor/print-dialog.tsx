import type { Id, Placement, TimetableModel } from '@filcdev/timetable';
import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@filcdev/ui/components/dialog';
import { Label } from '@filcdev/ui/components/label';
import {
  Select,
  SelectTrigger,
  SelectValue,
} from '@filcdev/ui/components/select';
import { Printer } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import { sortCohorts } from '@/utils/cohort';

import { colorFor, type EditorWeek } from './editor-store';

export type PrintScope = 'whole' | 'class' | 'teacher' | 'room' | 'subject';

export type PrintOptions = {
  scope: PrintScope;
  entityIds: readonly Id[];
  week: EditorWeek;
  showTeacher: boolean;
  showRoom: boolean;
  showBells: boolean;
  color: boolean;
};

type PrintCell = {
  key: string;
  subject: string;
  teacher: string;
  room: string;
  period: string;
  color: string | null;
};

export type PrintPage = {
  key: string;
  title: string;
  rows: { key: string; label: string }[];
  cells: PrintCell[][][];
};

const weekIncludes = (mask: string, week: EditorWeek): boolean => {
  if (week === '0') {
    return true;
  }
  return week === 'A' ? mask[0] === '1' : mask[1] === '1';
};

function subjectOf(model: TimetableModel, placement: Placement): string {
  const requirement = placement.requirementId
    ? model.requirements.get(placement.requirementId)
    : undefined;
  const subjectId = placement.subjectId ?? requirement?.subjectId ?? '';
  return (
    model.subjects.get(subjectId)?.short ||
    model.subjects.get(subjectId)?.name ||
    subjectId
  );
}

function teacherOf(model: TimetableModel, placement: Placement): string {
  const requirement = placement.requirementId
    ? model.requirements.get(placement.requirementId)
    : undefined;
  const ids =
    placement.teacherIds.length > 0
      ? placement.teacherIds
      : (requirement?.teacherIds ?? []);
  return ids
    .map((id) => model.teachers.get(id)?.short)
    .filter(Boolean)
    .join(', ');
}

function roomOf(model: TimetableModel, placement: Placement): string {
  return placement.classroomIds
    .map(
      (id) =>
        model.classrooms.get(id)?.short || model.classrooms.get(id)?.name || ''
    )
    .filter(Boolean)
    .join(', ');
}

function cohortKeys(model: TimetableModel, placement: Placement): Set<Id> {
  const keys = new Set<Id>(placement.cohortIds);
  for (const groupId of placement.groupIds) {
    const cohortId = model.groups.get(groupId)?.cohortId;
    if (cohortId) {
      keys.add(cohortId);
    }
  }
  return keys;
}

/**
 * The five print sheets (`editor.md` §7). Every page is one entity, so the
 * rendered tree uses `break-after: page` between pages and nothing else.
 */
export function buildPrintSheets(
  model: TimetableModel,
  options: PrintOptions
): PrintPage[] {
  const visible = model.placements.filter((placement) =>
    weekIncludes(
      model.weekMask.get(placement.weekDefinitionId) ?? '11',
      options.week
    )
  );
  const colorOf = (placement: Placement) =>
    options.color ? colorFor(model, 'teacher', placement) : null;
  const toCell = (placement: Placement): PrintCell => ({
    color: colorOf(placement),
    key: placement.id,
    period: `${model.periods.find((period) => period.id === placement.periodId)?.period ?? ''}.`,
    room: roomOf(model, placement),
    subject: subjectOf(model, placement),
    teacher: teacherOf(model, placement),
  });

  const timetablePage = (
    key: string,
    title: string,
    matches: (placement: Placement) => boolean
  ): PrintPage => ({
    cells: model.periods.map((period) =>
      model.days.map((day) =>
        visible
          .filter(
            (placement) =>
              placement.dayDefinitionId === day.id &&
              placement.periodId === period.id &&
              matches(placement)
          )
          .map(toCell)
      )
    ),
    key,
    rows: model.periods.map((period) => ({
      key: period.id,
      label: `${period.period}.`,
    })),
    title,
  });

  const cohorts = sortCohorts([...model.cohorts.values()]);
  const selected = (id: Id) => options.entityIds.includes(id);

  if (options.scope === 'whole' || options.scope === 'class') {
    const classes =
      options.scope === 'whole'
        ? cohorts
        : cohorts.filter((c) => selected(c.id));
    return classes.map((cohort) =>
      timetablePage(cohort.id, cohort.name, (placement) =>
        cohortKeys(model, placement).has(cohort.id)
      )
    );
  }

  if (options.scope === 'teacher') {
    return [...model.teachers.values()]
      .filter((teacher) => selected(teacher.id))
      .sort((a, b) =>
        a.short.localeCompare(b.short, undefined, { numeric: true })
      )
      .map((teacher) =>
        timetablePage(teacher.id, teacher.short, (placement) => {
          const requirement = placement.requirementId
            ? model.requirements.get(placement.requirementId)
            : undefined;
          return (
            placement.teacherIds.includes(teacher.id) ||
            (requirement?.teacherIds.includes(teacher.id) ?? false)
          );
        })
      );
  }

  if (options.scope === 'room') {
    return [...model.classrooms.values()]
      .filter((room) => selected(room.id))
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      )
      .map((room) =>
        timetablePage(room.id, room.short || room.name, (placement) =>
          placement.classroomIds.includes(room.id)
        )
      );
  }

  return [...model.subjects.values()]
    .filter((subject) => selected(subject.id))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map((subject) => ({
      cells: cohorts.map((cohort) =>
        model.days.map((day) =>
          visible
            .filter((placement) => {
              const requirement = placement.requirementId
                ? model.requirements.get(placement.requirementId)
                : undefined;
              const subjectId = placement.subjectId ?? requirement?.subjectId;
              return (
                subjectId === subject.id &&
                placement.dayDefinitionId === day.id &&
                cohortKeys(model, placement).has(cohort.id)
              );
            })
            .map(toCell)
        )
      ),
      key: subject.id,
      rows: cohorts.map((cohort) => ({
        key: cohort.id,
        label: cohort.name,
      })),
      title: subject.short || subject.name,
    }));
}

function entityOptions(model: TimetableModel, scope: PrintScope) {
  if (scope === 'teacher') {
    return [...model.teachers.values()]
      .sort((a, b) =>
        a.short.localeCompare(b.short, undefined, { numeric: true })
      )
      .map((item) => ({ id: item.id, label: item.short }));
  }
  if (scope === 'room') {
    return [...model.classrooms.values()]
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      )
      .map((item) => ({ id: item.id, label: item.short || item.name }));
  }
  if (scope === 'subject') {
    return [...model.subjects.values()]
      .sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true })
      )
      .map((item) => ({ id: item.id, label: item.short || item.name }));
  }
  return sortCohorts([...model.cohorts.values()]).map((item) => ({
    id: item.id,
    label: item.name,
  }));
}

function weekKey(week: EditorWeek) {
  if (week === 'A') {
    return 'timetable.weekA';
  }
  if (week === 'B') {
    return 'timetable.weekB';
  }
  return 'timetable.weekAll';
}

type PrintDialogProps = {
  model: TimetableModel;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  timetableName: string;
  week: EditorWeek;
};

export function PrintDialog({
  model,
  onOpenChange,
  open,
  timetableName,
  week,
}: PrintDialogProps) {
  const { i18n, t } = useTranslation();
  const [scope, setScope] = useState<PrintScope>('whole');
  const [selectedByScope, setSelectedByScope] = useState<
    Partial<Record<PrintScope, Id[]>>
  >({});
  const [printWeek, setPrintWeek] = useState<EditorWeek>(week);
  const [showTeacher, setShowTeacher] = useState(true);
  const [showRoom, setShowRoom] = useState(true);
  const [showBells, setShowBells] = useState(true);
  const [color, setColor] = useState(true);
  const [printing, setPrinting] = useState(false);

  const entities = entityOptions(model, scope);

  const allEntityIds = entities.map((entity) => entity.id);
  const entityIds = selectedByScope[scope] ?? allEntityIds;

  const pages = buildPrintSheets(model, {
    color,
    entityIds,
    scope,
    showBells,
    showRoom,
    showTeacher,
    week: printWeek,
  });
  const schoolYear =
    [...model.cohorts.values()][0]?.schoolYear ??
    [...model.requirements.values()][0]?.schoolYear;
  const weekLabel = t(weekKey(printWeek));

  const print = () => {
    setPrinting(true);
    setTimeout(() => {
      window.print();
      setPrinting(false);
      onOpenChange(false);
    }, 50);
  };

  const toggle = (id: Id, checked: boolean) => {
    setSelectedByScope((current) => ({
      ...current,
      [scope]: checked
        ? [...new Set([...entityIds, id])]
        : entityIds.filter((item) => item !== id),
    }));
  };

  return (
    <>
      <Dialog onOpenChange={onOpenChange} open={open}>
        <DialogContent className="max-h-[80vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>{t('timetable.timetable.print.title')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <Label>{t('timetable.timetable.print.scope')}</Label>
              <Select
                items={[
                  {
                    label: t('timetable.timetable.print.whole'),
                    value: 'whole',
                  },
                  {
                    label: t('timetable.timetable.print.class'),
                    value: 'class',
                  },
                  {
                    label: t('timetable.timetable.print.teacher'),
                    value: 'teacher',
                  },
                  { label: t('timetable.timetable.print.room'), value: 'room' },
                  {
                    label: t('timetable.timetable.print.subject'),
                    value: 'subject',
                  },
                ]}
                onValueChange={(value) => setScope(value as PrintScope)}
                value={scope}
              >
                <SelectTrigger size="sm">
                  <SelectValue />
                </SelectTrigger>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>{t('timetable.timetable.print.week')}</Label>
              <Select
                items={[
                  { label: t('timetable.weekAll'), value: '0' },
                  { label: t('timetable.weekA'), value: 'A' },
                  { label: t('timetable.weekB'), value: 'B' },
                ]}
                onValueChange={(value) => setPrintWeek(value as EditorWeek)}
                value={printWeek}
              >
                <SelectTrigger size="sm">
                  <SelectValue />
                </SelectTrigger>
              </Select>
            </div>
            {scope === 'whole' ? null : (
              <div className="max-h-40 space-y-1 overflow-auto rounded-md border p-2">
                {entities.map((entity) => (
                  <label className="flex items-center gap-2" key={entity.id}>
                    <Checkbox
                      checked={entityIds.includes(entity.id)}
                      onCheckedChange={(checked) =>
                        toggle(entity.id, checked === true)
                      }
                    />
                    <span>{entity.label}</span>
                  </label>
                ))}
              </div>
            )}
            {(
              [
                ['showTeacher', showTeacher, setShowTeacher],
                ['showRoom', showRoom, setShowRoom],
                ['showBells', showBells, setShowBells],
                ['color', color, setColor],
              ] as const
            ).map(([key, value, setValue]) => (
              <label className="flex items-center gap-2" key={key}>
                <Checkbox
                  checked={value}
                  onCheckedChange={(checked) => setValue(checked === true)}
                />
                <span>{t(`timetable.timetable.print.${key}`)}</span>
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button disabled={pages.length === 0} onClick={print}>
              <Printer className="mr-2 size-4" />
              {t('timetable.timetable.print.print')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {printing && typeof document !== 'undefined'
        ? createPortal(
            <div className="tt-print-root">
              <style>{`
                .tt-print-root { display: none; }
                @page { size: A4 portrait; margin: 12mm; }
                @media print {
                  body > *:not(.tt-print-root) { display: none !important; }
                  .tt-print-root { display: block !important; color: #000; background: #fff; }
                  .tt-print-page { break-after: page; }
                  .tt-print-page:last-child { break-after: auto; }
                }
              `}</style>
              {pages.map((page, pageIndex) => (
                <section
                  className="tt-print-page"
                  key={page.key}
                  style={{
                    breakAfter:
                      pageIndex === pages.length - 1 ? 'auto' : 'page',
                  }}
                >
                  <header className="mb-2 flex items-baseline justify-between border-b pb-1">
                    <div>
                      <h1 className="text-base font-semibold">{page.title}</h1>
                      <p className="text-xs">
                        {[schoolYear, weekLabel].filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <p className="text-xs">
                      {new Date().toLocaleDateString(i18n.language)}
                    </p>
                  </header>
                  <table className="w-full border-collapse text-[10px]">
                    <thead>
                      <tr>
                        {showBells ? (
                          <th
                            aria-label={t(
                              'timetable.timetable.print.showBells'
                            )}
                            className="border p-1 text-left"
                          />
                        ) : null}
                        {model.days.map((day) => (
                          <th className="border p-1 text-left" key={day.id}>
                            {day.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {page.rows.map((row, rowIndex) => (
                        <tr key={row.key}>
                          {showBells ? (
                            <th className="border p-1 text-left whitespace-nowrap">
                              {row.label}
                              {scope === 'subject' ? null : (
                                <span className="block font-normal">
                                  {model.periods[rowIndex]?.startTime.slice(
                                    0,
                                    5
                                  )}
                                </span>
                              )}
                            </th>
                          ) : null}
                          {model.days.map((day, dayIndex) => (
                            <td className="border p-1 align-top" key={day.id}>
                              {(page.cells[rowIndex]?.[dayIndex] ?? []).map(
                                (cell) => (
                                  <div
                                    className="mb-0.5 rounded px-1"
                                    key={cell.key}
                                    style={
                                      cell.color
                                        ? {
                                            backgroundColor: `color-mix(in srgb, ${cell.color} 15%, white)`,
                                          }
                                        : undefined
                                    }
                                  >
                                    <div className="font-semibold">
                                      {scope === 'subject' && cell.period
                                        ? `${cell.period} `
                                        : ''}
                                      {cell.subject}
                                    </div>
                                    {showTeacher && cell.teacher ? (
                                      <div>{cell.teacher}</div>
                                    ) : null}
                                    {showRoom && cell.room ? (
                                      <div>{cell.room}</div>
                                    ) : null}
                                  </div>
                                )
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <footer className="mt-2 flex justify-between border-t pt-1 text-[9px]">
                    <span>
                      {t('timetable.timetable.print.footer', {
                        name: timetableName,
                      })}
                    </span>
                    <span>{pageIndex + 1}</span>
                  </footer>
                </section>
              ))}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
