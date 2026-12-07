import { permissions } from '@filcdev/api/permissions';
import { Button } from '@filcdev/ui/components/button';
import { Input } from '@filcdev/ui/components/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@filcdev/ui/components/table';
import { createFileRoute } from '@tanstack/react-router';
import { Pen, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { TeacherCreateDialog } from '@/components/admin/teacher-create-dialog';
import { TeacherDialog } from '@/components/admin/teacher-dialog';
import { PermissionGuard } from '@/components/util/permission-guard';
import { QueryBoundary } from '@/components/util/query-boundary';
import { SortIcon } from '@/components/util/sort-icon';
import {
  type AdminTeacher,
  useTeachersAdmin,
} from '@/hooks/timetable-teachers';
import { useSortable } from '@/hooks/use-sortable';
import { orpc, prefetch } from '@/utils/orpc';

export const Route = createFileRoute('/_private/admin/timetable/teachers')({
  component: () => (
    <PermissionGuard permission={permissions.teacherManage}>
      <TeachersPage />
    </PermissionGuard>
  ),
  loader: ({ context }) =>
    prefetch(context.queryClient, orpc.timetable.teachers.list.queryOptions()),
});

type SortColumn = 'name' | 'short' | 'email' | 'user';

/** The teacher's own address, falling back to the assigned account's. */
function teacherEmail(teacher: AdminTeacher): string {
  return teacher.email ?? teacher.user?.email ?? '';
}

function getSortValue(teacher: AdminTeacher, column: SortColumn): string {
  switch (column) {
    case 'name':
      return `${teacher.firstName} ${teacher.lastName}`.trim();
    case 'short':
      return teacher.short;
    case 'email':
      return teacherEmail(teacher);
    case 'user':
      return teacher.user ? `${teacher.user.name} ${teacher.user.email}` : '';
    default:
      return '';
  }
}

function TeachersPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [selectedTeacher, setSelectedTeacher] = useState<AdminTeacher | null>(
    null
  );
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const teachersQuery = useTeachersAdmin();

  const matchingTeachers = useMemo(() => {
    const list = teachersQuery.data ?? [];
    const term = search.trim().toLowerCase();

    if (!term) {
      return list;
    }

    return list.filter(
      (teacher) =>
        `${teacher.firstName} ${teacher.lastName}`
          .toLowerCase()
          .includes(term) ||
        teacher.short.toLowerCase().includes(term) ||
        teacherEmail(teacher).toLowerCase().includes(term) ||
        (teacher.user
          ? `${teacher.user.name} ${teacher.user.email}`
              .toLowerCase()
              .includes(term)
          : false)
    );
  }, [teachersQuery.data, search]);

  const {
    ariaSort,
    column: sortColumn,
    direction: sortDirection,
    rows: filtered,
    toggle: handleSort,
  } = useSortable(matchingTeachers, { getValue: getSortValue });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-1">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">
            {t('teachers.title')}
          </h1>
          <p className="text-muted-foreground text-xs">
            {t('teachers.description')}
          </p>
        </div>
        <Button className="h-8" onClick={() => setIsCreateOpen(true)} size="sm">
          <Plus className="size-4" />
          {t('teachers.create')}
        </Button>
      </div>

      <div className="border-border flex min-h-11 flex-wrap items-center gap-2 border-y px-1 py-1">
        <Input
          className="h-8 w-full sm:max-w-xs"
          onChange={(event) => setSearch(event.target.value)}
          placeholder={t('teachers.searchPlaceholder')}
          value={search}
        />
      </div>

      <QueryBoundary data={teachersQuery.data} query={teachersQuery}>
        {() => (
          <div className="border-border max-h-[70vh] overflow-auto border-y">
            <Table className="[&_thead]:bg-muted/60 w-full min-w-3xl [&_td]:px-2 [&_td]:py-1.5 [&_td]:text-xs [&_th]:h-9 [&_th]:px-2 [&_th]:text-[11px] [&_thead]:sticky [&_thead]:top-0 [&_thead]:z-10">
              <TableHeader>
                <TableRow>
                  <TableHead
                    aria-sort={ariaSort('name')}
                    className="select-none"
                  >
                    <button
                      className="hover:text-foreground flex w-full cursor-pointer items-center gap-2"
                      onClick={() => handleSort('name')}
                      type="button"
                    >
                      {t('teachers.name')}
                      <SortIcon
                        column="name"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </button>
                  </TableHead>
                  <TableHead
                    aria-sort={ariaSort('short')}
                    className="select-none"
                  >
                    <button
                      className="hover:text-foreground flex w-full cursor-pointer items-center gap-2"
                      onClick={() => handleSort('short')}
                      type="button"
                    >
                      {t('teachers.short')}
                      <SortIcon
                        column="short"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </button>
                  </TableHead>
                  <TableHead
                    aria-sort={ariaSort('email')}
                    className="select-none"
                  >
                    <button
                      className="hover:text-foreground flex w-full cursor-pointer items-center gap-2"
                      onClick={() => handleSort('email')}
                      type="button"
                    >
                      {t('teachers.email')}
                      <SortIcon
                        column="email"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </button>
                  </TableHead>
                  <TableHead
                    aria-sort={ariaSort('user')}
                    className="select-none"
                  >
                    <button
                      className="hover:text-foreground flex w-full cursor-pointer items-center gap-2"
                      onClick={() => handleSort('user')}
                      type="button"
                    >
                      {t('teachers.assignedUser')}
                      <SortIcon
                        column="user"
                        currentColumn={sortColumn}
                        direction={sortDirection}
                      />
                    </button>
                  </TableHead>
                  <TableHead>{t('users.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell
                      className="text-muted-foreground py-8 text-center text-xs"
                      colSpan={5}
                    >
                      {t('teachers.noTeachersFound')}
                    </TableCell>
                  </TableRow>
                )}
                {filtered.map((teacher) => (
                  <TableRow key={teacher.id}>
                    <TableCell>
                      {`${teacher.firstName} ${teacher.lastName}`.trim()}
                    </TableCell>
                    <TableCell>{teacher.short}</TableCell>
                    <TableCell
                      className="max-w-56 truncate"
                      title={teacherEmail(teacher)}
                    >
                      {teacherEmail(teacher) || '-'}
                    </TableCell>
                    <TableCell
                      className="max-w-64 truncate"
                      title={
                        teacher.user
                          ? `${teacher.user.name} (${teacher.user.email})`
                          : t('teachers.unassigned')
                      }
                    >
                      {teacher.user
                        ? `${teacher.user.name} (${teacher.user.email})`
                        : t('teachers.unassigned')}
                    </TableCell>
                    <TableCell>
                      <Button
                        aria-label={t('teachers.edit')}
                        onClick={() => {
                          setSelectedTeacher(teacher);
                          setIsDialogOpen(true);
                        }}
                        size="icon-sm"
                        title={t('teachers.edit')}
                        variant="ghost"
                      >
                        <Pen className="size-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </QueryBoundary>
      <TeacherCreateDialog onOpenChange={setIsCreateOpen} open={isCreateOpen} />
      {selectedTeacher && (
        <TeacherDialog
          key={selectedTeacher.id}
          onOpenChange={(open) => {
            setIsDialogOpen(open);
            if (!open) {
              setSelectedTeacher(null);
            }
          }}
          open={isDialogOpen}
          teacher={selectedTeacher}
        />
      )}
    </div>
  );
}
