import { Button } from '@filcdev/ui/components/button';
import { Combobox } from '@filcdev/ui/components/combobox';
import { Input } from '@filcdev/ui/components/input';
import { Spinner } from '@filcdev/ui/components/spinner';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@filcdev/ui/components/tooltip';
import {
  Copy,
  DoorOpen,
  FolderTree,
  Pencil,
  SplitSquareVertical,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/components/confirm-provider';
import {
  parseCountInput,
  useCurriculumClassrooms,
  useDeleteLesson,
  useJoinLessons,
  useRemoveCell,
  useUnjoinLesson,
  useUpdateLesson,
  useUpsertCell,
} from '@/hooks/timetable-curriculum';

import { CopyDialog } from './copy-dialog';
import { DivisionChangeDialog } from './division-change-dialog';
import {
  type Cell,
  cellCount,
  cellKey,
  type CellMap,
  type CellPart,
  cohortTotal,
  partCountLabel,
  partKey,
  partTeacher,
  selectedRequirementIds,
  subjectTotal,
  teacherColor,
  teacherMap,
} from './helpers';
import type { Cohort, GridData, Subject, Teacher, Week } from './helpers';

type Editing = { key: string; value: string };

/** Fixed pixel widths: `table-fixed` keeps the columns honest and scrollable. */
const SUBJECT_WIDTH = 224;
const COHORT_WIDTH = 104;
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

type CellContentProps = {
  classroomById: Map<string, { name: string; short: string }>;
  cohort: Cohort | undefined;
  grid: GridData;
  parts: CellPart[];
  subject: Subject | undefined;
  teacherById: Map<string, Teacher>;
  total: number;
  weeks: Week[];
};

/**
 * A cell's count and its first two parts; the full breakdown is a hover
 * popover so 35 classes stay legible (`editor.md` §1.3).
 */
function CellContent({
  classroomById,
  cohort,
  grid,
  parts,
  subject,
  teacherById,
  total,
  weeks,
}: CellContentProps) {
  const { t } = useTranslation();

  if (parts.length === 0) {
    return (
      <div className="flex min-h-7 items-start px-1 py-0.5">
        <span className="text-muted-foreground/50 hidden text-xs group-hover:block">
          +
        </span>
      </div>
    );
  }

  const line = (part: CellPart) => {
    const { group, teacher } = partLabel(part, grid, teacherById);
    const strip = teacher ? teacherColor(teacher.short) : null;
    return (
      <span
        className={`flex min-w-0 items-center gap-1 text-[10px] leading-none ${
          teacher ? '' : 'bg-destructive/10 text-destructive'
        }`}
        key={partKey(part)}
        style={{
          borderLeft: strip ? `2px solid ${strip}` : undefined,
          paddingLeft: strip ? '2px' : undefined,
        }}
      >
        {part.cohortIds.length > 1 ? (
          <span aria-hidden className="text-muted-foreground shrink-0">
            ⇄
          </span>
        ) : null}
        {group ? (
          <span className="text-muted-foreground min-w-0 truncate">
            {/* Group names carry their class ("11.A gy1"); the column is the class. */}
            {group.name.split(' ').at(-1) ?? group.name}
          </span>
        ) : null}
        {teacher ? (
          <span className="shrink-0 font-medium">{teacher.short}</span>
        ) : null}
      </span>
    );
  };

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div className="flex h-full min-w-0 flex-col gap-0.5 px-1 py-0.5" />
        }
      >
        <div className="flex min-w-0 items-baseline gap-1">
          <span className="text-base leading-none font-semibold tabular-nums">
            {total}
          </span>
          {parts.length > 1 ? (
            <span
              className="text-muted-foreground ml-auto text-[10px] leading-none tabular-nums"
              title={t('timetable.lessons.partsCount', '{{count}} parts', {
                count: parts.length,
              })}
            >
              ×{parts.length}
            </span>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-col gap-0.5 overflow-hidden">
          {parts.slice(0, 2).map(line)}
        </div>
      </TooltipTrigger>
      <TooltipContent
        className="bg-popover text-popover-foreground border-border [&>div]:bg-popover w-64 max-w-[18rem] rounded-md border p-2 text-xs shadow-xl"
        side="top"
      >
        <div className="mb-1.5 font-medium">
          {subject?.name}
          {' · '}
          {cohort?.short || cohort?.name}
        </div>
        <div className="space-y-1.5">
          {parts.map((part) => {
            const { group, teacher } = partLabel(part, grid, teacherById);
            const week = weeks.find(
              (item) => item.id === part.weekDefinitionId
            );
            const rooms = part.classroomIds
              .map(
                (id) =>
                  classroomById.get(id)?.short ||
                  classroomById.get(id)?.name ||
                  ''
              )
              .filter(Boolean);
            return (
              <div
                className="border-l-2 pl-1.5"
                key={partKey(part)}
                style={{
                  borderColor: teacher
                    ? teacherColor(teacher.short)
                    : undefined,
                }}
              >
                <div className="flex justify-between gap-2">
                  <span className="truncate">
                    {group?.name ??
                      t('timetable.lessons.wholeClass', 'Whole class')}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {partCountLabel(part)}
                  </span>
                </div>
                <div className="text-muted-foreground text-[10px]">
                  {teacher?.short ??
                    t('timetable.lessons.noTeacherSelected', 'No teacher')}
                  {' · '}
                  {week?.short ?? ''}
                  {' · '}
                  {rooms.join(', ') || '—'}
                </div>
              </div>
            );
          })}
        </div>
      </TooltipContent>
    </Tooltip>
  );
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
  const [copy, setCopy] = useState<{
    ids: string[];
    sourceCohortIds: string[];
  } | null>(null);
  const [divisionChange, setDivisionChange] = useState<{
    cohortId: string;
    ids: string[];
    isDivided: boolean;
  } | null>(null);
  const upsert = useUpsertCell();
  const remove = useRemoveCell();
  const updateLesson = useUpdateLesson();
  const join = useJoinLessons();
  const unjoin = useUnjoinLesson();

  const teacherById = teacherMap(teachers);
  const classrooms = useCurriculumClassrooms().data ?? [];
  const classroomById = new Map(
    classrooms.map((classroom) => [classroom.id, classroom])
  );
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
        <CellContent
          classroomById={classroomById}
          cohort={grid.cohorts.find((item) => item.id === cohortId)}
          grid={grid}
          parts={cell?.parts ?? []}
          subject={grid.subjects.find((item) => item.id === subjectId)}
          teacherById={teacherById}
          total={cellCount(cell)}
          weeks={weeks}
        />
      </td>
    );
  };

  const selectedCell = menu ? cells.get(menu.key) : null;
  const menuRequirementId = selectedCell?.parts[0]?.requirementIds[0] ?? null;
  const menuPart = selectedCell?.parts[0];
  let menuSelection = new Set<string>();
  if (menu) {
    menuSelection = selection.has(menu.key) ? selection : new Set([menu.key]);
  }
  const menuRequirementIds = selectedRequirementIds(cells, menuSelection);
  const menuSourceCohortIds = [
    ...new Set(selectedCell?.parts.flatMap((part) => part.cohortIds) ?? []),
  ];
  const menuIsDivided =
    selectedCell?.parts.some((part) => part.groupIds.length > 0) ?? false;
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
      <div className="border-border max-h-[70vh] overflow-auto border-y">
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
            className="bg-popover text-popover-foreground border-border absolute min-w-52 border p-0.5 shadow-2xl"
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
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={!menuRequirementId}
              onClick={() => {
                onOpenLesson(menuRequirementId, menu.key);
                setMenu(null);
              }}
              type="button"
            >
              <Pencil className="size-3.5" />
              {t('timetable.lessons.open', 'Open lessons')}
            </button>
            <button
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={!menuRequirementId}
              onClick={() => {
                onOpenLesson(menuRequirementId, menu.key);
                setMenu(null);
              }}
              type="button"
            >
              <DoorOpen className="size-3.5" />
              {t('timetable.lessons.addRooms', 'Add rooms…')}
            </button>
            <button
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={menuRequirementIds.length === 0}
              onClick={() => {
                setCopy({
                  ids: menuRequirementIds,
                  sourceCohortIds: menuSourceCohortIds,
                });
                setMenu(null);
              }}
              type="button"
            >
              <Copy className="size-3.5" />
              {t('timetable.lessons.copyTitle', 'Copy to classes…')}
            </button>
            <button
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={!menuRequirementId || menuSourceCohortIds.length !== 1}
              onClick={() => {
                if (!selectedCell) {
                  return;
                }
                setDivisionChange({
                  cohortId: selectedCell.cohortId,
                  ids: menuRequirementIds,
                  isDivided: menuIsDivided,
                });
                setMenu(null);
              }}
              type="button"
            >
              <FolderTree className="size-3.5" />
              {t('timetable.lessons.changeDivision', 'Change division…')}
            </button>
            <button
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={!menuIsDivided || menuRequirementIds.length === 0}
              onClick={() => {
                if (menuRequirementIds.length > 1) {
                  join.mutate({ requirementIds: menuRequirementIds });
                } else if (menuRequirementIds[0]) {
                  updateLesson.mutate({
                    groupIds: [],
                    id: menuRequirementIds[0],
                  });
                }
                setMenu(null);
              }}
              type="button"
            >
              <X className="size-3.5" />
              {t('timetable.lessons.removeDivision', 'Remove division')}
            </button>
            <div className="bg-border my-0.5 h-px" />
            <button
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={!menuRequirementId}
              onClick={() => {
                if (menuRequirementId) {
                  onOpenSplit(menuRequirementId);
                }
                setMenu(null);
              }}
              type="button"
            >
              <SplitSquareVertical className="size-3.5" />
              {t('timetable.lessons.divide', 'Divide class…')}
            </button>
            <button
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={!menuPart || menuPart.cohortIds.length < 2}
              onClick={() => {
                if (menuRequirementId) {
                  unjoin.mutate({ id: menuRequirementId });
                }
                setMenu(null);
              }}
              type="button"
            >
              <Unlink className="size-3.5" />
              {t('timetable.lessons.unjoin', 'Unjoin')}
            </button>
            <button
              className="hover:bg-accent flex h-7 w-full items-center gap-2 px-2 text-left text-xs disabled:opacity-50"
              disabled={joinIds.length < 2 || !sameSubject}
              onClick={() => {
                join.mutate({ requirementIds: joinIds });
                setMenu(null);
              }}
              type="button"
            >
              <SplitSquareVertical className="size-3.5 rotate-90" />
              {t('timetable.lessons.join', 'Join classes')}
            </button>
            <div className="bg-border my-0.5 h-px" />
            <button
              className="text-destructive hover:bg-destructive/10 flex h-7 w-full items-center gap-2 px-2 text-left text-xs"
              onClick={() => {
                onDelete();
                setMenu(null);
              }}
              type="button"
            >
              <Trash2 className="size-3.5" />
              {t('timetable.lessons.delete', 'Delete')}
            </button>
          </div>
        </div>
      ) : null}

      {copy ? (
        <CopyDialog
          grid={grid}
          key={copy.ids.join(',')}
          onOpenChange={(open) => !open && setCopy(null)}
          open
          requirementIds={copy.ids}
          sourceCohortIds={copy.sourceCohortIds}
        />
      ) : null}

      {divisionChange ? (
        <DivisionChangeDialog
          cohortId={divisionChange.cohortId}
          isDivided={divisionChange.isDivided}
          key={`${divisionChange.cohortId}:${divisionChange.ids.join(',')}`}
          onOpenChange={(open) => !open && setDivisionChange(null)}
          open
          requirementIds={divisionChange.ids}
        />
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
  const [countValue, setCountValue] = useState('');
  const selectedCells = [...selection]
    .map((key) => ({ cell: cells.get(key), key }))
    .filter((entry): entry is { cell: Cell; key: string } => !!entry.cell);
  const requirements = selectedRequirementIds(cells, selection);
  const parsedCount = parseCountInput(countValue);

  if (selection.size === 0) {
    return (
      <div className="border-border text-muted-foreground flex min-h-10 items-center border-y px-2 text-xs">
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
    const firstRequirement = requirements[0] ?? null;
    const firstPart = cell.parts[0];
    const teacher = firstPart ? partTeacher(firstPart, teacherById) : null;
    return (
      <div className="border-border bg-muted/30 flex min-h-10 flex-wrap items-center gap-2 border-y px-2 py-1 text-xs">
        <div className="flex min-w-32 flex-col">
          <span className="font-medium">{subject?.name}</span>
          <span className="text-muted-foreground text-[11px]">
            {cohort?.short || cohort?.name} · {cellCount(cell)}
          </span>
        </div>
        {cell.parts.length <= 1 ? (
          <>
            <Combobox
              className="h-8 w-56"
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
              className="h-8"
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
                className="h-8"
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
                  <span className="w-24 truncate text-[11px]">
                    {grid.groups.find((group) => group.id === part.groupIds[0])
                      ?.name ??
                      t('timetable.lessons.wholeClass', 'Whole class')}
                  </span>
                  <Combobox
                    className="h-8 w-56"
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
          <Button
            className="h-8"
            onClick={onDelete}
            size="sm"
            variant="destructive"
          >
            <Trash2 className="size-4" />
            {t('timetable.lessons.delete', 'Delete')}
          </Button>
        </div>
      </div>
    );
  }

  const subjectIds = new Set([...selection].map((key) => key.split(':')[0]));
  const canJoin = subjectIds.size === 1 && requirements.length >= 2;
  const singlePart =
    selectedCells.length === 1 ? selectedCells[0]?.cell.parts[0] : undefined;
  const singleRequirementId = singlePart?.requirementIds[0] ?? null;
  return (
    <div className="border-border bg-muted/30 flex min-h-10 flex-wrap items-center gap-2 border-y px-2 py-1 text-xs">
      <span className="font-medium">
        {t('timetable.lessons.selectedCells', '{{count}} cells', {
          count: selection.size,
        })}
      </span>
      <span className="text-muted-foreground tabular-nums">
        {t('timetable.lessons.selectedRequirements', {
          count: requirements.length,
          defaultValue: '{{count}} requirements',
        })}
      </span>
      <Input
        aria-label={t('timetable.lessons.count', 'Count per week')}
        className="h-8 w-24"
        onChange={(event) => setCountValue(event.target.value)}
        placeholder="221"
        value={countValue}
      />
      <Button
        className="h-8"
        disabled={
          parsedCount.blocks === null ||
          requirements.length === 0 ||
          updateLesson.isPending
        }
        onClick={() => {
          if (parsedCount.blocks === null) {
            return;
          }
          for (const requirementId of requirements) {
            updateLesson.mutate({
              blockLengths: parsedCount.blocks,
              id: requirementId,
            });
          }
        }}
        size="sm"
      >
        {updateLesson.isPending ? <Spinner className="size-4" /> : null}
        {t('timetable.lessons.applyCount', 'Set count')}
      </Button>
      {countValue && parsedCount.blocks === null ? (
        <span className="text-destructive">
          {t('timetable.lessons.invalidCount', 'Invalid count')}
        </span>
      ) : null}
      {canJoin ? (
        <Button
          className="h-8"
          onClick={() => join.mutate({ requirementIds: requirements })}
          size="sm"
          variant="outline"
        >
          {t('timetable.lessons.join', 'Join classes')}
        </Button>
      ) : null}
      {singleRequirementId ? (
        <Button
          className="h-8"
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
        className="ml-auto h-8"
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
