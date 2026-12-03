import { Button } from '@filcdev/ui/components/button';
import { Combobox } from '@filcdev/ui/components/combobox';
import { Input } from '@filcdev/ui/components/input';
import { Pencil, SplitSquareVertical, Trash2, Unlink, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/components/confirm-provider';
import {
  parseCountInput,
  useDeleteLesson,
  useJoinLessons,
  useRemoveCell,
  useUnjoinLesson,
  useUpdateLesson,
  useUpsertCell,
} from '@/hooks/timetable-curriculum';

import {
  type Cell,
  cellCount,
  cellKey,
  type CellMap,
  type CellPart,
  cohortTotal,
  defaultWeekId,
  partCountLabel,
  partKey,
  partTeacher,
  selectedRequirementIds,
  subjectTotal,
  teacherColor,
  teacherMap,
} from './helpers';
import type { GridData, Teacher, Week } from './helpers';

type Editing = { key: string; value: string };

/** Fixed pixel widths: `table-fixed` keeps the columns honest and scrollable. */
const SUBJECT_WIDTH = 224;
const COHORT_WIDTH = 88;
const TOTAL_WIDTH = 48;

type LessonGridProps = {
  anchor: string | null;
  cells: CellMap;
  grid: GridData;
  onAnchorChange: (key: string | null) => void;
  onDelete: () => void;
  onOpenLesson: (requirementId: string | null, cellKey: string) => void;
  onOpenSplit: (requirementId: string) => void;
  onSelectionChange: (selection: Set<string>) => void;
  selection: Set<string>;
  teachers: Teacher[];
  weekId: string;
  weeks: Week[];
};

function partLabel(
  part: CellPart,
  grid: GridData,
  teacherById: Map<string, Teacher>
) {
  const teacher = partTeacher(part, teacherById);
  const group = part.groupIds[0]
    ? grid.groups.find((item) => item.id === part.groupIds[0])
    : null;
  return { group, teacher };
}

/** The curriculum matrix with inline editing and selection (`editor.md` §1). */
export function LessonGrid({
  anchor,
  cells,
  grid,
  onAnchorChange,
  onDelete,
  onOpenLesson,
  onOpenSplit,
  onSelectionChange,
  selection,
  teachers,
  weekId,
  weeks,
}: LessonGridProps) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const containerRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [menu, setMenu] = useState<{
    key: string;
    x: number;
    y: number;
  } | null>(null);
  const upsert = useUpsertCell();
  const remove = useRemoveCell();
  const updateLesson = useUpdateLesson();
  const join = useJoinLessons();
  const unjoin = useUnjoinLesson();

  const teacherById = teacherMap(teachers);
  const subjects = grid.subjects;
  const cohorts = grid.cohorts;

  const selectCell = (key: string, event?: React.MouseEvent) => {
    const next = new Set(selection);
    const targetCohort = key.split(':')[1] ?? '';
    if (event?.shiftKey && anchor && anchor.split(':')[1] === targetCohort) {
      const subjectOrder = subjects.map((subject) => subject.id);
      const anchorSubject = anchor.split(':')[0] ?? '';
      const targetSubject = key.split(':')[0] ?? '';
      const from = subjectOrder.indexOf(anchorSubject);
      const to = subjectOrder.indexOf(targetSubject);
      if (from !== -1 && to !== -1) {
        const start = Math.min(from, to);
        const end = Math.max(from, to);
        for (let index = start; index <= end; index += 1) {
          const subjectId = subjectOrder[index];
          if (subjectId) {
            next.add(cellKey(subjectId, targetCohort));
          }
        }
      }
    } else if (event?.metaKey || event?.ctrlKey) {
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
    } else {
      next.clear();
      next.add(key);
      onAnchorChange(key);
    }
    onSelectionChange(next);
    containerRef.current?.focus();
  };

  const move = (key: string, dx: number, dy: number, extend: boolean) => {
    const [subjectId, cohortId] = key.split(':');
    const subjectIndex = subjects.findIndex((item) => item.id === subjectId);
    const cohortIndex = cohorts.findIndex((item) => item.id === cohortId);
    const nextSubject = Math.min(
      Math.max(subjectIndex + dy, 0),
      subjects.length - 1
    );
    const nextCohort = Math.min(
      Math.max(cohortIndex + dx, 0),
      cohorts.length - 1
    );
    const nextSubjectRow = subjects[nextSubject];
    const nextCohortRow = cohorts[nextCohort];
    if (!nextSubjectRow || !nextCohortRow) {
      return;
    }
    const nextKey = cellKey(nextSubjectRow.id, nextCohortRow.id);
    if (extend) {
      selectCell(nextKey, { shiftKey: true } as React.MouseEvent);
    } else {
      onSelectionChange(new Set([nextKey]));
      onAnchorChange(nextKey);
    }
  };

  const startEditing = (key: string, value: string) => {
    cancelRef.current = false;
    setEditing({ key, value });
  };

  const commitEditing = async () => {
    if (!editing || cancelRef.current) {
      cancelRef.current = false;
      return;
    }
    const cell = cells.get(editing.key);
    const parsed = parseCountInput(editing.value);
    if (parsed.blocks === null) {
      return;
    }
    const firstPart = cell?.parts[0];
    const [subjectId, cohortId] = editing.key.split(':');
    if (!subjectId || !cohortId || !weekId) {
      return;
    }
    if (editing.value.trim() === '0') {
      const affected = new Set([
        ...selectedRequirementIds(
          cells,
          selection.has(editing.key) ? selection : new Set([editing.key])
        ),
        ...(cell ? selectedRequirementIds(cells, new Set([editing.key])) : []),
      ]);
      if (
        (selection.size > 1 || affected.size > 1) &&
        !(await confirm({
          title: t(
            'timetable.lessons.deleteConfirm',
            'Delete every lesson in this cell?'
          ),
        }))
      ) {
        return;
      }
      remove.mutate({
        cohortId,
        schoolYear: grid.schoolYear,
        subjectId,
        weekDefinitionId: firstPart?.weekDefinitionId ?? weekId,
      });
      setEditing(null);
      return;
    }
    upsert.mutate({
      blockLengths: parsed.blocks,
      cohortIds: [
        ...new Set(cell?.parts.flatMap((part) => part.cohortIds) ?? [cohortId]),
      ],
      groupIds: [
        ...new Set(cell?.parts.flatMap((part) => part.groupIds) ?? []),
      ],
      schoolYear: grid.schoolYear,
      subjectId,
      weekDefinitionId: firstPart?.weekDefinitionId ?? weekId,
    });
    setEditing(null);
  };

  const cycleTeacher = (key: string, letter: string) => {
    const cell = cells.get(key);
    if (!cell) {
      return;
    }
    const matches = teachers
      .filter((teacher) =>
        teacher.short.toLowerCase().startsWith(letter.toLowerCase())
      )
      .sort((a, b) => a.short.localeCompare(b.short));
    if (matches.length === 0) {
      return;
    }
    const firstPart = cell.parts[0];
    if (!firstPart) {
      return;
    }
    const current = partTeacher(firstPart, teacherById);
    const currentIndex = current
      ? matches.findIndex((teacher) => teacher.id === current.id)
      : -1;
    const next = matches[(currentIndex + 1) % matches.length];
    if (!next) {
      return;
    }
    for (const requirementId of selectedRequirementIds(cells, new Set([key]))) {
      updateLesson.mutate({ id: requirementId, teacherIds: [next.id] });
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (editing) {
      return;
    }
    const target = event.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable
    ) {
      return;
    }
    const active = [...selection][0] ?? anchor;
    if (!active) {
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      onDelete();
      return;
    }
    const moves: Record<string, [number, number]> = {
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
    };
    const delta = moves[event.key];
    if (delta) {
      event.preventDefault();
      move(active, delta[0], delta[1], event.shiftKey);
      return;
    }
    if (/^[0-9*=]$/.test(event.key)) {
      event.preventDefault();
      startEditing(active, event.key);
      return;
    }
    if (/^[a-z]$/i.test(event.key)) {
      event.preventDefault();
      cycleTeacher(active, event.key);
    }
  };

  const renderCell = (subjectId: string, cohortId: string) => {
    const key = cellKey(subjectId, cohortId);
    const cell = cells.get(key);
    const selected = selection.has(key);
    return (
      <td
        className={`group relative overflow-hidden border-r border-b p-0 align-top ${
          selected ? 'bg-primary/10 ring-primary ring-2 ring-inset' : ''
        }`}
        key={key}
        onClick={(event) => selectCell(key, event)}
        onContextMenu={(event) => {
          event.preventDefault();
          if (!selection.has(key)) {
            onSelectionChange(new Set([key]));
            onAnchorChange(key);
          }
          setMenu({ key, x: event.clientX, y: event.clientY });
        }}
        onDoubleClick={() =>
          onOpenLesson(cell?.parts[0]?.requirementIds[0] ?? null, key)
        }
        style={{ width: COHORT_WIDTH }}
      >
        {editing?.key === key ? (
          <div className="bg-background absolute inset-0 z-30 flex flex-col p-0.5">
            <Input
              autoFocus
              className="h-7 px-1 text-xs"
              onBlur={commitEditing}
              onChange={(event) =>
                setEditing({ key, value: event.target.value })
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.blur();
                } else if (event.key === 'Escape') {
                  cancelRef.current = true;
                  event.currentTarget.blur();
                  setEditing(null);
                }
              }}
              value={editing.value}
            />
            <span className="text-muted-foreground truncate px-1 text-[10px]">
              {(() => {
                const parsed = parseCountInput(editing.value);
                return parsed.blocks
                  ? parsed.blocks.join('+')
                  : t('timetable.lessons.invalidCount', 'Invalid count');
              })()}
            </span>
          </div>
        ) : null}
        <div className="flex max-h-20 min-h-7 flex-wrap items-start gap-x-1.5 overflow-hidden px-1 py-0.5">
          {(cell?.parts ?? []).map((part) => {
            const { group, teacher } = partLabel(part, grid, teacherById);
            const strip = teacher ? teacherColor(teacher.short) : null;
            return (
              <div
                className={`flex max-w-full min-w-0 items-center gap-1 overflow-hidden text-xs leading-tight ${
                  teacher ? '' : 'bg-pink-100 text-pink-900 dark:bg-pink-950'
                }`}
                key={partKey(part)}
                style={{
                  borderLeft: strip ? `3px solid ${strip}` : undefined,
                  paddingLeft: strip ? '3px' : undefined,
                }}
              >
                {part.cohortIds.length > 1 ? (
                  <span aria-hidden className="text-muted-foreground">
                    ⇄
                  </span>
                ) : null}
                {group ? (
                  <span className="text-muted-foreground max-w-10 truncate">
                    {group.name}
                  </span>
                ) : null}
                <span className="font-semibold tabular-nums">
                  {partCountLabel(part)}
                </span>
                {part.weekDefinitionId !== defaultWeekId(weeks) ? (
                  <span className="text-muted-foreground text-[10px]">
                    {weeks.find((week) => week.id === part.weekDefinitionId)
                      ?.short ?? ''}
                  </span>
                ) : null}
                {teacher ? (
                  <span className="text-muted-foreground truncate text-[10px]">
                    {teacher.short}
                  </span>
                ) : null}
              </div>
            );
          })}
          {!cell ? (
            <span className="text-muted-foreground/50 hidden text-xs group-hover:block">
              +
            </span>
          ) : null}
        </div>
      </td>
    );
  };

  const selectedCell = menu ? cells.get(menu.key) : null;
  const menuRequirementId = selectedCell?.parts[0]?.requirementIds[0] ?? null;
  const menuPart = selectedCell?.parts[0];
  const joinIds = selectedRequirementIds(cells, selection);
  const sameSubject =
    new Set([...selection].map((key) => key.split(':')[0])).size === 1;

  return (
    <div
      aria-label={t('timetable.lessons.title', 'Lesson grid')}
      className="outline-none"
      onKeyDown={onKeyDown}
      ref={containerRef}
      role="grid"
      tabIndex={0}
    >
      <div className="max-h-[70vh] overflow-auto rounded-xl border">
        <table
          className="table-fixed border-collapse"
          style={{
            width: SUBJECT_WIDTH + cohorts.length * COHORT_WIDTH + TOTAL_WIDTH,
          }}
        >
          <thead>
            <tr>
              <th
                className="bg-background sticky top-0 left-0 z-30 border-r border-b px-2 text-left text-xs font-medium"
                style={{ height: '2.25rem', width: SUBJECT_WIDTH }}
              >
                {t('timetable.lessons.subject', 'Subject')}
              </th>
              {cohorts.map((cohort) => (
                <th
                  className="bg-background sticky top-0 z-20 truncate border-r border-b px-1 text-center text-[11px] font-medium"
                  key={cohort.id}
                  style={{ height: '2.25rem', width: COHORT_WIDTH }}
                  title={cohort.name}
                >
                  {cohort.short || cohort.name}
                </th>
              ))}
              <th
                className="bg-background sticky top-0 z-20 border-b px-1 text-center text-[11px]"
                style={{ height: '2.25rem', width: TOTAL_WIDTH }}
              >
                Σ
              </th>
            </tr>
          </thead>
          <tbody>
            {subjects.map((subject) => (
              <tr key={subject.id}>
                <th
                  className="bg-background sticky left-0 z-10 border-r border-b px-2 py-0.5 text-left text-xs font-normal"
                  style={{ width: SUBJECT_WIDTH }}
                >
                  <div className="truncate font-medium">{subject.name}</div>
                  <div className="text-muted-foreground truncate text-[10px]">
                    {subject.short}
                  </div>
                </th>
                {cohorts.map((cohort) => renderCell(subject.id, cohort.id))}
                <td className="bg-muted/40 text-muted-foreground border-b px-1 text-center text-[11px] font-semibold tabular-nums">
                  {subjectTotal(cells, subject.id)}
                </td>
              </tr>
            ))}
            <tr>
              <th
                className="bg-muted sticky bottom-0 left-0 z-30 border-t border-r px-2 py-1 text-left text-xs"
                style={{ width: SUBJECT_WIDTH }}
              >
                Σ
              </th>
              {cohorts.map((cohort) => (
                <td
                  className="bg-muted sticky bottom-0 z-20 border-t border-r px-1 py-1 text-center text-[11px] font-semibold tabular-nums"
                  key={cohort.id}
                >
                  {cohortTotal(cells, cohort.id)}
                </td>
              ))}
              <td
                aria-label={t('timetable.lessons.total', 'Total')}
                className="bg-muted sticky right-0 bottom-0 z-20 border-t"
              />
            </tr>
          </tbody>
        </table>
      </div>

      {menu ? (
        <div className="fixed inset-0 z-40">
          <button
            aria-label={t('timetable.lessons.closeMenu', 'Close menu')}
            className="absolute inset-0 cursor-default"
            onClick={() => setMenu(null)}
            type="button"
          />
          <div
            aria-label={t('timetable.lessons.options', 'Options')}
            className="bg-popover text-popover-foreground ring-foreground/5 absolute min-w-48 rounded-xl p-1 shadow-2xl ring-1"
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setMenu(null);
              }
            }}
            role="menu"
            style={{ left: menu.x, top: menu.y }}
            tabIndex={-1}
          >
            <button
              className="hover:bg-accent flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm disabled:opacity-50"
              disabled={!menuRequirementId}
              onClick={() => {
                onOpenLesson(menuRequirementId, menu.key);
                setMenu(null);
              }}
              type="button"
            >
              <Pencil className="size-4" />
              {t('timetable.lessons.open', 'Open lessons')}
            </button>
            <button
              className="hover:bg-accent flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm disabled:opacity-50"
              disabled={!menuRequirementId}
              onClick={() => {
                if (menuRequirementId) {
                  onOpenSplit(menuRequirementId);
                }
                setMenu(null);
              }}
              type="button"
            >
              <SplitSquareVertical className="size-4" />
              {t('timetable.lessons.divide', 'Divide class…')}
            </button>
            <button
              className="hover:bg-accent flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm disabled:opacity-50"
              disabled={!menuPart || menuPart.cohortIds.length < 2}
              onClick={() => {
                if (menuRequirementId) {
                  unjoin.mutate({ id: menuRequirementId });
                }
                setMenu(null);
              }}
              type="button"
            >
              <Unlink className="size-4" />
              {t('timetable.lessons.unjoin', 'Unjoin')}
            </button>
            <button
              className="hover:bg-accent flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm disabled:opacity-50"
              disabled={joinIds.length < 2 || !sameSubject}
              onClick={() => {
                join.mutate({ requirementIds: joinIds });
                setMenu(null);
              }}
              type="button"
            >
              <SplitSquareVertical className="size-4 rotate-90" />
              {t('timetable.lessons.join', 'Join classes')}
            </button>
            <button
              className="text-destructive hover:bg-destructive/10 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm"
              onClick={() => {
                onDelete();
                setMenu(null);
              }}
              type="button"
            >
              <Trash2 className="size-4" />
              {t('timetable.lessons.delete', 'Delete')}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type LessonTopPanelProps = {
  cells: CellMap;
  grid: GridData;
  onDelete: () => void;
  onOpenLesson: (requirementId: string | null, cellKey: string) => void;
  onOpenSplit: (requirementId: string) => void;
  selection: Set<string>;
  teachers: Teacher[];
};

