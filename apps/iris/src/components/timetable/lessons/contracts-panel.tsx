import { Button } from '@filcdev/ui/components/button';
import { Checkbox } from '@filcdev/ui/components/checkbox';
import { Combobox } from '@filcdev/ui/components/combobox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { ChevronDown, ChevronUp, Copy, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConfirm } from '@/components/confirm-provider';
import {
  useCurriculumClassrooms,
  useCurriculumContracts,
  useDeleteLesson,
} from '@/hooks/timetable-curriculum';

import { IconButton } from '../icon-button';
import { CopyDialog } from './copy-dialog';
import { partCountLabel } from './helpers';
import type { GridData, Teacher, Week } from './helpers';

type ContractsPanelProps = {
  grid: GridData;
  initialTeacherId?: string;
  onOpenLesson: (requirementId: string) => void;
  teachers: Teacher[];
  weeks: Week[];
};

type SortKey = 'subject' | 'classes' | 'count' | 'week' | 'groups' | 'rooms';
type Sort = { key: SortKey; desc: boolean };

function SortHead({
  children,
  onSort,
  sortKey,
  sort,
}: {
  children: React.ReactNode;
  onSort: (key: SortKey) => void;
  sort: Sort;
  sortKey: SortKey;
}) {
  const active = sort.key === sortKey;
  let icon = null;
  if (active) {
    icon = sort.desc ? (
      <ChevronDown className="size-3" />
    ) : (
      <ChevronUp className="size-3" />
    );
  }
  return (
    <TableHead className="h-8 px-1.5 text-[11px]">
      <button
        className="hover:text-foreground flex items-center gap-1 font-medium"
        onClick={() => onSort(sortKey)}
        type="button"
      >
        {children}
        {icon}
      </button>
    </TableHead>
  );
}