/** The sticky summary above the matrix (`editor.md` §1.6). */
export function LessonTopPanel({
  cells,
  grid,
  onDelete,
  onOpenLesson,
  onOpenSplit,
  selection,
  teachers,
}: LessonTopPanelProps) {
  const { t } = useTranslation();
  const updateLesson = useUpdateLesson();
  const deleteLesson = useDeleteLesson();
  const join = useJoinLessons();
  const teacherById = teacherMap(teachers);
  const selectedCells = [...selection]
    .map((key) => ({ cell: cells.get(key), key }))
    .filter((entry): entry is { cell: Cell; key: string } => !!entry.cell);

  if (selection.size === 0) {
    return (
      <div className="bg-muted/40 text-muted-foreground rounded-xl px-4 py-3 text-sm">
        {t(
          'timetable.lessons.selectHint',
          'Select a cell, then type a count (221) or a teacher letter.'
        )}
      </div>
    );
  }

  const selectedCell = selectedCells[0];
  if (selection.size === 1 && selectedCell) {
    const { cell, key } = selectedCell;
    const subject = grid.subjects.find((item) => item.id === cell.subjectId);
    const cohort = grid.cohorts.find((item) => item.id === cell.cohortId);
    const requirements = selectedRequirementIds(cells, selection);
    const firstRequirement = requirements[0] ?? null;
    const firstPart = cell.parts[0];
    const teacher = firstPart ? partTeacher(firstPart, teacherById) : null;
    return (
      <div className="bg-muted/40 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm">
        <div className="flex min-w-32 flex-col">
          <span className="font-medium">{subject?.name}</span>
          <span className="text-muted-foreground text-xs">
            {cohort?.short || cohort?.name} · {cellCount(cell)}
          </span>
        </div>
        {cell.parts.length <= 1 ? (
          <>
            <Combobox
              className="w-56"
              emptyMessage={t('timetable.lessons.noTeachers', 'No teachers')}
              onValueChange={(value) => {
                for (const requirementId of requirements) {
                  updateLesson.mutate({
                    id: requirementId,
                    teacherIds: value ? [value] : [],
                  });
                }
              }}
              options={teachers.map((item) => ({
                label: `${item.short} — ${item.lastName} ${item.firstName}`,
                value: item.id,
              }))}
              placeholder={t('timetable.lessons.teacher', 'Teacher')}
              value={teacher?.id ?? ''}
            />
            <Button
              onClick={() => onOpenLesson(firstRequirement, key)}
              size="sm"
              variant="outline"
            >
              {t('timetable.lessons.options', 'Options')}
            </Button>
            {firstPart &&
            firstRequirement &&
            firstPart.cohortIds.length === 1 ? (
              <Button
                onClick={() => onOpenSplit(firstRequirement)}
                size="sm"
                variant="outline"
              >
                {t('timetable.lessons.divide', 'Divide class…')}
              </Button>
            ) : null}
          </>
        ) : (
          <div className="space-y-1">
            {cell.parts.map((part) => {
              const partTeacherRow = partTeacher(part, teacherById);
              return (
                <div className="flex items-center gap-2" key={partKey(part)}>
                  <span className="w-24 truncate text-xs">
                    {grid.groups.find((group) => group.id === part.groupIds[0])
                      ?.name ??
                      t('timetable.lessons.wholeClass', 'Whole class')}
                  </span>
                  <Combobox
                    className="w-56"
                    emptyMessage={t(
                      'timetable.lessons.noTeachers',
                      'No teachers'
                    )}
                    onValueChange={(value) => {
                      for (const id of part.requirementIds) {
                        updateLesson.mutate({
                          id,
                          teacherIds: value ? [value] : [],
                        });
                      }
                    }}
                    options={teachers.map((item) => ({
                      label: `${item.short} — ${item.lastName} ${item.firstName}`,
                      value: item.id,
                    }))}
                    placeholder={t('timetable.lessons.teacher', 'Teacher')}
                    value={partTeacherRow?.id ?? ''}
                  />
                </div>
              );
            })}
          </div>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button onClick={onDelete} size="sm" variant="destructive">
            <Trash2 className="size-4" />
            {t('timetable.lessons.delete', 'Delete')}
          </Button>
        </div>
      </div>
    );
  }

  const subjectIds = new Set([...selection].map((key) => key.split(':')[0]));
  const requirements = selectedRequirementIds(cells, selection);
  const canJoin = subjectIds.size === 1 && requirements.length >= 2;
  const singlePart =
    selectedCells.length === 1 ? selectedCells[0]?.cell.parts[0] : undefined;
  const singleRequirementId = singlePart?.requirementIds[0] ?? null;
  return (
    <div className="bg-muted/40 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-sm">
      <span className="font-medium">
        {t('timetable.lessons.selectedCells', '{{count}} cells', {
          count: selection.size,
        })}
      </span>
      {canJoin ? (
        <Button
          onClick={() => join.mutate({ requirementIds: requirements })}
          size="sm"
          variant="outline"
        >
          {t('timetable.lessons.join', 'Join classes')}
        </Button>
      ) : null}
      {singleRequirementId ? (
        <Button
          onClick={() =>
            deleteLesson.mutate({
              id: singleRequirementId,
            })
          }
          size="sm"
          variant="outline"
        >
          <X className="size-4" />
          {t('timetable.lessons.removePart', 'Remove part')}
        </Button>
      ) : null}
      <Button
        className="ml-auto"
        onClick={onDelete}
        size="sm"
        variant="destructive"
      >
        <Trash2 className="size-4" />
        {t('timetable.lessons.delete', 'Delete')}
      </Button>
    </div>
  );
}