/** One teacher's lessons in table form (`editor.md` §1.10). */
export function ContractsPanel({
  grid,
  initialTeacherId,
  onOpenLesson,
  teachers,
  weeks,
}: ContractsPanelProps) {
  const { t } = useTranslation();
  const confirm = useConfirm();
  const [teacherId, setTeacherId] = useState(initialTeacherId ?? '');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<Sort>({ desc: false, key: 'subject' });
  const [copy, setCopy] = useState<{
    ids: string[];
    sourceCohortIds: string[];
  } | null>(null);
  const contracts = useCurriculumContracts(teacherId || null, grid.schoolYear);
  const classrooms = useCurriculumClassrooms();
  const deleteLesson = useDeleteLesson();
  const rows = contracts.data ?? [];

  const cohortName = (id: string) =>
    grid.cohorts.find((cohort) => cohort.id === id)?.short ??
    grid.cohorts.find((cohort) => cohort.id === id)?.name ??
    id;
  const weekName = (id: string) =>
    weeks.find((week) => week.id === id)?.short ||
    weeks.find((week) => week.id === id)?.name ||
    '';
  const groupNames = (ids: string[]) =>
    ids
      .map((id) => grid.groups.find((group) => group.id === id)?.name ?? id)
      .join(', ');
  const roomLabel = (requirement: (typeof rows)[number]) => {
    const names = requirement.allowedClassroomIds
      .map(
        (id) =>
          classrooms.data?.find((room) => room.id === id)?.short ||
          classrooms.data?.find((room) => room.id === id)?.name ||
          id
      )
      .join(', ');
    return names || '—';
  };

  const valueOf = (requirement: (typeof rows)[number], key: SortKey) => {
    if (key === 'subject') {
      return (
        grid.subjects.find((subject) => subject.id === requirement.subjectId)
          ?.name ?? ''
      );
    }
    if (key === 'classes') {
      return requirement.cohortIds.map(cohortName).join(', ');
    }
    if (key === 'count') {
      return requirement.blockLengths.reduce((sum, value) => sum + value, 0);
    }
    if (key === 'week') {
      return weekName(requirement.weekDefinitionId);
    }
    if (key === 'groups') {
      return groupNames(requirement.groupIds);
    }
    return roomLabel(requirement);
  };

  const sorted = [...rows].sort((left, right) => {
    const a = valueOf(left, sort.key);
    const b = valueOf(right, sort.key);
    const result =
      typeof a === 'number' && typeof b === 'number'
        ? a - b
        : String(a).localeCompare(String(b), undefined, { numeric: true });
    return sort.desc ? -result : result;
  });

  const allSelected = rows.length > 0 && selected.size === rows.length;
  const toggleAll = () =>
    setSelected(
      allSelected
        ? new Set()
        : new Set(rows.map((requirement) => requirement.id))
    );
  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelected(next);
  };
  const sortBy = (key: SortKey) =>
    setSort((current) =>
      current.key === key ? { desc: !current.desc, key } : { desc: false, key }
    );

  const selectedRows = rows.filter((requirement) =>
    selected.has(requirement.id)
  );
  const sourceCohortIds = [
    ...new Set(selectedRows.flatMap((requirement) => requirement.cohortIds)),
  ];

  const removeSelected = async () => {
    if (
      !(await confirm({
        title: t('timetable.lessons.deleteConfirm'),
        description: t('timetable.lessons.contractsDeleteHint', {
          count: selected.size,
          defaultValue: '{{count}} lesson requirement(s) will be deleted.',
        }),
      }))
    ) {
      return;
    }
    for (const id of selected) {
      deleteLesson.mutate({ id });
    }
    setSelected(new Set());
  };

  return (
    <section className="border-border border-y">
      <div className="flex min-h-10 flex-wrap items-center gap-2 px-2 py-1">
        <Combobox
          className="h-8 w-64 rounded-none"
          emptyMessage={t('timetable.lessons.noTeachers', 'No teachers')}
          onValueChange={(value) => {
            setTeacherId(value);
            setSelected(new Set());
          }}
          options={teachers.map((teacher) => ({
            label: `${teacher.lastName} ${teacher.firstName} (${teacher.short})`,
            value: teacher.id,
          }))}
          placeholder={t('timetable.lessons.selectTeacher', 'Select teacher')}
          value={teacherId}
        />
        <span className="text-muted-foreground text-xs tabular-nums">
          {t('timetable.lessons.contractsSelected', {
            count: selected.size,
            defaultValue: '{{count}} selected',
          })}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <Button
            className="h-8 rounded-none"
            disabled={selected.size === 0}
            onClick={() => setCopy({ ids: [...selected], sourceCohortIds })}
            size="sm"
            variant="outline"
          >
            <Copy className="size-4" />
            {t('timetable.lessons.copy', 'Copy')}
          </Button>
          <Button
            className="h-8 rounded-none"
            disabled={selected.size === 0 || deleteLesson.isPending}
            onClick={() => void removeSelected()}
            size="sm"
            variant="destructive"
          >
            <Trash2 className="size-4" />
            {t('timetable.lessons.delete', 'Delete')}
          </Button>
        </div>
      </div>
      <div className="max-h-[60vh] overflow-auto">
        <Table className="text-xs">
          <TableHeader className="bg-background sticky top-0 z-10">
            <TableRow className="h-8">
              <TableHead className="h-8 w-8 px-1.5">
                <Checkbox
                  aria-label={t('timetable.lessons.selectAll', 'Select all')}
                  checked={allSelected}
                  onCheckedChange={toggleAll}
                />
              </TableHead>
              <SortHead onSort={sortBy} sort={sort} sortKey="subject">
                {t('timetable.lessons.subject', 'Subject')}
              </SortHead>
              <SortHead onSort={sortBy} sort={sort} sortKey="classes">
                {t('timetable.lessons.classes', 'Classes')}
              </SortHead>
              <SortHead onSort={sortBy} sort={sort} sortKey="count">
                {t('timetable.lessons.count', 'Count')}
              </SortHead>
              <SortHead onSort={sortBy} sort={sort} sortKey="week">
                {t('timetable.lessons.week', 'Week')}
              </SortHead>
              <SortHead onSort={sortBy} sort={sort} sortKey="groups">
                {t('timetable.lessons.groups', 'Groups')}
              </SortHead>
              <SortHead onSort={sortBy} sort={sort} sortKey="rooms">
                {t('timetable.lessons.rooms', 'Rooms')}
              </SortHead>
              <TableHead className="h-8 w-8 px-1.5" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((requirement) => (
              <TableRow
                className="h-9"
                data-state={
                  selected.has(requirement.id) ? 'selected' : undefined
                }
                key={requirement.id}
              >
                <TableCell className="px-1.5 py-1">
                  <Checkbox
                    aria-label={t('timetable.lessons.selectRow', 'Select')}
                    checked={selected.has(requirement.id)}
                    onCheckedChange={() => toggle(requirement.id)}
                  />
                </TableCell>
                <TableCell className="px-1.5 py-1">
                  {grid.subjects.find(
                    (subject) => subject.id === requirement.subjectId
                  )?.name ?? requirement.subjectId}
                </TableCell>
                <TableCell className="px-1.5 py-1">
                  {requirement.cohortIds.map(cohortName).join(', ')}
                </TableCell>
                <TableCell className="px-1.5 py-1 tabular-nums">
                  {partCountLabel(requirement)}
                </TableCell>
                <TableCell className="px-1.5 py-1">
                  {weekName(requirement.weekDefinitionId)}
                </TableCell>
                <TableCell className="max-w-40 truncate px-1.5 py-1">
                  {groupNames(requirement.groupIds) || '—'}
                </TableCell>
                <TableCell className="max-w-40 truncate px-1.5 py-1">
                  {roomLabel(requirement)}
                </TableCell>
                <TableCell className="px-1.5 py-1">
                  <IconButton
                    className="rounded-none"
                    label={t('timetable.lessons.editTitle', 'Edit lesson')}
                    onClick={() => onOpenLesson(requirement.id)}
                    size="icon-sm"
                    variant="ghost"
                  >
                    <Pencil className="size-4" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
            {!teacherId ? (
              <TableRow>
                <TableCell
                  className="text-muted-foreground py-6 text-center"
                  colSpan={8}
                >
                  {t(
                    'timetable.lessons.selectTeacherHint',
                    'Select a teacher to see their contracts.'
                  )}
                </TableCell>
              </TableRow>
            ) : null}
            {teacherId && contracts.data?.length === 0 ? (
              <TableRow>
                <TableCell
                  className="text-muted-foreground py-6 text-center"
                  colSpan={8}
                >
                  {t(
                    'timetable.lessons.noContracts',
                    'No lessons for this teacher.'
                  )}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </div>
      {copy ? (
        <CopyDialog
          grid={grid}
          key={copy.ids.join(',')}
          onOpenChange={(open) => {
            if (!open) {
              setCopy(null);
              setSelected(new Set());
            }
          }}
          open
          requirementIds={copy.ids}
          sourceCohortIds={copy.sourceCohortIds}
        />
      ) : null}
    </section>
  );
}
